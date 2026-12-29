/**
 * How invites from members are doing (Admin > Dashboard). Pure.
 * Test: npx tsx scripts/invite-stats-test.ts
 *
 * Opened is phones that opened a link in the period. Joined is friends who
 * signed up in the period, and used (saved a
 * meal within 72 hours, the points rule) / paid follow THOSE friends, whenever they
 * did it, so the steps are always about the same people.
 */
import { friendQualifiedAt } from "./points";

export interface InviteRow {
  inviter: string;
  opened: number;
  joined: number;
  used: number;
  paid: number;
}

export function inviteStats(x: {
  visits: { referrer_user_id: string; created_at: string }[];
  referrals: { referred_user_id: string; referrer_user_id: string; created_at: string }[];
  /** When each account was made. A friend missing here is left out (test accounts). */
  joinedAt: Map<string, string>;
  /** When each person saved a meal. */
  meals: Map<string, string[]>;
  payers: Set<string>;
  inPeriod: (iso: string) => boolean;
}): { total: InviteRow; rows: InviteRow[] } {
  const by = new Map<string, InviteRow>();
  const row = (id: string) => by.get(id) ?? by.set(id, { inviter: id, opened: 0, joined: 0, used: 0, paid: 0 }).get(id)!;
  for (const v of x.visits) if (x.inPeriod(v.created_at)) row(v.referrer_user_id).opened++;
  for (const r of x.referrals) {
    const joined = x.joinedAt.get(r.referred_user_id);
    if (!joined || !x.inPeriod(r.created_at)) continue;
    const t = row(r.referrer_user_id);
    t.joined++;
    if (friendQualifiedAt(joined, x.meals.get(r.referred_user_id) ?? [])) t.used++;
    if (x.payers.has(r.referred_user_id)) t.paid++;
  }
  const rows = [...by.values()].sort((a, b) => b.paid - a.paid || b.used - a.used || b.joined - a.joined || b.opened - a.opened);
  const total = rows.reduce(
    (s, r) => ({ ...s, opened: s.opened + r.opened, joined: s.joined + r.joined, used: s.used + r.used, paid: s.paid + r.paid }),
    { inviter: "all", opened: 0, joined: 0, used: 0, paid: 0 },
  );
  return { total, rows };
}
