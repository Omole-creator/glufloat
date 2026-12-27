import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "./adminFetch";
import { hospitalLive } from "./hospitalPlans";
import type { HospitalRow } from "./hospitalServer";
import { currentMeal, localDayKey, type NamedMeal } from "./mealtime";
import { isExtraFood } from "./nextMeal";
import { isPatientPays } from "./patientPays";
import { trialDaysLeft } from "./renewalReminder";
import { loadPoints, rewardSettings, rewardsFor } from "./rewardsServer";

/** A streak shorter than this is not worth a reminder. */
export const MIN_STREAK = 3;
/** The reminders must never wait long for either answer below. */
const GIVE_UP_MS = 12_000;

/** The answer, or `other` when the database fails or is slow. */
async function orElse<T>(work: Promise<T>, other: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((done) => {
    timer = setTimeout(() => done(other), GIVE_UP_MS);
  });
  try {
    return await Promise.race([work.catch(() => other), late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Who has already saved this meal today, so needs no reminder of it (founder,
 * 2026-12-27: fewer notifications). A snack is not the meal. On any failure
 * nobody is left out.
 */
export function alreadySaved(admin: SupabaseClient, meal: NamedMeal, now = new Date()): Promise<Set<string>> {
  const find = async () => {
    type Row = { user_id: string; checked_at: string; meal: NamedMeal | null; food_ids: string[] | null };
    const { rows, ok } = await fetchAll<Row>(
      () =>
        admin
          .from("meal_checks")
          .select("user_id,checked_at,meal,food_ids")
          .gte("checked_at", new Date(`${localDayKey(now)}T00:00:00+01:00`).toISOString())
          .order("id") as never,
    );
    if (!ok) return new Set<string>();
    return new Set(
      rows
        .filter((r) => !r.food_ids?.length || r.food_ids.some((id) => !isExtraFood(id)))
        .filter((r) => (r.meal ?? currentMeal(new Date(r.checked_at))) === meal)
        .map((r) => r.user_id),
    );
  };
  return orElse(find(), new Set<string>());
}

/**
 * Whose streak goes out at midnight unless they do something today, and how
 * long it is (founder, 2026-12-27). Only people who can still open a meal:
 * telling somebody whose plan has ended to open one would lead to a pay screen.
 * Any failure or a slow database answers "nobody", so everybody still gets the
 * ordinary dinner reminder.
 */
export function streaksEndingTonight(admin: SupabaseClient, now = Date.now()): Promise<Map<string, number>> {
  return orElse(find(admin, now), new Map<string, number>());
}

async function find(admin: SupabaseClient, now: number): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const settings = await rewardSettings(admin);
  const start = rewardsFor(settings, null)?.start;
  if (!start) return out;

  for (const [id, p] of await loadPoints(admin, start)) {
    if (p.owns && p.state.streakEndsTonight && p.state.streak >= MIN_STREAK) out.set(id, p.state.streak);
  }
  if (out.size === 0) return out;

  const ids = [...out.keys()];
  const [profiles, subs, patients] = await Promise.all([
    admin.from("profiles").select("id,trial_start").in("id", ids),
    admin.from("subscriptions").select("user_id,current_period_end").in("user_id", ids),
    admin.from("hospital_patients").select("*,hospitals(*)").in("user_id", ids).eq("status", "active"),
  ]);
  if (profiles.error || subs.error || patients.error) return new Map();

  const open = new Set<string>();
  for (const p of profiles.data) if (p.trial_start && trialDaysLeft(p.trial_start as string, now) > 0) open.add(p.id as string);
  for (const s of subs.data) if (Date.parse(s.current_period_end as string) > now) open.add(s.user_id as string);
  for (const r of patients.data) {
    // The same rules as hospitalStatusFor (lib/hospitalServer.ts).
    const h = r.hospitals as HospitalRow | null;
    if (!h || h.kind === "doctor" || !hospitalLive(h)) continue;
    if (!isPatientPays(h) || (r.paid_until && Date.parse(r.paid_until as string) > now)) open.add(r.user_id as string);
  }
  for (const id of ids) if (!open.has(id)) out.delete(id);
  return out;
}
