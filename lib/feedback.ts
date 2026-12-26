/** What people tell us (supabase/feedback-invites-schema.sql). Pure, shared by the email, the page, the API and admin. */
export const ENDED_REASONS = {
  price: "It costs too much",
  unused: "I did not use it enough",
  payment: "I had trouble paying",
  confusing: "I did not understand how to use it",
  other: "Something else",
} as const;
export type EndedReason = keyof typeof ENDED_REASONS;
export const isEndedReason = (v: unknown): v is EndedReason => typeof v === "string" && Object.hasOwn(ENDED_REASONS, v);

/** The one-tap answers open this page. */
export const TELL_US_PATH = "/tell-us";
export const FEEDBACK_MAX = 2000;

/**
 * "What nearly stopped you from paying?" (founder, 2026-12-26): asked once per
 * account, when somebody opens /app within a week of a payment. Kept as a
 * 'feedback' row with this reason, so no new table or SQL was needed.
 */
export const PAID_REASON = "after_payment";
export const PAID_QUESTION = "What nearly stopped you from paying?";
export const PAID_NOTHING = "Nothing stopped me";
export const PAID_ASK_DAYS = 7;
