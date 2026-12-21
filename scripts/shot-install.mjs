// The "Install the Glufloat app" card on each kind of phone. Server first, then
//   QA_BASE=http://localhost:3000 node scripts/shot-install.mjs
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";

const BASE = process.env.QA_BASE ?? "http://localhost:3000";
mkdirSync("qa-shots", { recursive: true });
for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

const browser = await chromium.launch();
let failed = 0;
const check = (name, ok) => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
};
const open = async (userAgent, path, cookies = []) => {
  const ctx = await browser.newContext({ userAgent, viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  // Never write reader rows to the live database.
  await ctx.route("**/api/track", (r) => r.fulfill({ status: 204 }));
  if (cookies.length) await ctx.addCookies(cookies);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => check(`no page error (${e.message})`, false));
  await page.goto(BASE + path, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  return { ctx, page, card: page.getByLabel("Install the Glufloat app") };
};
const via = [{ name: "gf_via", value: "1", url: BASE }];
// Stand-in for Chrome's own offer, which a test browser never sends.
const offer = (page, outcome) =>
  page.evaluate((o) => {
    const e = new Event("beforeinstallprompt", { cancelable: true });
    e.prompt = async () => { window.__prompted = true; };
    e.userChoice = Promise.resolve({ outcome: o });
    window.dispatchEvent(e);
  }, outcome);

const android = async () => {
  const { ctx, page, card } = await open(ANDROID, "/");
  check("android: no card before Chrome is ready", (await card.count()) === 0);
  await offer(page, "accepted");
  await card.waitFor({ timeout: 5000 });
  check("android: card shows once Chrome is ready", true);
  await page.screenshot({ path: "qa-shots/install-android.png" });
  // The top bar sits under the card; the menu, opened, must cover the card.
  await page.getByRole("button", { name: "Open menu" }).evaluate((b) => b.click());
  await page.waitForTimeout(600);
  await page.screenshot({ path: "qa-shots/install-android-menu.png" });
  check("android: the open menu covers the card", await card.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return !el.contains(document.elementFromPoint(r.right - 28, r.top + 28));
  }));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Install app" }).click();
  await page.waitForTimeout(300);
  check("android: one tap opens the phone's install box", await page.evaluate(() => window.__prompted === true));
  check("android: gone once installed", (await card.count()) === 0);
  await page.reload();
  await page.waitForTimeout(1200);
  check("android: stays gone after a reload", (await card.count()) === 0);
  await ctx.close();
};
const iphone = async () => {
  const { ctx, page, card } = await open(IPHONE, "/");
  check("iphone: card shows on landing", await card.isVisible());
  await page.getByRole("button", { name: "Install app" }).click();
  check("iphone: Install app shows the steps", await page.getByText("Add to Home Screen").isVisible());
  await page.screenshot({ path: "qa-shots/install-iphone.png" });
  // Even after the 3 days an X lasts.
  await page.evaluate(() => localStorage.removeItem("gf_install_later"));
  await page.reload();
  await page.waitForTimeout(1200);
  check("iphone: never asked again after opening the steps", (await card.count()) === 0);
  await ctx.close();
};
const none = async (name, ua, path, cookies) => {
  const { ctx, card } = await open(ua, path, cookies);
  check(name, (await card.count()) === 0);
  await ctx.close();
};
const installable = async () => {
  const { ctx, page } = await open(ANDROID, "/");
  const cdp = await ctx.newCDPSession(page);
  const m = await (await fetch(`${BASE}/manifest.webmanifest`)).json();
  const appleName = await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute("content");
  check("the installed app is called Glufloat", m.name === "Glufloat" && m.short_name === "Glufloat" && appleName === "Glufloat");
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  const errs = installabilityErrors.map((e) => e.errorId).filter((e) => e !== "in-incognito");
  check(`Chrome says the site can be installed ${errs.join(",")}`, errs.length === 0);
  await ctx.close();
};
const inApp = async () => {
  const { ctx, page, card } = await open(IPHONE, "/signin", via);
  await page.getByLabel("Your email").fill(process.env.QA_EMAIL);
  await page.getByLabel("Your password").fill(process.env.QA_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/app", { timeout: 20000 });
  await card.waitFor({ timeout: 20000 });
  await page.locator('nav[aria-label="Dashboard sections"]:visible').waitFor({ timeout: 20000 });
  await page.waitForTimeout(2500);
  const c = await card.boundingBox();
  const n = await page.locator('nav[aria-label="Dashboard sections"]:visible').boundingBox();
  check("app: card is at the top, clear of the bottom bar", c.y < 20 && c.y + c.height <= n.y);
  check("app: no I understand pop-up", (await page.getByRole("button", { name: "I understand" }).count()) === 0);
  await page.screenshot({ path: "qa-shots/install-app.png" });
  // Close it, then the bar under it must work again.
  await page.getByRole("button", { name: "Close install" }).click();
  check("app: X closes it", (await card.count()) === 0);
  await ctx.close();
};
// Three at a time: eight home pages at once (each with its video) stall a small computer.
// Signed in inside the installed app: counted once, with the right phone. The
// row is caught here, so nothing reaches the live database.
const counted = async () => {
  const ctx = await browser.newContext({ userAgent: IPHONE, viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  const events = [];
  await ctx.route("**/rest/v1/usage_events*", (r) => {
    if (r.request().method() === "POST") events.push(r.request().postDataJSON()?.event);
    return r.fulfill({ status: 201, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: "" });
  });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/signin`, { waitUntil: "load" });
  await page.getByLabel("Your email").fill(process.env.QA_EMAIL);
  await page.getByLabel("Your password").fill(process.env.QA_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/app", { timeout: 20000 });
  const today = page.locator('nav[aria-label="Dashboard sections"]:visible');
  await today.waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  await page.reload();
  await today.waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  const got = events.filter((e) => String(e).startsWith("installed_"));
  check(`installed app: counted once as iPhone (${got})`, got.length === 1 && got[0] === "installed_iphone");
  check("installed app: no install card", (await page.getByLabel("Install the Glufloat app").count()) === 0);
  await ctx.close();
};
const jobs = [
  counted,
  android,
  iphone,
  installable,
  inApp,
  () => none("iphone from a referral link: waits for /app", IPHONE, "/", via),
  () => none("instagram's own browser: nothing", IPHONE + " Instagram 300.0", "/"),
  () => none("sign-up page: nothing", ANDROID, "/signup"),
  () => none("computer: nothing", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0.0.0", "/"),
];
await Promise.all([0, 1, 2].map(async () => {
  for (let job; (job = jobs.shift()); ) await job();
}));
await browser.close();
process.exit(failed ? 1 : 0);
