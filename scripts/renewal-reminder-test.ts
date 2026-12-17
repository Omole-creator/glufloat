// npx tsx scripts/renewal-reminder-test.ts
import { isDueForReminder, lagosDay, reminderEmail, reminderKey } from "../lib/renewalReminder";
let fail = 0;
const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log("FAIL", m); } else console.log("ok  ", m); };
const H = 3600e3, D = 24 * H;
// 08:00 Lagos on 17 Dec = 07:00 UTC
const now = Date.parse("2026-12-17T07:00:00Z");
ok(isDueForReminder("2026-12-20T12:00:00Z", now), "ends 20 Dec midday: due on 17 Dec");
ok(isDueForReminder("2026-12-20T22:59:00Z", now), "ends 20 Dec 23:59 Lagos: due");
ok(isDueForReminder("2026-12-20T23:00:00Z", now), "ends as 21 Dec starts (last day 20 Dec): due");
ok(!isDueForReminder("2026-12-20T23:00:01Z", now), "ends just after midnight into 21 Dec: not yet");
ok(!isDueForReminder("2026-12-19T23:00:00Z", now), "ends as 20 Dec starts (last day 19 Dec): was due yesterday");
ok(!isDueForReminder("2026-12-19T22:59:00Z", now), "ends 19 Dec 23:59 Lagos: was due yesterday");
ok(!isDueForReminder("2026-12-16T00:00:00Z", now), "already ended: never");
// every end date is due on exactly one daily run
let once = true;
for (let h = 0; h < 24 * 20; h += 1) {
  const end = now + 4 * D + h * H;
  let hits = 0;
  for (let d = 0; d < 30; d++) if (isDueForReminder(new Date(end).toISOString(), now + d * D + (d % 3) * 20 * 60e3)) hits++;
  if (hits !== 1) { once = false; console.log("hits", hits, new Date(end).toISOString()); break; }
}
ok(once, "each end date matches one daily run, even with the job up to 40 minutes late");
ok(lagosDay(Date.parse("2026-12-16T23:30:00Z")) === "2026-12-17", "Lagos day rolls over at 23:00 UTC");
const m = reminderEmail({ name: "Ada Obi", tier: "plus", periodEndIso: "2026-12-26T23:00:00Z", appUrl: "https://www.glufloat.com/app" });
ok(m.subject === "Your Glufloat Plus plan ends in 3 days", "subject names the plan");
ok(m.text.includes("Hello Ada,") && m.text.includes("Saturday 26 December. That is your last day."), "first name and Lagos date");
ok(!/[—–;]/.test(m.text), "no em dash, en dash or semicolon");
const x = reminderEmail({ name: "<b>x</b>", tier: "dietitian", periodEndIso: "2026-12-26T12:00:00Z", appUrl: "u" });
ok(!x.html.includes("<b>x</b>") && x.subject.includes("Premium"), "name escaped, Premium named");
(async () => {
  const k1 = await reminderKey("u1", "2026-12-26T12:00:00Z"), k2 = await reminderKey("u1", "2026-12-26T20:00:00Z"), k3 = await reminderKey("u1", "2027-01-26T12:00:00Z");
  ok(k1.length === 26 && /^[0-9A-HJKMNP-TV-Z]+$/.test(k1), "key is ULID-shaped");
  ok(k1 === k2 && k1 !== k3, "same person and end day = same key; next month = new key");
  if (fail) { console.log(fail, "failed"); process.exit(1); } else console.log("all passed");
})();
