import { inviteStats } from "../lib/inviteStats";
import { firstNameOf, giftLine } from "../lib/friendGift";
import { TIER_CREATOR_AMOUNTS } from "../lib/creators";
import { TIERS, periodMsForAmount, tierForAmount } from "../lib/pricing";
let bad = 0;
const ok = (n: string, c: boolean, got?: unknown) => { if (!c) bad++; console.log(`${c ? "ok  " : "FAIL"} ${n}${c ? "" : ` got ${JSON.stringify(got)}`}`); };
const d = (s: string) => `2026-12-${s}T10:00:00Z`;
const s = inviteStats({
  visits: [{ referrer_user_id: "a", created_at: d("10") }, { referrer_user_id: "a", created_at: d("11") }, { referrer_user_id: "b", created_at: "2026-11-01T00:00:00Z" }],
  referrals: [
    { referred_user_id: "f1", referrer_user_id: "a", created_at: d("10") },
    { referred_user_id: "f2", referrer_user_id: "a", created_at: d("11") },
    { referred_user_id: "test", referrer_user_id: "a", created_at: d("11") },
    { referred_user_id: "old", referrer_user_id: "b", created_at: "2026-11-01T00:00:00Z" },
  ],
  joinedAt: new Map([["f1", d("10")], ["f2", d("11")], ["old", "2026-11-01T00:00:00Z"]]),
  meals: new Map([["f1", [d("12")]], ["f2", [d("20")]]]),
  payers: new Set(["f1", "old"]),
  inPeriod: (i) => i >= "2026-12",
});
ok("totals", JSON.stringify([s.total.opened, s.total.joined, s.total.used, s.total.paid]) === "[2,2,1,1]", s.total);
ok("only this period's inviters", s.rows.length === 1, s.rows);
ok("first name", firstNameOf("  ada obi ") === "Ada"); ok("no name", firstNameOf("") === null && firstNameOf("08123") === null && firstNameOf(null) === null);
ok("nothing but letters", firstNameOf("<b>Ada</b>") === "BAdab", firstNameOf("<b>Ada</b>")); ok("Yoruba letters kept", firstNameOf("Ṣọlá A") === "Ṣọlá");
ok("gift says after the free days", giftLine("Ada") === "Ada\u2019s gift: 20% off your first month, after your 7 free days.", giftLine("Ada"));
for (const t of TIERS) ok(`${t} gift price is 20% off, right plan, 30 days`, tierForAmount(TIER_CREATOR_AMOUNTS[t]) === t && periodMsForAmount(TIER_CREATOR_AMOUNTS[t]) === 30 * 86_400_000);
console.log(bad ? `${bad} FAILED` : "all passed"); process.exit(bad ? 1 : 0);
