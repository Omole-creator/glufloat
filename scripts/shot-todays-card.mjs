// The Snack row on the blue meal card (2026-12-25), on a phone and a computer,
// signed in as the QA account: open, swipe, Change, save (the rows it saves are
// deleted again). Needs a server (BASE=, default :3000) and QA_EMAIL / QA_PASSWORD in
// .env.local. Writes into qa-shots/. Fails on any page error.
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "fs";

for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(l);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}
import { createClient } from "@supabase/supabase-js";
const BASE = process.env.BASE || "http://localhost:3000";
const savedIds = [];
const OUT = "qa-shots";
mkdirSync(OUT, { recursive: true });
let failed = 0;
const ok = (n, c, d = "") => {
  console.log(`${c ? "ok  " : "FAIL"} ${n}${!c && d ? `: ${d}` : ""}`);
  if (!c) failed++;
};

const browser = await chromium.launch();
async function session(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", async (r) => {
    if (r.request().method() !== "POST" || !r.url().includes("/rest/v1/meal_checks") || !r.ok()) return;
    const b = await r.json().catch(() => null);
    if (b?.id) savedIds.push(b.id);
  });
  // Keep the blog/usage counters clean.
  await page.route("**/api/track", (r) => r.fulfill({ status: 204 }));
  await page.goto(`${BASE}/signin`, { waitUntil: "networkidle" });
  await page.getByLabel("Your email").fill(process.env.QA_EMAIL);
  await page.getByLabel("Your password").fill(process.env.QA_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/app", { timeout: 20000 });
  try {
    await page.getByRole("button", { name: "Dismiss" }).first().click({ timeout: 4000 });
  } catch {}
  await page.waitForTimeout(1500);
  return { page, errors };
}

async function run(width, height, save) {
  const { page, errors } = await session(width, height);
  const card = page.locator("#todays-meal");
  await card.waitFor();
  const row = card.locator("#snack-row");
  await row.waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  ok(`${width}: Snack row says Eat anytime`, /Eat anytime/i.test(await row.innerText()) && /Tap to open/.test(await row.innerText()));
  await card.screenshot({ path: `${OUT}/snack-closed-${width}.png` });
  const meals = card.locator("button[aria-expanded]");
  await meals.first().click();
  await page.waitForTimeout(600);
  ok(`${width}: no snack inside a meal`, (await card.getByText("Eat these snacks", { exact: false }).count()) === 0);
  const toggle = row.getByRole("button", { name: /^Snack, / });
  await toggle.click();
  await page.waitForTimeout(700);
  ok(`${width}: opening Snack closes the meal`, (await card.locator('button[aria-expanded="true"]').count()) === 1);
  const names = () => row.locator("article h4").allInnerTexts();
  const before = await names();
  console.log("    snacks:", before.join(", "), "|", (await row.getByText("kcal today").innerText()).trim());
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  await row.screenshot({ path: `${OUT}/snack-open-${width}.png` });
  if (before.length > 1) {
    await row.getByRole("button", { name: "The next snack" }).click();
    await page.waitForTimeout(800);
    ok(`${width}: next snack`, /Snack 2 of/.test(await row.innerText()));
    await row.screenshot({ path: `${OUT}/snack-next-${width}.png` });
  }
  // Every snack's picture loads.
  const pics = await row.locator("article img").evaluateAll((l) => l.map((i) => i.getAttribute("src")));
  for (const src of pics) ok(`${width}: picture loads`, (await page.request.get(new URL(src, BASE).href)).ok(), src);
  const last = before.at(-1);
  await row.getByRole("button", { name: `Change this option: ${last}` }).evaluate((b) => b.click()); // floating, so never "still"
  await page.waitForTimeout(2500);
  const after = await names();
  console.log("    after Change:", after.join(", "));
  ok(`${width}: Change took ${last} away`, !after.includes(last));
  ok(`${width}: Change kept the others, in place`, before.slice(0, -1).every((n, i) => after[i] === n));
  ok(`${width}: never fewer snacks after a change`, after.length >= before.length, `${before.length} to ${after.length}`);
  await row.locator("article").last().evaluate((a) => a.scrollIntoView({ inline: "start", block: "center" }));
  await page.waitForTimeout(600);
  await row.screenshot({ path: `${OUT}/snack-changed-${width}.png` });
  if (save) {
    const sum = await row.getByText("kcal today").innerText();
    await row.getByRole("button", { name: `Click to save ${after[0]}` }).evaluate((b) => b.click());
    await page.waitForTimeout(4000);
    ok(`${width}: saved one shows a tick`, (await row.getByLabel("Snacks saved today").innerText()).includes(after[0]));
    const left = await names();
    console.log("    left:", left.join(", "));
    ok(`${width}: the rest stay as they were`, after.slice(1).every((n, i) => left[i] === n), left.join());
    ok(`${width}: the day's sum does not move`, (await row.getByText("kcal today").innerText()) === sum, sum);
    await row.screenshot({ path: `${OUT}/snack-saved-${width}.png` });
  }
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(`${width}: no sideways scroll`, wide <= width, String(wide));
  ok(`${width}: no page errors`, errors.length === 0, errors.join(" | "));
  await page.close();
}
try {
  await run(360, 740, true);
  await run(1440, 900, false);
} catch (e) {
  ok("ran to the end", false, String(e).slice(0, 300));
}
if (savedIds.length) {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const { error, count } = await db.from("meal_checks").delete({ count: "exact" }).in("id", savedIds);
  ok("test rows deleted", !error && count === savedIds.length, `${count} of ${savedIds.length}`);
}
await browser.close();
if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
