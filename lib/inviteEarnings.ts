/**
 * Invite a friend, paid in money (founder, 2026-12-02). Pure, so
 * scripts/invite-earnings-test.ts runs every rule with no server. Run it after
 * any edit here.
 *
 * The four rules the founder agreed:
 *  1. The inviter earns 30% of the friend's plan's MONTHLY price, once, on the
 *     friend's first payment. A yearly payment earns the same as a monthly one
 *     (30% of a yearly Premium would be N12,960 for one invite). A discounted
 *     payment (creator code) earns 30% of what was really paid.
 *  2. It is paid only once it is 14 days old (a refund window).
 *  3. It is paid only once N1,000 or more is ready, so nobody is sent N450 at a time.
 *  4. Somebody inviting their own second account still pays 70%: accepted.
 */
import { TIER_AMOUNTS, tierForAmount } from "./pricing";

export const INVITE_SHARE = 0.3;
export const INVITE_WAIT_DAYS = 14;
export const INVITE_MIN_PAYOUT_KOBO = 100_000; // N1,000

const DAY_MS = 24 * 60 * 60 * 1000;

/** What the inviter earns from a friend's first payment, in kobo (whole naira, rounded down). */
export function inviteEarningKobo(paidKobo: number): number {
  if (!Number.isFinite(paidKobo) || paidKobo <= 0) return 0;
  const monthly = TIER_AMOUNTS[tierForAmount(paidKobo)];
  const base = Math.min(paidKobo, monthly);
  return Math.floor((base * INVITE_SHARE) / 100) * 100;
}

/** What 30% of each plan's monthly price is, for the screen. */
export function inviteExampleKobo(): { basic: number; plus: number; dietitian: number } {
  return {
    basic: inviteEarningKobo(TIER_AMOUNTS.basic),
    plus: inviteEarningKobo(TIER_AMOUNTS.plus),
    dietitian: inviteEarningKobo(TIER_AMOUNTS.dietitian),
  };
}

export interface InviteEarningRow {
  id: number;
  amount_kobo: number;
  created_at: string;
  paid_at: string | null;
}

/** Old enough to pay (rule 2). */
export function isReady(row: InviteEarningRow, now = Date.now()): boolean {
  return !row.paid_at && now - new Date(row.created_at).getTime() >= INVITE_WAIT_DAYS * DAY_MS;
}

/** The day an earning becomes ready to pay. */
export function readyOn(row: InviteEarningRow): Date {
  return new Date(new Date(row.created_at).getTime() + INVITE_WAIT_DAYS * DAY_MS);
}

export interface InviteTotals {
  earned: number;
  /** Not paid yet, still inside the 14 days. */
  waiting: number;
  /** Not paid yet, 14 days old. */
  ready: number;
  paid: number;
  /** Rule 3: ready money reaches the minimum, so it goes out with the next payment. */
  payable: boolean;
  readyIds: number[];
}

export function inviteTotals(rows: InviteEarningRow[], now = Date.now()): InviteTotals {
  const t: InviteTotals = { earned: 0, waiting: 0, ready: 0, paid: 0, payable: false, readyIds: [] };
  for (const r of rows) {
    t.earned += r.amount_kobo;
    if (r.paid_at) t.paid += r.amount_kobo;
    else if (isReady(r, now)) {
      t.ready += r.amount_kobo;
      t.readyIds.push(r.id);
    } else t.waiting += r.amount_kobo;
  }
  t.payable = t.ready >= INVITE_MIN_PAYOUT_KOBO;
  return t;
}

/** "N1,350" from kobo. */
export function nairaText(kobo: number): string {
  return `₦${Math.round(kobo / 100).toLocaleString("en-NG")}`;
}
