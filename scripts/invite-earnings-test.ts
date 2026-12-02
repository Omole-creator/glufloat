/**
 * Invite a friend, paid in money (lib/inviteEarnings.ts). Pure, no server.
 *
 *   npx tsx scripts/invite-earnings-test.ts
 */
import {
  INVITE_MIN_PAYOUT_KOBO,
  inviteEarningKobo,
  inviteExampleKobo,
  inviteTotals,
  isReady,
  nairaText,
} from "../lib/inviteEarnings";
import { TIER_AMOUNTS, TIER_YEARLY_AMOUNTS } from "../lib/pricing";

let failed = 0;
let passed = 0;
function ok(name: string, cond: boolean, detail = "") {
  if (cond) {
    passed++;
    console.log(`ok   ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
  }
}

// Rule 1: 30% of the monthly price, a year earns the same as a month.
ok("Basic month earns N450", inviteEarningKobo(TIER_AMOUNTS.basic) === 45_000);
ok("Plus month earns N750", inviteEarningKobo(TIER_AMOUNTS.plus) === 75_000);
ok("Premium month earns N1,350", inviteEarningKobo(TIER_AMOUNTS.dietitian) === 135_000);
ok("Premium year earns the same as a Premium month", inviteEarningKobo(TIER_YEARLY_AMOUNTS.dietitian) === 135_000);
ok("Basic year earns the same as a Basic month", inviteEarningKobo(TIER_YEARLY_AMOUNTS.basic) === 45_000);
ok("a creator-code Premium (N3,600) earns 30% of what was paid", inviteEarningKobo(360_000) === 108_000);
ok("whole naira, rounded down", inviteEarningKobo(150_050) % 100 === 0);
ok("nothing for nothing", inviteEarningKobo(0) === 0 && inviteEarningKobo(-5) === 0 && inviteEarningKobo(NaN) === 0);
const ex = inviteExampleKobo();
ok("examples match", ex.basic === 45_000 && ex.plus === 75_000 && ex.dietitian === 135_000);

// Rules 2 and 3: 14 days, and N1,000 before paying.
const now = Date.parse("2026-12-02T12:00:00Z");
const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();
ok("13 days old is not ready", !isReady({ id: 1, amount_kobo: 135_000, created_at: daysAgo(13), paid_at: null }, now));
ok("14 days old is ready", isReady({ id: 1, amount_kobo: 135_000, created_at: daysAgo(14), paid_at: null }, now));
ok("a paid one is never ready", !isReady({ id: 1, amount_kobo: 135_000, created_at: daysAgo(30), paid_at: daysAgo(1) }, now));

{
  const t = inviteTotals(
    [
      { id: 1, amount_kobo: 45_000, created_at: daysAgo(20), paid_at: null },
      { id: 2, amount_kobo: 45_000, created_at: daysAgo(3), paid_at: null },
      { id: 3, amount_kobo: 135_000, created_at: daysAgo(60), paid_at: daysAgo(30) },
    ],
    now,
  );
  ok("totals add up", t.earned === 225_000 && t.ready === 45_000 && t.waiting === 45_000 && t.paid === 135_000);
  ok("N450 ready is under the minimum", !t.payable && INVITE_MIN_PAYOUT_KOBO === 100_000);
  ok("ready ids are only the ready ones", t.readyIds.length === 1 && t.readyIds[0] === 1);
}
{
  const t = inviteTotals(
    [
      { id: 1, amount_kobo: 45_000, created_at: daysAgo(20), paid_at: null },
      { id: 2, amount_kobo: 75_000, created_at: daysAgo(15), paid_at: null },
    ],
    now,
  );
  ok("N1,200 ready can be paid", t.payable && t.ready === 120_000 && t.readyIds.length === 2);
}
ok("naira text", nairaText(135_000) === "₦1,350");

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
