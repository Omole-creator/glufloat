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
// Open a meal row (a click on an open row would close it).
const openRow = async (loc) => {
  if ((await loc.getAttribute("aria-expanded")) !== "true") await loc.click();
};
for (const [width, height] of [
  [360, 780],
  [1440, 900],
]) {
  const page = await browser.newPage({ viewport: { width, height } });
  // 9am in Lagos today, so lunch and dinner are always "later" (the test needs one).
  const lagosDay = new Date(Date.now() + 3600e3).toISOString().slice(0, 10);
  await page.clock.setFixedTime(new Date(`${lagosDay}T09:00:00+01:00`));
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
  await card.getByRole("button", { name: /^(Breakfast|Lunch|Dinner), (now|earlier today|later today)(, chosen)?$/ }).first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);

  const tabs = card.getByRole("button", { name: /^(Breakfast|Lunch|Dinner), (now|earlier today|later today)(, chosen)?$/ });
  ok(`${width}: three meal rows`, (await tabs.count()) === 3);
  const now = card.getByRole("button", { name: /, now(, chosen)?$/ });
  ok(`${width}: every meal starts closed`, (await card.locator('[aria-expanded="true"]').count()) === 0);
  ok(`${width}: every closed meal says Tap to open, only the meal of now blinks`, (await now.count()) === 1 && (await card.getByText("Tap to open").count()) === 3 && (await card.locator(".tap-open").count()) === 1);
  await card.screenshot({ path: `${OUT}/day-plan-now-${width}.png` });

  const later = card.getByRole("button", { name: /later today(, chosen)?$/ });
  if ((await later.count()) > 0) {
    await openRow(later.first());
    await page.waitForTimeout(500);
    ok(`${width}: later tab explains itself`, (await card.getByText("for later today", { exact: false }).count()) > 0);
    ok(`${width}: no extras on a later meal`, (await card.getByRole("button", { name: /snack/ }).count()) === 0);
    const names = await card.locator("ul li p").allInnerTexts();
    await card.screenshot({ path: `${OUT}/day-plan-later-${width}.png` });

    // View details opens the meal on its own screen; a later meal is saved when eaten.
    await card.getByRole("button", { name: "View details" }).click();
    await page.waitForTimeout(1200);
    const sheet = page.getByRole("dialog", { name: /details/ });
    ok(`${width}: View details opens its own screen`, (await sheet.count()) === 1);
    ok(`${width}: later meal cannot be saved yet`, (await sheet.getByRole("button", { name: /I ate this meal/ }).count()) === 0);
    ok(`${width}: and says when to save it`, (await sheet.getByText("open it again to save it", { exact: false }).count()) > 0);
    await page.screenshot({ path: `${OUT}/day-plan-later-details-${width}.png` });
    await sheet.getByRole("button", { name: "Close meal details" }).click();
    await page.waitForTimeout(400);
    ok(`${width}: still on Today after closing`, await page.locator("#todays-meal").isVisible());

    // A reload keeps the same plate.
    await page.reload({ waitUntil: "networkidle" });
    try {
      await page.getByRole("button", { name: "Dismiss" }).first().click({ timeout: 3000 });
    } catch {}
    const card2 = page.locator("#todays-meal");
    await card2.getByRole("button", { name: /^(Breakfast|Lunch|Dinner), (now|earlier today|later today)(, chosen)?$/ }).first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(1500);
    await openRow(card2.getByRole("button", { name: /later today(, chosen)?$/ }).first());
    await page.waitForTimeout(500);
    const again = await card2.locator("ul li p").allInnerTexts();
    ok(`${width}: later meal kept after reload`, JSON.stringify(again) === JSON.stringify(names), `${names} vs ${again}`);
  } else {
    console.log(`${width}: no later meal at this hour, later-tab checks skipped`);
  }
  // An earlier meal says why it cannot be chosen (page clock is 9am, so
  // breakfast is "now"; open the app clock at 6pm instead for this one check).
  {
    const p2 = await browser.newPage({ viewport: { width, height } });
    const lagosDay = new Date(Date.now() + 3600e3).toISOString().slice(0, 10);
    await p2.clock.setFixedTime(new Date(`${lagosDay}T18:00:00+01:00`));
    await p2.route("**/api/track", (r) => r.fulfill({ status: 204 }));
    await p2.goto(`${BASE}/signin`, { waitUntil: "networkidle" });
    await p2.getByLabel("Your email").fill(process.env.QA_EMAIL);
    await p2.getByLabel("Your password").fill(process.env.QA_PASSWORD);
    await p2.getByRole("button", { name: "Sign in", exact: true }).click();
    await p2.waitForURL("**/app", { timeout: 20000 });
    try { await p2.getByRole("button", { name: "I understand" }).click({ timeout: 6000 }); } catch {}
    try { await p2.getByRole("button", { name: "Dismiss" }).first().click({ timeout: 3000 }); } catch {}
    const c2 = p2.locator("#todays-meal");
    const br = c2.getByRole("button", { name: /^Breakfast, earlier today/ });
    await br.waitFor({ timeout: 20000 });
    await br.click();
    await p2.waitForTimeout(500);
    ok(`${width}: an earlier meal explains why it cannot be chosen`, (await c2.getByText("This meal's time has passed.", { exact: false }).count()) === 1 && (await c2.getByRole("button", { name: "Choose this meal" }).count()) === 0);
    await p2.close();
  }

  // Change a food: the button turns into Undo, and Undo puts the meal back.
  {
    const cc = page.locator("#todays-meal");
    await openRow(cc.getByRole("button", { name: /later today(, chosen)?$/ }).last());
    await page.waitForTimeout(400);
    const change = cc.getByRole("button", { name: /^Change .* if you don't have it$/ }).first();
    if ((await change.count()) > 0) {
      const before = await cc.locator("ul li p").allInnerTexts();
      await change.click();
      await page.waitForTimeout(500);
      const undo = cc.getByRole("button", { name: /^Undo/ });
      ok(`${width}: a changed food shows Undo`, (await undo.count()) === 1);
      ok(`${width}: no Swapped / Change back text`, (await cc.getByText(/Swapped|Change back/).count()) === 0);
      await page.locator("#todays-meal").screenshot({ path: `${OUT}/day-plan-undo-${width}.png` });
      await undo.click();
      await page.waitForTimeout(500);
      const after = await cc.locator("ul li p").allInnerTexts();
      ok(`${width}: Undo brings the meal back`, JSON.stringify(after) === JSON.stringify(before), `${before} vs ${after}`);
    } else {
      console.log(`${width}: no food to change on this meal, Undo checks skipped`);
    }
  }

  // Choosing: only chosen meals appear in Planned meals.
  const c3 = page.locator("#todays-meal");
  const goPlanned = async () => {
    await page.getByRole("button", { name: /Planned/ }).filter({ visible: true }).first().click();
    await page.waitForTimeout(1200);
  };
  const goToday = async () => {
    await page.getByRole("button", { name: /^Today/ }).filter({ visible: true }).first().click();
    await page.waitForTimeout(600);
  };
  const planned = page.getByRole("region", { name: "Planned meals" });
  await goPlanned();
  ok(`${width}: empty Planned meals says what it is for`, (await planned.getByText("Breakfast, lunch and dinner chosen daily will appear here.").count()) === 1);
  await page.screenshot({ path: `${OUT}/day-plan-planned-empty-${width}.png` });
  await goToday();
  await openRow(c3.getByRole("button", { name: /later today(, chosen)?$/ }).last());
  await page.waitForTimeout(300);
  await c3.getByRole("button", { name: "Choose this meal" }).click();
  await page.waitForTimeout(800);
  ok(`${width}: the button says Chosen`, (await c3.getByRole("button", { name: "Chosen", exact: true }).count()) === 1);
  // "Try another meal" keeps the chosen meal, and a second one cannot be chosen.
  await c3.getByRole("button", { name: "Try another meal" }).click();
  await page.waitForTimeout(1500);
  ok(`${width}: a second plate for that meal cannot be chosen`, await c3.getByRole("button", { name: "Already chosen" }).isDisabled());
  await openRow(c3.getByRole("button", { name: /, now(, chosen)?$/ }));
  await page.waitForTimeout(300);
  await c3.getByRole("button", { name: "Choose this meal" }).click();
  await page.waitForTimeout(800);
  await goPlanned();
  ok(`${width}: both chosen meals listed`, (await planned.locator("article").count()) === 2);
  ok(`${width}: no arrows, each meal has View details or Eating now`, (await planned.locator("article").count()) === (await planned.getByRole("button", { name: /View details|Eating now/ }).count()));
  await page.screenshot({ path: `${OUT}/day-plan-planned-${width}.png`, fullPage: true });
  const eat = planned.getByRole("button", { name: "Eating now? Save it and test your sugar." });
  console.log(`${width}: Eating now line ${(await eat.count()) > 0 ? "shown" : "not shown (meal already saved)"}`);
  if ((await eat.count()) > 0) {
    ok(`${width}: Eating now only on the meal of now`, (await eat.count()) === 1);
    await eat.click();
    await page.waitForTimeout(1200);
    const sh = page.getByRole("dialog", { name: /details/ });
    ok(`${width}: Eating now opens the meal with its save button`, (await sh.getByRole("button", { name: /I ate this meal/ }).count()) === 1);
    await sh.getByRole("button", { name: "Close meal details" }).click();
    await page.waitForTimeout(400);
  }
  // Remove, with a question first. Then clean up.
  for (let i = 0; i < 2; i++) {
    await planned.getByRole("button", { name: /^Remove .* from my planned meals$/ }).first().click();
    await page.waitForTimeout(300);
    if (i === 0) {
      ok(`${width}: Remove asks first`, (await planned.getByRole("button", { name: "Yes, remove it" }).count()) === 1);
      await planned.getByRole("button", { name: "No, keep it" }).click();
      await page.waitForTimeout(300);
      ok(`${width}: No keeps it`, (await planned.locator("article").count()) === 2);
      await planned.getByRole("button", { name: /^Remove .* from my planned meals$/ }).first().click();
      await page.waitForTimeout(300);
    }
    await planned.getByRole("button", { name: "Yes, remove it" }).click();
    await page.waitForTimeout(800);
  }
  ok(`${width}: removing empties the list`, (await planned.locator("article").count()) === 0);
  await goToday();

  // The meal-time reminder link opens that meal.
  await page.goto(`${BASE}/app?meal=dinner`, { waitUntil: "networkidle" });
  try {
    await page.getByRole("button", { name: "Dismiss" }).first().click({ timeout: 3000 });
  } catch {}
  const c4 = page.locator("#todays-meal");
  await c4.getByRole("button", { name: /^(Breakfast|Lunch|Dinner), (now|earlier today|later today)(, chosen)?$/ }).first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  ok(`${width}: reminder link opens dinner`, (await c4.getByRole("button", { name: /^Dinner/ }).getAttribute("aria-expanded")) === "true");
  ok(`${width}: reminder link is cleaned from the address`, !page.url().includes("meal="));

  // Back to the meal of now: the View details button is the normal one.
  await openRow(page.locator("#todays-meal").getByRole("button", { name: /, now(, chosen)?$/ }));
  await page.waitForTimeout(400);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(`${width}: no sideways scroll`, wide <= width, String(wide));
  ok(`${width}: no page errors`, errors.length === 0, errors.join(" | "));
  await page.close();
}
await browser.close();
console.log(failed === 0 ? "all ok" : `${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
