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
