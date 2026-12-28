import { visitorId } from "./attribution";
import { localDayKey } from "./mealtime";

/**
 * What a visitor does before they have an account (founder, 2026-12-28): which
 * sign-up button they tap, and how far they get on the sign-up page. It goes to
 * /api/track with the blog's random visitor number. Nothing typed is ever sent.
 * The admin reads it through lib/funnelStats.ts.
 */
export const SITE_EVENTS = ["home_open", "signup_click", "signup_open", "signup_tab", "signup_start", "signup_try", "signup_error", "signup_done"] as const;
export type SiteEvent = (typeof SITE_EVENTS)[number];

/** Every sign-up button, in the words the admin screen uses. */
export const PLACES = {
  hero: "Top of the home page",
  chatgpt: "Home: ChatGPT section",
  "try-it": "Home: Let Glufloat pick your next meal",
  joy: "Home: This joy can be yours",
  pricing: "Home: prices",
  close: "Bottom of the home page",
  menu: "The menu",
  bar: "The top bar (computer)",
  about: "About page",
  blog: "End of a blog post",
  "blog-box": "Box inside a blog post",
} as const;
export type Place = keyof typeof PLACES;

/** Why an account could not be made, never what was typed. */
export const SIGNUP_ERRORS = {
  exists: "The email already has an account",
  password: "The password was not accepted",
  phone: "The phone number was too short",
  email: "The email was not accepted",
  type: "They did not say who they are",
  other: "Something else, like no internet",
} as const;
export type SignupError = keyof typeof SIGNUP_ERRORS;

export function signupErrorOf(message: string): SignupError {
  if (/already|exists|registered/i.test(message)) return "exists";
  if (/password/i.test(message)) return "password";
  if (/email/i.test(message)) return "email";
  return "other";
}

/** At most once a day per phone for each event and place. */
export function trackSite(event: SiteEvent, place = ""): void {
  try {
    const key = `gf_se_${event}_${place}`;
    const today = localDayKey();
    if (localStorage.getItem(key) === today) return;
    localStorage.setItem(key, today);
  } catch {
    /* storage blocked: count it rather than lose it */
  }
  try {
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ site: event, place, visitor: visitorId() }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* never break the page */
  }
}
