// npx tsx scripts/renewal-reminder-test.ts
// The "3 days left" emails (lib/renewalReminder.ts): each must go on the day
// the app itself shows "3 days", exactly once, with plain words.
import {
  lagosDay, planDaysLeft, planDue, planReminderEmail, reminderKey, runMoment,
  trialDaysLeft, trialDue, trialReminderEmail,
} from "../lib/renewalReminder";
import { TRIAL_DAYS } from "../lib/trial";
let fail = 0;
const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log("FAIL", m); } else console.log("ok  ", m); };
const H = 3600e3, D = 24 * H;
const at = (iso: string) => Date.parse(iso);

// ---- paid plan: same count as the app banner, ceil((end - now) / 1 day) ----
// The live Plus plan ends 26 Dec 23:00 UTC = midnight Lagos as 27 Dec starts.
const plusEnd = "2026-12-26T23:00:00Z";
ok(planDaysLeft(plusEnd, at("2026-12-24T07:00:00Z")) === 3, "banner reads 3 days on 24 Dec at 8am");
ok(planDue(plusEnd, at("2026-12-24T07:40:00Z")), "plan email goes on 24 Dec (job up to an hour late)");
ok(!planDue(plusEnd, at("2026-12-23T07:00:00Z")) && !planDue(plusEnd, at("2026-12-25T07:00:00Z")), "not on 23 or 25 Dec");
ok(!planDue("2026-12-16T00:00:00Z", at("2026-12-17T07:00:00Z")), "an ended plan never");
let once = true;
for (let h = 0; h < 24 * 25; h += 1) {
  const end = new Date(at("2026-12-20T00:00:00Z") + h * H).toISOString();
  let hits = 0;
  for (let d = 0; d < 30; d++) if (planDue(end, at("2026-12-14T07:00:00Z") + d * D + (d % 4) * 15 * 60e3)) hits++;
  if (hits !== 1) { once = false; console.log("  plan end", end, "hits", hits); break; }
}
ok(once, "every plan end date gets exactly one email, whatever its hour");

// ---- trial: same count as the app badge, TRIAL_DAYS - Lagos days since start ----
const start = "2026-12-14T15:30:00Z"; // 4:30pm Lagos, Monday 14 Dec = day 1, shows 7
ok(trialDaysLeft(start, at("2026-12-14T19:00:00Z")) === TRIAL_DAYS, "start day shows 7");
ok(trialDaysLeft(start, at("2026-12-18T07:00:00Z")) === 3, "Friday 18 Dec shows 3 days left");
ok(trialDue(start, at("2026-12-18T07:00:00Z")), "trial email goes on 18 Dec");
ok(!trialDue(start, at("2026-12-17T07:00:00Z")) && !trialDue(start, at("2026-12-19T07:00:00Z")), "not on 17 or 19 Dec");
ok(trialDue("2026-12-14T23:30:00Z", at("2026-12-19T07:00:00Z")), "a start after 11pm UTC is the next Lagos day");
let tonce = true;
for (let h = 0; h < 24 * 10; h++) {
  const s = new Date(at("2026-12-01T00:00:00Z") + h * H).toISOString();
  let hits = 0;
  for (let d = 0; d < 20; d++) if (trialDue(s, at("2026-12-01T07:00:00Z") + d * D + (d % 3) * 20 * 60e3)) hits++;
  if (hits !== 1) { tonce = false; console.log("  trial start", s, "hits", hits); break; }
}
ok(tonce, "every trial gets exactly one email, whatever hour it started");
ok(lagosDay(runMoment(at("2026-12-17T07:59:00Z"))) === "2026-12-17", "a run is pinned to its own Lagos day");

// ---- the words ----
const m = planReminderEmail({ name: "Ada Obi", tier: "plus", periodEndIso: plusEnd, appUrl: "https://www.glufloat.com/app" });
ok(m.subject === "Your Glufloat Plus plan ends in 3 days", "plan subject names the plan");
ok(m.text.includes("Hello Ada,") && m.text.includes("Your last day is Saturday 26 December."), "plan: first name, last day 26 Dec");
const t = trialReminderEmail({ name: "", trialStartIso: start, appUrl: "u" });
ok(t.subject === "Your Glufloat free trial ends in 3 days", "trial subject");
ok(t.text.includes("Hello there,") && t.text.includes("Your last free day is Sunday 20 December."), "trial: no name, last free day 20 Dec");
for (const x of [m, t]) ok(!/[—–;]/.test(x.text), "no em dash, en dash or semicolon");
const x = planReminderEmail({ name: "<b>x</b>", tier: "dietitian", periodEndIso: plusEnd, appUrl: "u" });
ok(!x.html.includes("<b>x</b>") && x.subject.includes("Premium"), "name escaped, Premium named");

(async () => {
  const k1 = await reminderKey("plan", "u1", "2026-12-26"), k2 = await reminderKey("plan", "u1", "2026-12-26");
  const k3 = await reminderKey("trial", "u1", "2026-12-26"), k4 = await reminderKey("plan", "u1", "2027-01-26");
  ok(k1.length === 26 && /^[0-9A-HJKMNP-TV-Z]+$/.test(k1), "key is ULID-shaped");
  ok(k1 === k2 && k1 !== k3 && k1 !== k4, "same email = same key; trial or next month = new key");
  if (fail) { console.log(fail, "failed"); process.exit(1); } else console.log("all passed");
})();
