// Height in My details on a phone: cm or feet, the estimate, male or female
// first, and no weight status from a guess. Profile reads are changed and saves
// are caught here, so nothing is written. BASE= picks the port; needs
// QA_EMAIL / QA_PASSWORD. Pictures: qa-shots/height-*.png.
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
const NEW = { sex: null, age_years: null, weight_kg: null, height_cm: null, height_estimated_at: null, nut_allergies: null, goals: [], activity_level: null, conditions: [], med_doses_per_day: null };

const browser = await chromium.launch();
async function open(over) {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 780 } })).newPage();
  page.setDefaultTimeout(12000);
  const errors = [], saves = [];
  let row = { ...over };
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/api/track", (r) => r.fulfill({ status: 204 }));
  await page.route("**/rest/v1/weight_history**", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 201 }) : r.continue()));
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
  await page.goto(`${BASE}/signin`, { waitUntil: "networkidle" });
  await page.getByLabel("Your email").fill(process.env.QA_EMAIL);
  await page.getByLabel("Your password").fill(process.env.QA_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/app", { timeout: 30000 });
  await page.getByRole("navigation", { name: "Dashboard sections" }).filter({ visible: true }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  const bar = page.getByRole("navigation", { name: "Dashboard sections" }).filter({ visible: true });
  // With points on, My details lives in More.
  await bar.getByRole("button", { name: "Invite" }).waitFor();
  await bar.getByRole("button", { name: "More" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /My details/ }).click();
  const card = page.locator("#my-details-card");
  await card.waitFor({ timeout: 10000 });
  return { page, card, errors, saves };
}
const btn = (card, name) => card.getByRole("button", { name, exact: true });

async function firstTime() {
  const { page, card, errors, saves } = await open(NEW);
  for (let i = 0; i < 12 && !(await card.getByText("Are you male or female?").count()); i++) {
    if (await card.getByText("How active are you?").count()) await card.getByRole("button").filter({ hasText: "Light" }).first().click();
    await card.getByRole("button", { name: /^(Next|Skip)$/ }).click();
    await page.waitForTimeout(150);
  }
  ok("male or female cannot be skipped", (await btn(card, "Next").isDisabled()) && (await btn(card, "Skip").count()) === 0 && (await card.getByText("Please choose male or female to continue.").isVisible()));
  await page.screenshot({ path: "qa-shots/height-sex.png" });
  await btn(card, "Female").click();
  await card.getByLabel("How old are you?").fill("50");
  await btn(card, "Next").click();
  await card.getByLabel("Weight", { exact: true }).fill("74");
  const h = card.getByLabel("Height", { exact: true });
  ok("the box says how to write it", (await h.getAttribute("placeholder")) === "165 or 5'5");
  await h.fill("5'7");
  ok("feet become cm", await card.getByText("That is 170 cm.").isVisible());
  await h.fill("5.7");
  ok("5.7 is 5 foot 7", await card.getByText("That is 170 cm.").isVisible());
  await h.fill("57");
  await btn(card, "Next").click();
  ok("a height we cannot read is not saved", (await card.getByText("Type your height like 165 or 5'5.").isVisible()) && saves.length === 0, saves);
  await btn(card, "I don't know my height").click();
  ok("the estimates", (await card.getByText("Select an estimated height").isVisible()) && (await card.getByText("Average (about 5'2)").isVisible()) && (await card.getByText("You can change it any time.").isVisible()));
  await btn(card, "I don't know my height").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "qa-shots/height-options.png", fullPage: true });
  await card.getByRole("button", { name: "Average (about 5'2)" }).click();
  ok("picked: the box and the line", (await h.inputValue()) === "158" && (await card.getByText("Estimated height: about 158 cm.").isVisible()) && (await card.getByText("Select an estimated height").count()) === 0);
  await page.screenshot({ path: "qa-shots/height-picked.png", fullPage: true });
  await btn(card, "Back").click();
  await btn(card, "Male").click();
  await btn(card, "Next").click();
  ok("changing to male moves the estimate", (await h.inputValue()) === "168");
  await h.fill("165");
  ok("typing a real height drops the estimate", (await card.getByText("That is 165 cm.").isVisible()) && (await card.getByText("Estimated").count()) === 0);
  await btn(card, "I don't know my height").click();
  await card.getByRole("button", { name: "Average (about 5'6)" }).click();
  ok("nothing wider than the phone", (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  await btn(card, "Next").click();
  await card.getByRole("button").filter({ hasText: "Light" }).first().click();
  await btn(card, "Next").click();
  await card.getByRole("button", { name: /^(Next|Skip)$/ }).click();
  await btn(card, "No").click();
  await btn(card, "Save my details").click();
  // Until it has reached the save: the database is sometimes slow to answer.
  for (let i = 0; i < 40 && !saves.length; i++) await page.waitForTimeout(400);
  await page.waitForTimeout(1200);
  const sent = Object.assign({}, ...saves);
  ok("saved with the mark", sent.height_cm === 168 && !!sent.height_estimated_at && sent.sex === "male", sent);
  ok("first time: no page errors", errors.length === 0, errors);
}

async function guessed() {
  const { page, card, errors, saves } = await open({ sex: "female", age_years: 50, weight_kg: 74, height_cm: 158, height_estimated_at: DAYS(15), goals: ["gain_weight"], activity_level: "light", conditions: [], med_doses_per_day: 0 });
  ok("estimate: calories show, weight status does not", (await card.getByText("kcal a day").isVisible()) && (await card.getByText("Weight status").count()) === 0);
  ok("estimate: no line about their weight", (await card.getByText("for your weight", { exact: false }).count()) === 0);
  ok("estimate: said on the summary", await card.getByText("about 158 cm (estimate)").isVisible());
  ok("asked again after two weeks", await card.getByText("Do you know your height now?").isVisible());
  await page.screenshot({ path: "qa-shots/height-summary.png", fullPage: true });
  await btn(card, "Not yet").click();
  ok("Not yet puts it away", (await card.getByText("Do you know your height now?").count()) === 0);
  await card.getByRole("button", { name: "Change: Height and weight" }).click();
  await card.getByLabel("Height", { exact: true }).fill("5'4");
  await btn(card, "Save my details").click();
  // Until it has reached the save: the database is sometimes slow to answer.
  for (let i = 0; i < 40 && !saves.length; i++) await page.waitForTimeout(400);
  await page.waitForTimeout(1200);
  const sent = Object.assign({}, ...saves);
  ok("a real height clears the mark", sent.height_cm === 163 && sent.height_estimated_at === null, sent);
  // The sugar targets come first after a save.
  await page.getByRole("button", { name: "Not now" }).filter({ visible: true }).first().click().catch(() => {});
  ok("and the weight status comes back", await card.getByText("Weight status").first().waitFor({ timeout: 5000 }).then(() => true, () => false));
  ok("estimate: no page errors", errors.length === 0, errors);
}

await Promise.all([firstTime(), guessed()].map((p) => p.catch((e) => ok("ran to the end", false, String(e).slice(0, 600)))));
await Promise.all(browser.contexts().flatMap((c) => c.pages()).map((p) => p.unrouteAll({ behavior: "ignoreErrors" })));
await browser.close();
console.log(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
