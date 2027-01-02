// Points and rewards on a phone: switched off (the app as it was), then on, with
// /api/rewards answered here so nothing is written. Needs a server on :3000 and
// QA_EMAIL / QA_PASSWORD in .env.local. Pictures go to qa-shots/rw-*.png.
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "fs";

for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(l);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}
const BASE = process.env.BASE ?? "http://localhost:3000";
mkdirSync("qa-shots", { recursive: true });
let failed = 0;
const ok = (n, c, d) => {
  console.log(`${c ? "ok  " : "FAIL"} ${n}`, c ? "" : (d ?? ""));
  if (!c) failed++;
};
const day = (n) => new Date(Date.now() + 3600000 + n * 86400000).toISOString().slice(0, 10);
const base = () => ({
  ready: true, blocked: false, prizes: true, total: 420, level: 1, levelPoints: 120,
  round: { startDay: day(-9), restartDay: day(21), points: 420, by: { meal: 280, test: 50, week: 50, friend: 40 }, reachedAt: null },
  week: { days: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ day: day(i - 2), active: i < 2 })), active: 2, tests: 1, done: false },
  mealsToday: 1, activeToday: false, streak: 9, friends: 2, hidden: false, claims: [], hasBank: false,
  board: [{ place: 1, name: "Fa...", points: 640, me: false }, { place: 2, name: "Ch...", points: 512, me: false }, { place: 3, name: "Someone", points: 498, me: false }, { place: 6, name: "You", points: 420, me: true }],
});

const browser = await chromium.launch();
async function open(width, state) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/api/track", (r) => r.fulfill({ status: 204 }));
  await page.route("**/api/rewards**", (r) => (r.request().method() === "POST" ? (state.posts.push(r.request().postDataJSON()), r.fulfill({ json: { ok: true } })) : r.fulfill({ json: state.now })));
  await page.goto(`${BASE}/signin`, { waitUntil: "networkidle" });
  await page.getByLabel("Your email").fill(process.env.QA_EMAIL);
  await page.getByLabel("Your password").fill(process.env.QA_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/app", { timeout: 30000 });
  await page.getByRole("navigation", { name: "Dashboard sections" }).filter({ visible: true }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(2500);
  return { page, errors };
}
const bar = (page) => page.getByRole("navigation", { name: "Dashboard sections" }).filter({ visible: true });
const names = async (page) => (await bar(page).getByRole("button").allInnerTexts()).map((t) => t.trim()).join();
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

/** Won the cash: the form is at the top. Saved an account: a small box at the foot. */
async function bank() {
  const claim = { id: "c1", kind: "cash", prize: "cash", period: day(-9), status: "waiting", reason: null, choice: null };
  for (const has of [false, true]) {
    const state = { posts: [], now: { ...base(), claims: [claim], hasBank: has, bank: has ? { bankName: "Test Bank", accountShown: "******6789", accountName: "ADA OBI" } : null } };
    const { page, errors } = await open(360, state);
    await page.evaluate(() => (window.scrollTo(0, 0), document.querySelectorAll("dialog").forEach((d) => d.remove())));
    await page.getByRole("button", { name: /Open your progress/ }).click();
    const box = page.locator("section", { hasText: has ? "Where we send your rewards" : "Where we send your \u20a6" }).filter({ visible: true }).last();
    await box.waitFor({ timeout: 15000 });
    const [y, pts, list] = [(await box.boundingBox())?.y, (await page.locator('section[aria-label="My points"]').boundingBox())?.y, (await page.locator('section[aria-label="Leaderboard"]').boundingBox())?.y];
    ok(has ? "bank: saved account is at the foot, number hidden" : "bank: won, so the form is at the top", has ? y > list && (await box.getByText("******6789").isVisible()) : y < pts, [y, pts, list]);
    ok(`bank: no page errors (${has ? "saved" : "won"})`, errors.length === 0, errors);
    await page.screenshot({ path: `qa-shots/rw-bank-${has ? "saved" : "won"}.png`, fullPage: true });
  }
}

async function off() {
  const { page, errors } = await open(360, { now: { ready: false }, posts: [] });
  ok("off: the bar is as it was", (await names(page)) === "Today,Planned,My details,Search,More", await names(page));
  ok("off: no My progress, goal card still there", (await page.getByText("My progress").count()) === 0 && (await page.locator("#weekly-goal:visible").count()) === 1);
  await page.getByRole("button", { name: "Check and save your sugar here" }).click();
  await page.waitForTimeout(600);
  ok("off: no notice", (await page.getByText("Important Notice").count()) === 0);
  ok("off: no page errors", errors.length === 0, errors);
}

async function on() {
  const state = { now: base(), posts: [] };
  const { page, errors } = await open(360, state);
  ok("on: the bar", (await names(page)) === "Today,Planned,Search,Invite,More", await names(page));
  ok("on: goal card gone, meals still first", (await page.locator("#weekly-goal").count()) === 0 && (await page.locator("#todays-meal").isVisible()));
  await page.screenshot({ path: "qa-shots/rw-today.png" });
  const star = page.getByRole("button", { name: "You reached Milestone 1. Open your progress" });
  const plan = page.getByText("Glufloat Premium: active").first();
  const [sb, pb] = [await star.boundingBox(), await plan.boundingBox()];
  ok("on: the milestone star is left, the plan right, one line", sb && pb && sb.x < 30 && sb.x + sb.width < pb.x && pb.x + pb.width > 325 && Math.abs(sb.y - pb.y) < 6, [sb, pb]);
  await star.click();
  await page.getByText("more points to win").waitFor({ timeout: 8000 });
  ok("on: every prize is shown", (await page.getByText("A glucometer or test strips").isVisible()) && (await page.getByText("30 days free").isVisible()));
  const tops = await Promise.all(["My points", "My streak", "How to earn points", "What you can win", "My milestone", "Leaderboard"].map(async (n) => (await page.locator(`section[aria-label="${n}"]`).boundingBox())?.y));
  ok("on: points, streak, how to earn, prizes, milestone, list, in that order", tops.every((y, i) => y !== undefined && (i === 0 || y > tops[i - 1])), tops);
  ok("on: a friend is 20 points for a saved meal", (await page.getByText("They join and save a meal within 72 hours.").isVisible()) && (await page.getByText("+20").isVisible()));
  ok("on: no bank form before a win", (await page.getByText("Where we send your").filter({ visible: true }).count()) === 0);
  ok("on: progress hides the meals", !(await page.locator("#todays-meal").isVisible()));
  ok("on: nothing wider than the phone", (await wide(page)) <= 0, await wide(page));
  await page.screenshot({ path: "qa-shots/rw-progress.png", fullPage: true });
  const icon = page.getByRole("button", { name: "Share this streak" });
  await page.waitForFunction(() => !document.querySelector('[aria-label="Share this streak"]')?.disabled, null, { timeout: 15000 });
  await page.locator('section[aria-label="My streak"]').screenshot({ path: "qa-shots/rw-streak-card.png" });
  const [dl] = await Promise.all([page.waitForEvent("download"), icon.click()]);
  await dl.saveAs("qa-shots/rw-streak-picture.png");
  ok("no share menu: the picture is saved", dl.suggestedFilename() === "glufloat-9-day-streak.png", dl.suggestedFilename());
  // A phone's share menu, answered here.
  await page.evaluate(() => {
    navigator.canShare = () => true;
    navigator.share = async (d) => void (window.__shared = { text: d.text, type: d.files[0].type, size: d.files[0].size });
  });
  await icon.click();
  const sent = await page.evaluate(() => window.__shared);
  ok("share menu gets the picture and the invite link", sent?.type === "image/png" && sent.size > 20000 && /9 day streak on Glufloat! Join me: https?:.*\/i\//.test(sent.text), sent);
  await page.getByRole("button", { name: "Hide me from this list" }).click();
  await page.waitForTimeout(500);
  ok("on: hide is sent", state.posts.some((p) => p.action === "hide" && p.hidden === true));
  await bar(page).getByRole("button", { name: "Invite" }).click();
  await page.getByText("Earn 20 points for every friend").waitFor({ timeout: 10000 });
  ok("on: no bank form on Invite", (await page.getByText("Where we send your").filter({ visible: true }).count()) === 0 && (await page.getByLabel("Account number").filter({ visible: true }).count()) === 0);
  ok("on: no invite money", (await page.getByText("30%").count()) === 0 && (await page.getByText("bank account").filter({ visible: true }).count()) === 0);
  await page.screenshot({ path: "qa-shots/rw-invite.png" });
  await bar(page).getByRole("button", { name: "More" }).click();
  ok("on: My details is in More", await page.getByRole("dialog", { name: "More" }).getByRole("button", { name: "My details" }).isVisible());
  await page.waitForTimeout(500);
  await page.screenshot({ path: "qa-shots/rw-more.png" });
  await page.getByRole("dialog", { name: "More" }).getByRole("button", { name: "My details" }).click();
  await page.waitForTimeout(500);
  await bar(page).getByRole("button", { name: "Today" }).click();
  ok("on: Today opens on the meals", await page.locator("#todays-meal").isVisible());

  // Saves
  const saved = () => page.evaluate(() => window.dispatchEvent(new Event("glufloat:intake-changed")));
  const gain = (n, more = {}) => {
    const s = structuredClone(state.now);
    s.total += n; s.round.points += n; s.activeToday = true; Object.assign(s, more); state.now = s;
  };
  gain(8, { streak: 10 });
  await saved();
  await page.getByRole("heading", { name: "Well done!" }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: "qa-shots/rw-welldone.png" });
  ok("an ordinary day has no share button", (await page.getByRole("button", { name: "Share my streak" }).count()) === 0);
  await page.getByRole("button", { name: "Continue" }).click();
  gain(8);
  await saved();
  ok("second save of the day is a small message", await page.getByText("You earned 8 points", { exact: true }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  ok("and not a full screen", (await page.locator("#well-done-title").count()) === 0);
  const w = structuredClone(state.now); w.round.by.week += 25; state.now = w; gain(25);
  await saved();
  ok("a full week", await page.getByRole("heading", { name: "A full week. Well done!" }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  ok("a full week can be shared", await page.getByRole("button", { name: "Share my streak" }).isVisible());
  await page.waitForTimeout(3000);
  await page.screenshot({ path: "qa-shots/rw-week.png" });
  await page.getByRole("button", { name: "Continue" }).click();
  gain(200, { level: 2 });
  await saved();
  ok("a new milestone", await page.getByRole("heading", { name: "You reached Milestone 2!" }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  await page.getByRole("button", { name: "Continue" }).click();
  const g = structuredClone(state.now); g.round.reachedAt = new Date().toISOString();
  g.claims = [{ id: "1", kind: "cash", prize: "cash", period: g.round.startDay, status: "waiting", reason: null, choice: null }, { id: "2", kind: "first_place", prize: "meter", period: "2026-11", status: "waiting", reason: null, choice: null }];
  state.now = g; gain(400);
  await saved();
  ok("1,000 points", await page.getByRole("heading", { name: "You did it! 1,000 points!" }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  await page.getByRole("button", { name: "See my progress" }).click();
  await page.getByText("You came first in November").waitFor({ timeout: 8000 });
  await page.getByText("Where we send your ₦10,000").waitFor({ timeout: 15000 });
  await page.getByRole("button", { name: "Test strips" }).click();
  await page.getByLabel("Your phone number").fill("08030000000");
  await page.getByLabel("Your address, with your town and state").fill("1 Test Street, Ikeja, Lagos");
  await page.screenshot({ path: "qa-shots/rw-prize.png", fullPage: true });
  await page.getByRole("button", { name: "Send my prize here" }).click();
  await page.waitForTimeout(500);
  ok("the prize form is sent", state.posts.some((p) => p.action === "prize" && p.choice === "strips" && p.address));

  // The notice
  await bar(page).getByRole("button", { name: "Today" }).click();
  await page.getByRole("button", { name: "Check and save your sugar here" }).click();
  await page.getByText("Important Notice").waitFor({ timeout: 5000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: "qa-shots/rw-notice.png" });
  await page.getByRole("button", { name: "I understand" }).click();
  await page.getByRole("button", { name: "Close the sugar test box" }).click();
  await page.getByRole("button", { name: "Check and save your sugar here" }).click();
  await page.waitForTimeout(500);
  ok("the notice shows once a week", (await page.getByText("Important Notice").count()) === 0);
  ok("on: no page errors", errors.length === 0, errors);
}

async function others() {
  const pilot = { ...base(), prizes: false, board: null, streak: 0, week: null, round: null, total: 0, level: 0, levelPoints: 0 };
  const state = { now: pilot, posts: [] };
  const { page, errors } = await open(1280, state);
  await page.getByRole("button", { name: "My progress" }).click();
  const plan = await page.getByText("Glufloat Premium: active").first().boundingBox(), top = await page.locator("#dashboard-panel").boundingBox();
  const zero = await page.getByRole("button", { name: "Milestone 0. Open your progress" }).boundingBox();
  ok("no milestone yet: Milestone 0 left, the plan right", zero && Math.abs(zero.x - top.x) < 14 && Math.abs(plan.x + plan.width - (top.x + top.width)) < 14, [zero, plan, top]);
  await page.screenshot({ path: "qa-shots/rw-level0.png" });
  ok("no streak: no share icon", (await page.getByRole("button", { name: "Share this streak" }).count()) === 0);
  await page.getByText("You reach Milestone 1 when you earn 300 points.").waitFor({ timeout: 8000 });
  ok("no prizes: the money is never mentioned", (await page.getByText("₦10,000").filter({ visible: true }).count()) === 0 && (await page.getByText("A glucometer or test strips").filter({ visible: true }).count()) === 0);
  await page.screenshot({ path: "qa-shots/rw-desktop.png", fullPage: true });
  state.now = { ...pilot, blocked: true };
  await page.getByRole("button", { name: "Today’s meals" }).click();
  await page.getByRole("button", { name: "My progress" }).click();
  ok("a second account on one phone is told plainly", await page.getByText("This account does not earn points").waitFor({ timeout: 5000 }).then(() => true, () => false));
  ok("desktop: no page errors", errors.length === 0, errors);
}

const run = (n, f) => f().catch((e) => ok(n, false, String(e).slice(0, 400)));
await Promise.all([run("off", off), run("on", on), run("others", others), run("bank", bank)]);
await browser.close();
console.log(failed ? `\n${failed} failed` : "\nALL OK");
process.exit(failed ? 1 : 0);
