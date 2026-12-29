// My details' later questions, the bin on Planned meals, and one pop-up per
// visit (2026-12-29). Every read and save of meals is held in memory, so
// nothing is written. BASE= picks the port; needs QA_EMAIL / QA_PASSWORD.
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
const NEW = { sex: null, age_years: null, weight_kg: null, height_cm: null, height_estimated_at: null, weight_estimated_at: null, goals: [], activity_level: null, conditions: [], med_doses_per_day: null };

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

const PLATE = { meal: "breakfast", index: 0, ids: ["oats", "plain-yogurt"] };
/** Today, with meals and plans held in memory. */
async function world({ profile = {}, checks = [], planned = [], rewards = {}, init }) {
  const plan = [...planned], removed = [];
  const o = await open({ sex: "female", age_years: 50, weight_kg: 74, height_cm: 158, goals: ["maintain"], activity_level: "light", conditions: [], med_doses_per_day: 0, nut_allergies: ["none"], ...profile }, async (p) => {
    await p.addInitScript((day) => localStorage.setItem("gf_placard_seen", day), DAY);
    await p.addInitScript(() => localStorage.setItem("gf_sugar_targets_asked", "1"));
    if (init) await init(p);
    await p.route("**/rest/v1/meal_checks**", (r) => (r.request().method() === "GET" ? r.fulfill({ json: checks }) : r.fulfill({ status: 201, json: [] })));
    await p.route("**/rest/v1/planned_meals**", (r) => {
      const m = r.request().method();
      if (m === "GET") return r.fulfill({ json: plan });
      if (m === "DELETE") {
        const meal = new URL(r.request().url()).searchParams.get("meal").replace("eq.", "");
        removed.push(meal);
        plan.splice(plan.findIndex((x) => x.meal === meal), 1);
        return r.fulfill({ status: 204 });
      }
      const row = r.request().postDataJSON();
      plan.push(Array.isArray(row) ? row[0] : row);
      return r.fulfill({ status: 201, json: [] });
    });
    await p.route("**/api/rewards**", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { ready: true, blocked: false, prizes: true, total: 40, level: 0, levelPoints: 40, round: null, week: null, mealsToday: 0, activeToday: false, streak: 1, friends: 0, ...rewards } }) : r.continue()));
  });
  return { ...o, plan, removed };
}
const DAY = new Date(Date.now() + 3600000).toISOString().slice(0, 10);
const row = (id, label, food_ids, meal, at = new Date().toISOString()) => ({ id, kind: "meal", label, verdict: "green", checked_at: at, meal, food_ids, sizes: food_ids.map(() => "normal"), calories: 400, started_at: null, glucose_readings: [] });

async function more() {
  const w = await world({ profile: { med_doses_per_day: null }, checks: [row(1, "Boiled Eggs", ["eggs"], "breakfast")] });
  const card = w.page.getByRole("region", { name: "More about you" });
  await card.waitFor({ timeout: 20000 });
  ok("after a saved meal: the medicine question is offered", await card.getByText("Do you take diabetes medicine?").isVisible());
  await card.scrollIntoViewIfNeeded();
  await w.page.screenshot({ path: "qa-shots/more-about-you.png" });
  await card.getByRole("button", { name: "Answer now" }).click();
  const form = w.page.locator("#my-details-card");
  ok("it opens on the medicine question", await form.getByText("How many times a day do you take diabetes medicine?").waitFor({ timeout: 5000 }).then(() => true, () => false));
  await form.getByRole("button", { name: "Once a day" }).or(form.getByRole("button", { name: "Once" })).first().click();
  for (const pick of [/^Morning/, "Before eating"]) {
    await form.getByRole("button", { name: "Next", exact: true }).click();
    await form.getByRole("button", { name: pick }).click();
  }
  await form.getByRole("button", { name: "Next", exact: true }).click();
  await form.getByRole("button", { name: /^(Next|Skip)$/ }).click();
  await form.getByText("Which swallows do you eat?").waitFor();
  await form.getByRole("button", { name: "Save my details" }).click();
  await w.page.waitForTimeout(1200);
  const sent = Object.assign({}, ...w.saves);
  ok("medicine is saved from there", sent.med_doses_per_day === 1 && sent.med_relation_to_food === "before", sent);
  ok("more about you: no page errors", w.errors.length === 0, w.errors);
}

async function none() {
  const w = await world({ profile: { med_doses_per_day: null } });
  await w.page.getByRole("button", { name: /, now(, chosen)?$/ }).waitFor({ timeout: 20000 });
  await w.page.waitForTimeout(1500);
  ok("no saved meal yet: nothing asked", (await w.page.getByRole("region", { name: "More about you" }).count()) === 0);
}

async function planned() {
  // Something else was saved at this meal-time; then this meal is chosen.
  const w = await world({ checks: [row(1, "Brown Rice, Efo Riro", ["brown-rice", "efo-riro"], null)] });
  const { page } = w;
  const now = page.getByRole("button", { name: /, now(, chosen)?$/ });
  await now.waitFor({ timeout: 20000 });
  await now.click();
  await page.getByRole("button", { name: "Choose this meal" }).click();
  await page.waitForTimeout(500);
  const meal = w.plan[0]?.meal;
  await page.getByRole("button", { name: "Planned", exact: true }).click();
  const bin = page.getByRole("button", { name: `Remove ${meal} from my planned meals` });
  await bin.waitFor({ timeout: 10000 });
  const tab = page.getByRole("region", { name: "Planned meals" });
  ok("another food saved: the chosen meal is not called Saved, and has its bin", (await tab.getByText("Saved", { exact: true }).count()) === 0 && (await bin.isVisible()));
  await bin.click();
  await page.getByRole("button", { name: "Yes, remove it" }).click();
  await page.waitForTimeout(800);
  ok("it is removed", w.removed.join() === meal && (await bin.count()) === 0, w.removed);
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await page.waitForTimeout(500);
  if (!(await page.getByRole("button", { name: "Choose this meal" }).count())) await now.click();
  ok("a new one can be chosen", await page.getByRole("button", { name: "Choose this meal" }).isEnabled());
  ok("planned: no page errors", w.errors.length === 0, w.errors);
}

async function eaten() {
  const w = await world({ checks: [row(1, "x", PLATE.ids, PLATE.meal)], planned: [{ meal: PLATE.meal, plate_index: PLATE.index, food_ids: PLATE.ids, swap: null }] });
  await w.page.getByRole("button", { name: "Planned", exact: true }).click();
  const tab = w.page.getByRole("region", { name: "Planned meals" });
  const bin = tab.getByRole("button", { name: `Remove ${PLATE.meal} from my planned meals` });
  await bin.waitFor({ timeout: 15000 });
  await tab.getByText("Saved", { exact: true }).waitFor({ timeout: 8000 }).catch(() => {});
  ok("the same meal saved: Saved and the bin together", (await tab.getByText("Saved", { exact: true }).count()) === 1 && (await bin.isVisible()));
  await bin.click();
  ok("it says the record stays", await tab.getByText("It stays in your report as a meal you ate.", { exact: false }).isVisible());
  ok("the question is not squeezed", (await tab.getByText("It stays in your report", { exact: false }).boundingBox()).width > 250);
  await w.page.screenshot({ path: "qa-shots/planned-saved.png" });
  ok("saved meal: no page errors", w.errors.length === 0, w.errors);
}

/** An Android phone whose browser is ready to install. */
const android = (p) =>
  p.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36" });
    localStorage.removeItem("gf_app_installed");
    localStorage.removeItem("gf_install_later");
    window.addEventListener("load", () => setTimeout(() => {
      const e = new Event("beforeinstallprompt");
      e.prompt = async () => {};
      e.userChoice = Promise.resolve({ outcome: "dismissed" });
      window.dispatchEvent(e);
    }, 1500));
  });
async function popups() {
  for (const first of [null, "welldone"]) {
    const w = await world({ init: async (p) => {
      await android(p);
      await p.addInitScript((f) => { if (location.pathname === "/app" && f) sessionStorage.setItem("gf_popup_visit", f); else if (location.pathname !== "/app") sessionStorage.setItem("gf_popup_visit", "x"); else sessionStorage.removeItem("gf_popup_visit"); }, first);
    } });
    await w.page.reload({ waitUntil: "load" });
    await w.page.waitForTimeout(3500);
    const card = w.page.getByRole("region", { name: "Install the Glufloat app" });
    ok(first ? "a pop-up was shown: the install card waits" : "nothing shown yet: the install card shows", (await card.count()) === (first ? 0 : 1));
    if (!first) ok("and it uses up the visit", (await w.page.evaluate(() => sessionStorage.getItem("gf_popup_visit"))) === "install");
  }
}

const run = (list) => Promise.all(list.map((p) => p.catch((e) => ok("ran to the end", false, String(e).slice(0, 600)))));
await run([more(), planned()]);
await run([eaten()]);
await run([none(), popups()]);
await browser.close();
console.log(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
