// The day's meals on the blue card (2026-12-18): tabs for breakfast, lunch and
// dinner, a later meal planned but not saved, and the plate kept after a
// reload. Signed in as the QA account; needs a server on :3000 and QA_EMAIL /
// QA_PASSWORD in .env.local. Writes into qa-shots/. Fails on any page error.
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
for (const [width, height] of [
  [360, 780],
  [1440, 900],
]) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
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
  const card = page.locator("#todays-meal");
  await card.getByRole("tab").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);

  const tabs = card.getByRole("tab");
  ok(`${width}: three meal tabs`, (await tabs.count()) === 3);
  const now = card.getByRole("tab", { name: /, now$/ });
  ok(`${width}: one tab says now, and it is open`, (await now.count()) === 1 && (await now.getAttribute("aria-selected")) === "true");
  await card.screenshot({ path: `${OUT}/day-plan-now-${width}.png` });

  const later = card.getByRole("tab", { name: /later today$/ });
  if ((await later.count()) > 0) {
    await later.first().click();
    await page.waitForTimeout(500);
    ok(`${width}: later tab explains itself`, (await card.getByText("for later today", { exact: false }).count()) > 0);
    ok(`${width}: no extras on a later meal`, (await card.getByRole("button", { name: /snack/ }).count()) === 0);
    const names = await card.locator("ul li p").allInnerTexts();
    await card.screenshot({ path: `${OUT}/day-plan-later-${width}.png` });

    // View details: the plate opens, but it is saved when it is eaten.
    await card.getByRole("button", { name: "View details" }).click();
    await page.waitForTimeout(1200);
    ok(`${width}: later meal cannot be saved yet`, (await page.getByRole("button", { name: /I ate this meal/ }).filter({ visible: true }).count()) === 0);
    ok(`${width}: and says when to save it`, (await page.getByText("open it again from Today's meals", { exact: false }).filter({ visible: true }).count()) > 0);
    await page.screenshot({ path: `${OUT}/day-plan-later-details-${width}.png` });

    // A reload keeps the same plate.
    await page.reload({ waitUntil: "networkidle" });
    try {
      await page.getByRole("button", { name: "Dismiss" }).first().click({ timeout: 3000 });
    } catch {}
    const card2 = page.locator("#todays-meal");
    await card2.getByRole("tab").first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(1500);
    await card2.getByRole("tab", { name: /later today$/ }).first().click();
    await page.waitForTimeout(500);
    const again = await card2.locator("ul li p").allInnerTexts();
    ok(`${width}: later meal kept after reload`, JSON.stringify(again) === JSON.stringify(names), `${names} vs ${again}`);
  } else {
    console.log(`${width}: no later meal at this hour, later-tab checks skipped`);
  }
  // The whole day in one list; a row opens its meal.
  const c3 = page.locator("#todays-meal");
  await c3.getByRole("button", { name: "See all my meals today" }).click();
  await page.waitForTimeout(400);
  const rows = c3.locator("ul.mt-3 > li");
  ok(`${width}: all meals listed together`, (await rows.count()) === 3);
  await c3.screenshot({ path: `${OUT}/day-plan-all-${width}.png` });
  await rows.last().getByRole("button").click();
  await page.waitForTimeout(400);
  ok(`${width}: a row opens its meal`, (await c3.getByRole("tab", { name: /^Dinner/ }).getAttribute("aria-selected")) === "true");

  // The meal-time reminder link opens that meal.
  await page.goto(`${BASE}/app?meal=dinner`, { waitUntil: "networkidle" });
  try {
    await page.getByRole("button", { name: "Dismiss" }).first().click({ timeout: 3000 });
  } catch {}
  const c4 = page.locator("#todays-meal");
  await c4.getByRole("tab").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  ok(`${width}: reminder link opens dinner`, (await c4.getByRole("tab", { name: /^Dinner/ }).getAttribute("aria-selected")) === "true");
  ok(`${width}: reminder link is cleaned from the address`, !page.url().includes("meal="));

  // Back to the meal of now: the View details button is the normal one.
  await page.locator("#todays-meal").getByRole("tab", { name: /, now$/ }).click();
  await page.waitForTimeout(400);
  const green = page.locator("#todays-meal").getByRole("button", { name: "Eating now? Save it and test your sugar." });
  console.log(`${width}: "Eating now?" line ${(await green.count()) > 0 ? "shown (meal not saved yet)" : "not shown (meal already saved today)"}`);
  if ((await green.count()) > 0) {
    await page.locator("#todays-meal").screenshot({ path: `${OUT}/day-plan-eating-now-${width}.png` });
    await green.click();
    await page.waitForTimeout(1200);
    ok(`${width}: the line opens the meal with its save button`, (await page.getByRole("button", { name: /I ate this meal/ }).filter({ visible: true }).count()) === 1);
  }
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(`${width}: no sideways scroll`, wide <= width, String(wide));
  ok(`${width}: no page errors`, errors.length === 0, errors.join(" | "));
  await page.close();
}
await browser.close();
console.log(failed === 0 ? "all ok" : `${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
