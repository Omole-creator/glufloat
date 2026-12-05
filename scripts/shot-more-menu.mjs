// Screenshots of the "More" menu and its pages, phone and computer, signed in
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

// ---- phone ----
{
  const { page, errors } = await session(375, 812);
  const nav = page.getByRole("navigation", { name: "Dashboard sections" });
  const names = (await nav.getByRole("button").allInnerTexts()).map((t) => t.trim());
  ok("phone bar: Today, My details, Search, Chat, More", JSON.stringify(names) === JSON.stringify(["Today", "My details", "Search", "Chat", "More"]), JSON.stringify(names));
  ok("Today has no invite card", (await page.getByText("Invite a friend", { exact: false }).filter({ visible: true }).count()) === 0);
  await page.screenshot({ path: `${OUT}/more-phone-today.png` });
  await nav.getByRole("button", { name: "More" }).click();
  const sheet = page.getByRole("dialog", { name: "More" });
  await sheet.waitFor({ state: "visible" });
  const rows = (await sheet.getByRole("button").allInnerTexts()).map((t) => t.split("\n")[0].trim()).filter(Boolean);
  ok("More list", ["Check a meal", "Doctor's report", "Invite friends", "Meal reminders", "My plan", "Change password", "Sign out"].every((x) => rows.includes(x)), JSON.stringify(rows));
  await page.screenshot({ path: `${OUT}/more-phone-sheet.png` });
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "hidden" });
  ok("Escape closes the More list", true);
  for (const [row, heading, shot] of [
    ["Invite friends", "Invite friends and earn rewards", "invite"],
    ["Meal reminders", "Meal reminders", "reminders"],
    ["My plan", "My plan", "plan"],
    ["Change password", "Change password", "password"],
    ["Check a meal", "Check your meal", "check"],
  ]) {
    await nav.getByRole("button", { name: "More" }).click();
    await sheet.getByRole("button", { name: new RegExp(`^${row}`) }).click();
    let seen = true;
    try {
      await page.getByText(heading, { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15000 });
    } catch {
      seen = false;
    }
    ok(`phone: ${row} opens`, seen);
    await page.screenshot({ path: `${OUT}/more-phone-${shot}.png`, fullPage: true });
  }
  await nav.getByRole("button", { name: "My details" }).click();
  await page.waitForTimeout(1500);
  ok("phone: My details opens", (await page.locator("#dashboard-panel > div:not(.hidden)").filter({ visible: true }).count()) > 0);
  await page.screenshot({ path: `${OUT}/more-phone-details.png`, fullPage: true });
  // The menu scrolled: no sideways scroll on a 360px phone.
  await page.setViewportSize({ width: 360, height: 760 });
  await page.waitForTimeout(500);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  ok("360px phone: nothing wider than the screen", wide <= 360, String(wide));
  await page.screenshot({ path: `${OUT}/more-phone-360.png` });
  ok("phone: no page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}

// ---- computer ----
{
  const { page, errors } = await session(1440, 900);
  for (const name of ["Check a meal", "Doctor's report", "Invite friends", "Meal reminders", "My plan", "Change password"]) {
    const n = await page.getByRole("button", { name }).filter({ visible: true }).count();
    ok(`computer left menu has ${name}`, n === 1, String(n));
  }
  await page.getByRole("button", { name: "Invite friends" }).filter({ visible: true }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/more-desktop-invite.png`, fullPage: true });
  ok("computer: no page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
