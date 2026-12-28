"use client";

import { createClient } from "@/lib/supabase/client";
import { installKind, isInstalledApp } from "@/lib/install";
import { localDayKey } from "@/lib/mealtime";

/**
 * Record a product-usage tap, so the admin can see how the app is really used
 * (see supabase/usage-schema.sql). Fire-and-forget: a failed write must never
 * get in the way of what the person is doing.
 */
export type UsageEvent =
  | "app_open" // opened /app (see trackAppOpen: at most once every 30 minutes)
  | "meal_reroll" // pressed "show me another food" on the daily meal
  | "food_search" // opened a food from search
  | "meal_logged" // tapped "I ate this" / "I ate this meal"
  | "doctor_report" // made or sent the doctor report
  | "channel_join" // tapped the WhatsApp channel link
  | "check_this_meal" // tapped "check this meal for full details"
  | "reading_logged" // saved a blood sugar reading
  | "hba1c_logged" // saved a 3-month sugar test (HbA1c)
  | "meal_test_started" // tapped "Start my meal" (a meal test, lib/mealResponse.ts)
  | "meal_test_no_before" // ...and started it without a test before eating
  | "meal_test_completed" // saved the 2-hour test on a started meal
  | "meal_test_skipped" // pressed "I will not test this time" on the 2-hour check
  | "meal_swap" // swapped one food on the blue card ("I don't have this")
  | "meal_chosen" // "Choose this meal": added to Planned meals
  | "installed_android" // opened /app from the installed app (trackInstalledOpen)
  | "installed_iphone"
  | "installed_computer"
  | "targets_skipped" // "Not now" on the blood sugar target questions
  | "streak_shared" // shared or saved the picture of their streak
  | `details_${string}` // reached a question of My details, or "details_saved" (lib/funnelStats.ts)
  | "eating_now_tap"; // "Eating now? Save it and test your sugar." on Planned meals

/** Fired once a tap that counts as activity is saved (lib/rewardsStore.ts listens). */
export const ACTIVITY = "glufloat:activity";

export async function trackUsage(event: UsageEvent): Promise<void> {
  try {
    await createClient().from("usage_events").insert({ event });
    // These two make today an active day (lib/points.ts).
    if (event === "check_this_meal" || event === "meal_reroll") window.dispatchEvent(new Event(ACTIVITY));
  } catch {
    /* never break the app over a metric */
  }
}

/** How long two opens must be apart to count as two (see below). */
const OPEN_GAP_MS = 30 * 60 * 1000;
const OPEN_KEY = "gf_open_last";

/**
 * One real open of the app.
 *
 * This is the number that answers "do people come back before every meal?", so
 * it has to mean an OPEN and not a render: a reload, a back-navigation or a tap
 * between the tools would otherwise each write a row and the answer would look
 * three times better than it is. Two opens inside half an hour are one visit;
 * breakfast, lunch and dinner are hours apart and still count as three.
 *
 * If storage is blocked (private mode) the event is sent anyway, exactly like
 * the blog reader count: slightly high beats an app that looks unopened.
 */
export function trackAppOpen(): void {
  try {
    const last = Number(localStorage.getItem(OPEN_KEY) || 0);
    if (Date.now() - last < OPEN_GAP_MS) return;
    localStorage.setItem(OPEN_KEY, String(Date.now()));
  } catch {
    /* storage blocked: count it rather than lose it */
  }
  void trackUsage("app_open");
}

const INSTALLED_KEY = "gf_installed_day";

/**
 * Opened from the installed app, once a day per phone. Neither Android nor
 * Apple tells us who installed, so somebody opening the installed app while
 * signed in is the proof (/admin, lib/installStats.ts). It has its own guard,
 * not the 30-minute one: Android's app shares storage with Chrome, so a person
 * who installs and opens it straight away would be missed.
 */
export function trackInstalledOpen(): void {
  if (!isInstalledApp()) return;
  try {
    const today = localDayKey();
    if (localStorage.getItem(INSTALLED_KEY) === today) return;
    localStorage.setItem(INSTALLED_KEY, today);
  } catch {
    /* storage blocked: count it, the admin counts people and not opens */
  }
  void trackUsage(`installed_${installKind(navigator.userAgent, navigator.maxTouchPoints) ?? "computer"}`);
}
