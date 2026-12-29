import { MEMBER_EMAILS, MEMBER_EMAIL_KINDS, composeMemberEmail, memberEmailFor, type MemberState } from "../lib/memberEmails";
import { nairaLabel, TIER_AMOUNTS } from "../lib/pricing";
let bad = 0;
const ok = (n: string, c: boolean, got?: unknown) => { if (!c) bad++; console.log(`${c ? "ok  " : "FAIL"} ${n}${c ? "" : ` got ${JSON.stringify(got)}`}`); };
const now = Date.parse("2026-12-24T06:00:00Z"), D = 86_400_000;
const iso = (d: number) => new Date(now + d * D).toISOString();
const full = { sex: "male", ageYears: 50, weightKg: 80, heightCm: 170, activityLevel: "light", medDosesPerDay: 1, nutAllergies: null };
const none = { sex: null, ageYears: null, weightKg: null, heightCm: null, activityLevel: null, medDosesPerDay: null, nutAllergies: null };
const base: MemberState = { userType: "diabetic", staff: false, covered: false, practiceLapsed: false, trialStart: iso(-1), subEnd: null, subTier: null, subAmount: null, details: full, lastOpenDay: "2026-12-23", hasPush: false, endedSent: [] };
const f = (o: Partial<MemberState>, at = now) => memberEmailFor({ ...base, ...o }, at);
ok("trial, details done", f({}) === "ready"); ok("trial, details missing", f({ details: none }) === "details");
ok("family too", f({ userType: "caregiver" }) === "ready");
ok("health professional never", f({ userType: "health_pro" }) === null); ok("not set never", f({ userType: null }) === null); ok("staff never", f({ staff: true }) === null);
ok("3 days away", f({ lastOpenDay: "2026-12-21" }) === "away"); ok("4 days away is the morning email", f({ lastOpenDay: "2026-12-20" }) === "ready");
ok("phone reminders: no morning email", f({ hasPush: true }) === null); ok("...but still the 3-day one", f({ hasPush: true, lastOpenDay: "2026-12-21" }) === "away");
ok("no second email on trial reminder day", f({ trialStart: iso(-4) }) === null, f({ trialStart: iso(-4) }));
ok("no second email on plan reminder day", f({ trialStart: iso(-60), subEnd: new Date(Date.parse("2026-12-24T07:00:00Z") + 2.5 * D).toISOString(), subTier: "plus", subAmount: 250000 }) === null);
const basic = { trialStart: iso(-60), subEnd: iso(20), subTier: "basic", subAmount: 150000 };
ok("basic needs only the health question (or an old medicine answer)", f({ ...basic, details: { ...none, nutAllergies: ["none"] } }) === "ready" && f({ ...basic, details: { ...none, medDosesPerDay: 0 } }) === "ready" && f({ ...basic, details: none }) === "details");
const over = { trialStart: iso(-30) };
ok("ended, once", f(over) === "ended"); ok("ended, family", f({ ...over, userType: "caregiver" }) === "ended_family");
const e1 = { kind: "ended" as const, sentAt: iso(-3) }, e14 = { kind: "ended" as const, sentAt: iso(-14) };
ok("then quiet", f({ ...over, endedSent: [e1] }) === null); ok("one reminder at 14 days", f({ ...over, endedSent: [e14] }) === "ended_again");
ok("then never again", f({ trialStart: iso(-90), endedSent: [{ kind: "ended", sentAt: iso(-60) }, { kind: "ended_again", sentAt: iso(-46) }] }) === null);
ok("a later plan that ends starts afresh", f({ trialStart: iso(-90), subEnd: iso(-1), endedSent: [{ kind: "ended", sentAt: iso(-60) }] }) === "ended");
ok("never started the free week", f({ trialStart: null }) === null);
ok("lapsed dietitian patient left to her", f({ ...over, practiceLapsed: true }) === null); ok("covered patient", f({ ...over, covered: true }) === "ready");
for (const day of Array.from({ length: 40 }, (_, i) => i)) { const at = now + day * D; const k = f({ trialStart: iso(0) }, at); if (day > 7 && k !== "ended") bad++; }
for (const k of MEMBER_EMAIL_KINDS) {
  const m = composeMemberEmail(k, "https://www.glufloat.com", "{{ first_name }}"); const all = m.subject + m.text;
  ok(`${k}: words`, !/\u2014|undefined|\{name\}/.test(all + m.body) && m.body.includes(`https://www.glufloat.com${MEMBER_EMAILS[k].path}`) && m.text.includes("{{ first_name }}"), m);
}
ok("price in the email is the real one", nairaLabel(TIER_AMOUNTS.basic) === "N1,500" && MEMBER_EMAILS.ended.before.join().includes("\u20a61,500"));
console.log(bad ? `${bad} FAILED` : "all passed"); process.exit(bad ? 1 : 0);
