/**
 * The gift a friend gets from a member's invite link (founder, 2026-12-26):
 * 7 free days like everybody, THEN 20% off their first month. Pure, safe on
 * client and server. Prices are the creator prices (lib/creators.ts), so
 * lib/pricing.ts already reads them as the right plan for 30 days.
 */
import { TRIAL_DAYS } from "@/lib/trial";

/** Readable copy of the inviter's first name, for display on sign-up only. */
export const INVITE_NAME_COOKIE = "gf_inv_name";

/** A first name safe to show a stranger: letters only, short. */
export function firstNameOf(name: string | null | undefined): string | null {
  const first = (name ?? "").trim().split(/\s+/)[0]?.replace(/[^\p{L}\p{M}'-]/gu, "").slice(0, 16) ?? "";
  return first ? first[0].toUpperCase() + first.slice(1) : null;
}

/** "Ada's", or "Your friend's" when the member has no usable name. */
export const giftOwner = (from: string | null) => (from ? `${from}\u2019s` : "Your friend\u2019s");

/** The gift in one line. Always says the free days come first. */
export const giftLine = (from: string | null) =>
  `${giftOwner(from)} gift: 20% off your first month, after your ${TRIAL_DAYS} free days.`;
