// "I don't know my weight" in My details, the prize line and the woman with the
// board on Today (2026-12-28). Reads are changed and saves are caught here, so
// nothing is written. BASE= picks the port; needs QA_EMAIL / QA_PASSWORD.
// Pictures: qa-shots/weight-*.png and placard-*.png.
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
const DAYS = (n) => new Date(Date.now() - n * 86400000).toISOString();
const NEW = { sex: null, age_years: null, weight_kg: null, height_cm: null, height_estimated_at: null, nut_allergies: null, weight_estimated_at: null, goals: [], activity_level: null, conditions: [], med_doses_per_day: null };

const browser = await chromium.launch();
async function open(over, before) {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 780 } })).newPage();
  page.setDefaultTimeout(12000);
  const errors = [], saves = [], history = [], events = [];
  let row = { ...over };
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/api/track", (r) => r.fulfill({ status: 204 }));
  await page.route("**/rest/v1/weight_history**", (r) => (r.request().method() === "POST" ? (history.push(r.request().postDataJSON()), r.fulfill({ status: 201 })) : r.continue()));
  await page.route("**/rest/v1/usage_events**", (r) => (r.request().method() === "POST" ? (events.push(r.request().postDataJSON().event), r.fulfill({ status: 201 })) : r.continue()));
  await page.route("**/rest/v1/profiles**", async (r) => {
    if (r.request().method() === "PATCH") {
      const b = r.request().postDataJSON();
      saves.push(b);
      row = { ...row, ...b };
      return r.fulfill({ status: 204 });
    }
    if (r.request().method() !== "GET") return r.continue();
    const res = await r.fetch();
    const j = await res.json().catch(() => null);
    if (!j || Array.isArray(j)) return r.fulfill({ response: res });
    const all = r.request().url().includes("select=*") || r.request().url().includes("select=%2A");
    return r.fulfill({ response: res, json: all ? { ...j, ...row } : Object.fromEntries(Object.keys(j).map((k) => [k, k in row ? row[k] : j[k]])) });
  });
  await before?.(page);
  await page.goto(`${BASE}/signin`, { waitUntil: "networkidle" });
  await page.getByLabel("Your email").fill(process.env.QA_EMAIL);
  await page.getByLabel("Your password").fill(process.env.QA_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/app", { timeout: 30000 });
  await page.getByRole("navigation", { name: "Dashboard sections" }).filter({ visible: true }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  const bar = page.getByRole("navigation", { name: "Dashboard sections" }).filter({ visible: true });
  if (before) return { page, errors, saves, history, events };
  // With points on, My details lives in More.
  await bar.getByRole("button", { name: "Invite" }).waitFor();
  await bar.getByRole("button", { name: "More" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /My details/ }).click();
  const card = page.locator("#my-details-card");
  await card.waitFor({ timeout: 10000 });
  return { page, card, errors, saves, history, events };
}
const btn = (card, name) => card.getByRole("button", { name, exact: true });

async function firstTime() {
  const { page, card, errors, saves, history, events } = await open(NEW);
  ok("five questions, male or female first", (await card.getByText("Question 1 of 5").isVisible()) && (await card.getByText("Are you male or female?").isVisible()));
  await page.screenshot({ path: "qa-shots/details-1.png", fullPage: true });
  await btn(card, "Female").click();
  await card.getByLabel("How old are you?").fill("50");
  await btn(card, "Next").click();
  const h = card.getByLabel("Height", { exact: true }), w = card.getByLabel("Weight", { exact: true });
  const top = async (l) => (await l.boundingBox()).y;
  ok("then height, then weight", (await top(h)) < (await top(w)) && (await card.getByText("Your height and weight").isVisible()));
  await btn(card, "I don't know my weight").click();
  await btn(card, "Please fill in your height first.").click();
  ok("height is asked for first", await h.evaluate((e) => e === document.activeElement));
  await btn(card, "I don't know my height").click();
  await card.getByRole("button", { name: "Average (about 5'2)" }).click();
  const names = await card.locator("#gf-weight-guess button").allInnerTexts();
  ok("four pictures with their kg", names.map((n) => n.replace(/\s+/g, " ").trim()).join("|") === "Slim (about 52 kg)|Average (about 62 kg)|Big (about 75 kg)|Very big (about 90 kg)", names);
  await page.screenshot({ path: "qa-shots/weight-woman.png", fullPage: true });
  await card.getByRole("button", { name: /^Big/ }).click();
  ok("picked: the box and the line", (await w.inputValue()) === "75" && (await card.getByText("Estimated weight: about 75 kg.").isVisible()) && (await card.locator("#gf-weight-guess").count()) === 0);
  await w.focus();
  await h.focus();
  ok("going through the box keeps the estimate", await card.getByText("Estimated weight: about 75 kg.").isVisible());
  await h.fill("5'7");
  ok("a new height moves it", (await w.inputValue()) === "87", await w.inputValue());
  await btn(card, "Back").click();
  await btn(card, "Male").click();
  await btn(card, "Next").click();
  await h.fill("168");
  await btn(card, "I don't know my weight").click();
  await page.screenshot({ path: "qa-shots/weight-man.png", fullPage: true });
  await btn(card, "I don't know my weight").click();
  await w.fill("70");
  ok("typing a real weight drops the estimate", (await card.getByText("Estimated weight").count()) === 0);
  await btn(card, "I don't know my weight").click();
  await card.getByRole("button", { name: /^Slim/ }).click();
  ok("nothing wider than the phone", (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  await btn(card, "Next").click();
  await card.getByRole("button").filter({ hasText: "Light" }).first().click();
  await btn(card, "Next").click();
  await card.getByText("What are your goals?").waitFor();
  await card.getByRole("button", { name: /^(Next|Skip)$/ }).click();
  ok("the last is health, and the nut answer cannot be skipped", (await card.getByText("Question 5 of 5").isVisible()) && (await btn(card, "Save my details").isDisabled()));
  await btn(card, "Yes").click();
  ok("Yes with no nut picked is not an answer", (await btn(card, "Save my details").isDisabled()) && (await card.getByText("Which ones?", { exact: false }).isVisible()));
  await card.getByRole("button", { name: /Groundnut/ }).first().click();
  await page.screenshot({ path: "qa-shots/details-5.png", fullPage: true });
  ok("nothing wider than the phone on the last question", (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  await btn(card, "Save my details").click();
  // Until it has reached the save: the database is sometimes slow to answer.
  for (let i = 0; i < 40 && !saves.length; i++) await page.waitForTimeout(400);
  await page.waitForTimeout(1200);
  const sent = Object.assign({}, ...saves);
  ok("the nut answer is saved, medicine is left open", Array.isArray(sent.nut_allergies) && sent.nut_allergies.length === 1 && sent.med_doses_per_day == null, sent);
  ok("saved with the mark, never in the weight record", sent.weight_kg === 59 && !!sent.weight_estimated_at && sent.height_estimated_at === null && history.length === 0, { sent, history });
  const d = events.filter((e) => e.startsWith("details_"));
  ok("each question counted once, then the save", new Set(d).size === d.length && d.join() === "details_about,details_body,details_activity,details_goals,details_health,details_saved", d);
  ok("first time: no page errors", errors.length === 0, errors);
}

async function guessed() {
  const top = async (l) => (await l.boundingBox()).y;
  const { page, card, errors, saves, history, events } = await open({ sex: "female", age_years: 50, weight_kg: 75, height_cm: 158, height_estimated_at: DAYS(15), weight_estimated_at: DAYS(15), goals: ["gain_weight"], activity_level: "light", conditions: [], med_doses_per_day: 0 });
  ok("estimate: calories show, weight status does not", (await card.getByText("kcal a day").isVisible()) && (await card.getByText("Weight status").count()) === 0 && (await card.getByText("for your weight", { exact: false }).count()) === 0);
  ok("estimate: said on the summary", await card.getByText("about 158 cm (estimate), about 75 kg (estimate)").isVisible());
  ok("one card asks for both", await card.getByText("Do you know your height and weight now?").isVisible());
  ok("medicine and swallows are under More about you", (await top(card.getByText("More about you"))) < (await top(card.getByRole("button", { name: "Change: Diabetes medicine" }))) && (await top(card.getByRole("button", { name: "Change: Health and nut allergy" }))) < (await top(card.getByText("More about you"))));
  await page.screenshot({ path: "qa-shots/weight-summary.png", fullPage: true });
  await btn(card, "Add my height and weight").click();
  await card.getByLabel("Height", { exact: true }).fill("160");
  await card.getByLabel("Weight", { exact: true }).fill("75");
  await btn(card, "Save my details").click();
  // Until it has reached the save: the database is sometimes slow to answer.
  for (let i = 0; i < 40 && !saves.length; i++) await page.waitForTimeout(400);
  await page.waitForTimeout(1200);
  const sent = Object.assign({}, ...saves);
  ok("real numbers clear both marks and join the record", sent.weight_kg === 75 && sent.weight_estimated_at === null && sent.height_estimated_at === null && history.length === 1 && history[0].weight_kg === 75, { sent, history });
  ok("somebody changing answers is not counted as new", !events.some((e) => e.startsWith("details_")), events);
  ok("estimate: no page errors", errors.length === 0, errors);
}

const PRIZE = { ready: true, blocked: false, prizes: true, total: 40, level: 0, levelPoints: 40, round: null, week: null, mealsToday: 0, activeToday: false, streak: 1, friends: 0 };
/** `days` set: the free trial, with that many days left. */
async function today(name, width, prizes, days) {
  const { page, errors } = await open({ sex: "female", age_years: 50, weight_kg: 74, height_cm: 158, goals: ["maintain"], activity_level: "light", conditions: [], med_doses_per_day: 0, ...(days ? { trial_start: DAYS(7 - days) } : {}) }, async (p) => {
    await p.setViewportSize({ width, height: 800 });
    await p.route("**/api/rewards**", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { ...PRIZE, prizes } }) : r.continue()));
    if (days) await p.route("**/rest/v1/subscriptions**", (r) => r.fulfill({ json: [] }));
  });
  const board = page.locator("#placard");
  const win = page.getByRole("button", { name: "Win ₦10,000 this month" });
  await page.getByRole("button", { name: /^Milestone 0/ }).waitFor();
  ok(`${name}: the prize line`, (await win.count()) === (prizes ? 1 : 0));
  if (prizes) ok(`${name}: above the milestone`, (await win.boundingBox()).y < (await page.getByRole("button", { name: /^Milestone 0/ }).boundingBox()).y);
  if (prizes) {
    const line = await win.boundingBox(), badge = await page.getByRole("button", { name: /^Milestone 0/ }).boundingBox();
    const bar = days === 1 ? page.getByText("Your free trial ends tomorrow.") : page.getByRole("button", { name: "Open menu" });
    const over = await bar.boundingBox();
    const above = line.y - (over.y + over.height), below = badge.y - (line.y + line.height);
    ok(`${name}: close under the top bar, clear of the milestone`, above >= 4 && above <= 32 && below >= 24, { above, below });
    await page.screenshot({ path: `qa-shots/prize-${name}.png` });
  }
  if (days) ok(`${name}: the Pay now line ${days === 1 ? "rests on the last day" : "shows"}`, (await page.getByText("Want to pay now?").count()) === (days === 1 ? 0 : 1));
  const row = page.getByRole("button", { name: /, now(, chosen)?$/ });
  await row.waitFor({ timeout: 20000 });
  ok(`${name}: she waits for a meal to be opened`, (await board.count()) === 0);
  await row.click();
  await board.waitFor();
  await page.waitForTimeout(1200);
  ok(`${name}: the right words`, (await board.innerText()).replace(/\s+/g, " ").trim() === (days === 1 ? "Next week's meals are ready too. Choose a plan to see them." : "Tomorrow's meals are ready too. Come back in the morning to see them."), await board.innerText());
  const words = board.locator("p, button").first();
  ok(`${name}: the words fit the board`, await words.evaluate((e) => e.scrollHeight <= e.clientHeight && e.scrollWidth <= e.clientWidth));
  const b = await board.boundingBox(), g = await page.locator("#log-reading").boundingBox(), t = await page.locator("#todays-meal").boundingBox();
  ok(`${name}: under the meals, tucked behind the green card`, b.y >= t.y + t.height - 1 && b.y + b.height > g.y && b.y + b.height - g.y < 20, { b, g, t });
  if (width === 360) ok(`${name}: not used up before she is seen`, (await page.evaluate(() => localStorage.getItem("gf_placard_seen"))) === null);
  await row.click();
  await board.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `qa-shots/placard-${name}.png` });
  if (days === 1) {
    await words.click();
    ok(`${name}: the plans open`, await page.getByText("Recommended", { exact: true }).first().waitFor({ timeout: 5000 }).then(() => true, () => false));
  }
  await page.reload({ waitUntil: "networkidle" });
  await row.waitFor({ timeout: 20000 });
  await row.click();
  await page.waitForTimeout(800);
  ok(`${name}: once a day`, (await board.count()) === 0);
  if (prizes) {
    await win.click();
    ok(`${name}: the line opens My progress`, await page.getByRole("heading", { name: "How to earn points" }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  }
  ok(`${name}: no page errors`, errors.length === 0, errors);
}

const run = (list) => Promise.all(list.map((p) => p.catch((e) => ok("ran to the end", false, String(e).slice(0, 600)))));
await run([firstTime(), guessed(), today("phone", 360, true)]);
await run([today("computer", 1280, false), today("lastday", 360, true, 1), today("trial", 360, true, 4)]);
await Promise.all(browser.contexts().flatMap((c) => c.pages()).map((p) => p.unrouteAll({ behavior: "ignoreErrors" })));
await browser.close();
console.log(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
