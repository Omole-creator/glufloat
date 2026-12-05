// The blue meal card on a phone, extras folded and opened (2026-12-05), signed in
// as the QA account. Needs a server on :3000 and QA_EMAIL / QA_PASSWORD in
// .env.local. Writes into qa-shots/. Fails on any page error.
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "fs";

for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(l);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}
const BASE = "http://localhost:3000";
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
  // Keep the blog/usage counters clean.
  await page.route("**/api/track", (r) => r.fulfill({ status: 204 }));
  await page.goto(`${BASE}/signin`, { waitUntil: "networkidle" });
  await page.getByLabel("Your email").fill(process.env.QA_EMAIL);
  await page.getByLabel("Your password").fill(process.env.QA_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/app", { timeout: 20000 });
  try {
    await page.getByRole("button", { name: "I understand" }).click({ timeout: 8000 });
  } catch {}
  try {
    await page.getByRole("button", { name: "Dismiss" }).first().click({ timeout: 4000 });
  } catch {}
  await page.waitForTimeout(1500);
  return { page, errors };
}

{
  const { page, errors } = await session(375, 812);
  const card = page.locator("#todays-meal");
  await card.waitFor();
  await page.waitForTimeout(2500);
  ok("blue card has no size line", (await card.getByText("Eat only this much", { exact: false }).count()) === 0);
  await card.screenshot({ path: `${OUT}/today-card-closed.png` });
  const toggle = card.getByRole("button", { name: /^(Add (these snacks|this snack) to your (breakfast|lunch|dinner)|See your .* snack)/ });
  const has = (await toggle.count()) > 0;
  ok("extras button inside the blue card", has);
  if (has) {
    ok("extras folded at first", (await toggle.getAttribute("aria-expanded")) === "false");
    await toggle.click();
    await page.waitForTimeout(600);
    ok("extras open on tap", (await toggle.getAttribute("aria-expanded")) === "true");
    await card.screenshot({ path: `${OUT}/today-card-open.png` });
  }
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  ok("no sideways scroll", wide <= 375, String(wide));
  ok("no page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}
await browser.close();
if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
