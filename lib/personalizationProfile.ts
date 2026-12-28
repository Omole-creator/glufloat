"use client";

import { createClient } from "@/lib/supabase/client";
import { currentUser } from "@/lib/authUser";
import { forget, PROFILE, shared, WEIGHT } from "@/lib/readCache";
import type { Goal } from "./personalization";
import type { ActivityLevel, Sex, Condition } from "./tdee";
import { normalizeMealPattern } from "./mealPattern";
import type { NamedMeal } from "./mealtime";

/**
 * A person's own goal / activity / meal-pattern / health-profile settings
 * (profiles.goals, .activity_level, .meal_pattern, and the health-profile
 * columns added by supabase/health-profile-schema.sql). Read and write are
 * best-effort, same pattern as lib/history.ts: a failed read must never break
 * the app, it just falls back to "nothing set" (all defaults, i.e. today's
 * unpersonalized behaviour) — this is also what makes it safe to deploy
 * before health-profile-schema.sql has been run: the new columns simply read
 * back as null/empty until then.
 */

export type MedTime = "morning" | "afternoon" | "evening";

/**
 * Which diabetes medicine (profiles.med_types, data-collection-schema.sql).
 * Stored only: it changes no advice and no meal. It is kept because metformin,
 * the sugar-lowering tablets and insulin move blood sugar very differently, so
 * a sugar test means little later without knowing which one was taken.
 */
export type MedType = "metformin" | "sulfonylurea" | "insulin" | "other" | "unknown";

export const MED_TYPE_OPTIONS: { value: MedType; label: string }[] = [
  { value: "metformin", label: "Metformin" },
  { value: "sulfonylurea", label: "Glimepiride, gliclazide or glibenclamide" },
  { value: "insulin", label: "Insulin injection" },
  { value: "other", label: "Another medicine" },
  { value: "unknown", label: "I don't know the name" },
];
const VALID_MED_TYPES = new Set<string>(MED_TYPE_OPTIONS.map((o) => o.value));

/**
 * "Which swallows do you eat?" (profiles.swallows, swallow-schema.sql). Free on
 * every tier. The blue card only offers the traditional swallows ticked here;
 * nothing ticked means every swallow takes its turn. Oat swallow is not on the
 * list: it is always offered (founder, 2026-10-12). The ids match SWALLOW_IDS
 * in lib/nextMeal.ts.
 */
export const SWALLOW_OPTIONS: { value: string; label: string }[] = [
  { value: "garri-eba", label: "Eba (garri)" },
  { value: "pounded-yam", label: "Pounded yam" },
  { value: "amala-yam", label: "Amala (yam flour)" },
  { value: "amala-plantain", label: "Amala (plantain flour)" },
  { value: "fufu-akpu", label: "Fufu (akpu)" },
  { value: "cocoyam-fufu", label: "Cocoyam fufu" },
  { value: "lafun", label: "Lafun" },
  { value: "pupuru", label: "Pupuru" },
  { value: "semovita", label: "Semovita" },
  { value: "wheat-swallow", label: "Wheat swallow" },
  { value: "tuwo-shinkafa", label: "Tuwo shinkafa" },
  { value: "tuwo-masara", label: "Tuwo masara" },
  { value: "tuwo-dawa", label: "Tuwo dawa" },
  { value: "acha", label: "Acha" },
  { value: "starch-delta", label: "Delta starch" },
];
const VALID_SWALLOWS = new Set<string>(SWALLOW_OPTIONS.map((o) => o.value));

const NUT_DEVICE_KEY = "gf_nut_allergies";

function readNutDevice(): string[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(NUT_DEVICE_KEY) || "null");
    return Array.isArray(v) ? v.map(String) : null;
  } catch {
    return null;
  }
}

/** The account, and the device too, so the answer holds even before the column exists. */
async function writeNutAllergies(list: string[] | null): Promise<void> {
  if (list === null) return;
  try {
    localStorage.setItem(NUT_DEVICE_KEY, JSON.stringify(list));
  } catch {
    /* storage blocked */
  }
  try {
    const user = await currentUser();
    if (user) await createClient().from("profiles").update({ nut_allergies: list }).eq("id", user.id);
  } catch {
    /* column not there yet */
  }
}

/** Which measure is an estimate, and since when. Kept on the phone too, until its SQL has run. */
type Estimate = "height" | "weight";
function readEstimateDevice(what: Estimate, uid: string): string | null {
  try {
    const [who, at] = (localStorage.getItem(`gf_${what}_estimated`) ?? "").split("|");
    return who === uid && at ? at : null;
  } catch {
    return null;
  }
}

async function writeEstimate(what: Estimate, uid: string, at: string | null): Promise<void> {
  try {
    if (at) localStorage.setItem(`gf_${what}_estimated`, `${uid}|${at}`);
    else localStorage.removeItem(`gf_${what}_estimated`);
  } catch {
    /* storage blocked */
  }
  try {
    await createClient().from("profiles").update(what === "height" ? { height_estimated_at: at } : { weight_estimated_at: at }).eq("id", uid);
  } catch {
    /* column not there yet */
  }
}

/** Save just the nut answer (the card on Today), and tell the page. */
export async function saveNutAllergies(list: string[]): Promise<void> {
  await writeNutAllergies(list);
  forget(PROFILE);
  window.dispatchEvent(new Event(PERSONALIZATION_CHANGED));
}

export interface PersonalizationProfile {
  goals: Goal[];
  activityLevel: ActivityLevel | null;
  mealPattern: NamedMeal[];
  sex: Sex | null;
  ageYears: number | null;
  weightKg: number | null;
  heightCm: number | null;
  /** When they picked an estimated height; null for a real one. While it is
   *  set, no weight status or BMI is shown anywhere (founder, 2026-12-27). */
  heightEstimatedAt: string | null;
  /** The same for a weight picked from the pictures (founder, 2026-12-28). It
   *  is never written to weight_history, so no graph or flag is built on it. */
  weightEstimatedAt: string | null;
  conditions: Condition[];
  medDosesPerDay: number | null;
  medTimes: MedTime[];
  medRelationToFood: "before" | "after" | null;
  medTypes: MedType[];
  /** The traditional swallows they eat. Empty = all of them. */
  swallows: string[];
  /** Nut allergy answer (lib/nutAllergy.ts). Null = not answered yet. */
  nutAllergies: string[] | null;
}

const EMPTY: PersonalizationProfile = {
  goals: [],
  activityLevel: null,
  mealPattern: ["breakfast", "lunch", "dinner"],
  sex: null,
  ageYears: null,
  weightKg: null,
  heightCm: null,
  heightEstimatedAt: null,
  weightEstimatedAt: null,
  conditions: [],
  medDosesPerDay: null,
  medTimes: [],
  medRelationToFood: null,
  medTypes: [],
  swallows: [],
  nutAllergies: null,
};

const VALID_GOALS = new Set<string>(["maintain", "lose_weight", "gain_weight", "build_muscle"]);
// 'active' is the pre-health-profile-schema value (see personalization-schema.sql);
// normalised to 'very_active', the closest tier on the 5-value scale.
const VALID_ACTIVITY = new Set<string>(["sedentary", "light", "moderate", "very_active", "extra_active", "active"]);
const VALID_CONDITIONS = new Set<string>(["hypertension", "high_cholesterol", "kidney_disease"]);
const VALID_MED_TIMES = new Set<string>(["morning", "afternoon", "evening"]);

/** Fired after a successful save, so anything reading the profile (today's meal) can refresh without a reload. Same shape as INTAKE_CHANGED in lib/history.ts. */
export const PERSONALIZATION_CHANGED = "glufloat:personalization-changed";

function notifyChanged(): void {
  // Cleared before the page is told, so every card re-reads the new answers.
  forget(PROFILE, WEIGHT);
  try {
    window.dispatchEvent(new Event(PERSONALIZATION_CHANGED));
  } catch {
    /* no window (server) or blocked; nothing depends on it */
  }
}

function normalizeActivity(raw: unknown): ActivityLevel | null {
  if (typeof raw !== "string" || !VALID_ACTIVITY.has(raw)) return null;
  return raw === "active" ? "very_active" : (raw as ActivityLevel);
}

/**
 * The person's saved details. Every card on the page asks for this, so the
 * answer is shared (lib/readCache.ts) and cleared the moment a save lands.
 */
export function readPersonalizationProfile(): Promise<PersonalizationProfile> {
  return shared(`${PROFILE}details`, readPersonalizationProfileFresh);
}

async function readPersonalizationProfileFresh(): Promise<PersonalizationProfile> {
  try {
    const supabase = createClient();
    const user = await currentUser();
    if (!user) return EMPTY;
    // Everything in one read. It used to be three reads (the details, then
    // med_types, then swallows), each on its own so a database missing one
    // migration lost only that field. The step-by-step reads below still run,
    // but only when this one fails. Every column, so a new one is simply missing
    // until its SQL is run, and can never be left out of a list by mistake.
    const oneRead = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();
    const fullResult = !oneRead.error
      ? oneRead
      : await supabase
      .from("profiles")
      .select(
        "goals,activity_level,meal_pattern,sex,age_years,weight_kg,height_cm,conditions,med_doses_per_day,med_times,med_relation_to_food",
      )
      .eq("id", user.id)
      .single();
    // Tolerate a database that has not yet run health-profile-schema.sql —
    // without this fallback, the pre-existing goals/activity/meal-pattern
    // read would come back empty the moment this file shipped ahead of the
    // SQL, instead of just losing the new health-profile fields.
    const data: Record<string, unknown> | null = fullResult.error
      ? ((
          await supabase
            .from("profiles")
            .select("goals,activity_level,meal_pattern")
            .eq("id", user.id)
            .single()
        ).data ?? null)
      : fullResult.data;
    if (!data) return EMPTY;
    // Its own read, so a database without data-collection-schema.sql loses
    // only this one field, never the rest of the profile.
    let medTypes: MedType[] = [];
    try {
      const mt = !oneRead.error ? oneRead : await supabase.from("profiles").select("med_types").eq("id", user.id).single();
      const raw = (mt.data as unknown as { med_types?: unknown } | null)?.med_types;
      medTypes = (Array.isArray(raw) ? raw : []).filter((t): t is MedType => VALID_MED_TYPES.has(t));
    } catch {
      /* column not there yet */
    }
    // Its own read too (swallow-schema.sql), for the same reason.
    let swallows: string[] = [];
    try {
      const sw = !oneRead.error ? oneRead : await supabase.from("profiles").select("swallows").eq("id", user.id).single();
      const raw = (sw.data as unknown as { swallows?: unknown } | null)?.swallows;
      swallows = (Array.isArray(raw) ? raw : []).filter((t): t is string => VALID_SWALLOWS.has(t));
    } catch {
      /* column not there yet */
    }
    const goals = (Array.isArray(data.goals) ? data.goals : []).filter(
      (g): g is Goal => VALID_GOALS.has(g),
    );
    // Its own read, like swallows, and the device copy until
    // supabase/nut-allergy-schema.sql has been run.
    let nutAllergies: string[] | null = null;
    try {
      const na = !oneRead.error ? oneRead : await supabase.from("profiles").select("nut_allergies").eq("id", user.id).maybeSingle();
      const raw = (na.data as unknown as { nut_allergies?: unknown } | null)?.nut_allergies;
      if (Array.isArray(raw)) nutAllergies = raw.map(String);
    } catch {
      /* column not there yet */
    }
    nutAllergies = nutAllergies ?? readNutDevice();

    const conditions = (Array.isArray(data.conditions) ? data.conditions : []).filter(
      (c): c is Condition => VALID_CONDITIONS.has(c),
    );
    const medTimes = (Array.isArray(data.med_times) ? data.med_times : []).filter(
      (t): t is MedTime => VALID_MED_TIMES.has(t),
    );
    const medRelationToFood =
      data.med_relation_to_food === "before" || data.med_relation_to_food === "after"
        ? data.med_relation_to_food
        : null;
    return {
      goals,
      activityLevel: normalizeActivity(data.activity_level),
      mealPattern: normalizeMealPattern(data.meal_pattern as string[] | null),
      sex: data.sex === "male" || data.sex === "female" ? data.sex : null,
      ageYears: typeof data.age_years === "number" ? data.age_years : null,
      weightKg: typeof data.weight_kg === "number" ? data.weight_kg : null,
      heightCm: typeof data.height_cm === "number" ? data.height_cm : null,
      // The device copy until supabase/height-estimate-schema.sql has been run.
      heightEstimatedAt: "height_estimated_at" in data ? ((data.height_estimated_at as string | null) ?? null) : readEstimateDevice("height", user.id),
      weightEstimatedAt: "weight_estimated_at" in data ? ((data.weight_estimated_at as string | null) ?? null) : readEstimateDevice("weight", user.id),
      conditions,
      medDosesPerDay: typeof data.med_doses_per_day === "number" ? data.med_doses_per_day : null,
      medTimes,
      medRelationToFood,
      medTypes,
      swallows,
      nutAllergies,
    };
  } catch {
    return EMPTY;
  }
}

/**
 * A plain, stable string built from a person's own saved profile — the
 * `personalKey` `lib/nextMeal.ts`'s `planForDay()`/`planDaySnacks()` fold
 * into their day-position pick, so two different people (or the same
 * person after a real profile change) do not converge on the identical
 * plate purely because they happened to check on the same day. See
 * `planForDay`'s own doc for the full story (a direct report: two people
 * with different weight/goals got the same meal; the same person changing
 * their own weight also got the same meal). Two profiles that agree on
 * every field here — including two people who genuinely have not entered
 * anything — correctly produce the same key; that is not a bug, it means
 * there is no personal signal to differentiate on yet.
 */
export function personalRotationKey(p: PersonalizationProfile): string {
  return [
    p.sex ?? "",
    p.ageYears ?? "",
    p.weightKg ?? "",
    p.heightCm ?? "",
    p.activityLevel ?? "",
    [...p.goals].sort().join("+"),
    [...p.conditions].sort().join("+"),
  ].join("|");
}

export async function savePersonalizationProfile(p: PersonalizationProfile): Promise<boolean> {
  try {
    const supabase = createClient();
    const user = await currentUser();
    if (!user) return false;
    // The weight before this save, so a change can be kept in weight_history
    // (profiles.weight_kg is overwritten, and the old number would be lost).
    let previousWeight: number | null = null;
    let wasEstimate = !!readEstimateDevice("weight", user.id);
    try {
      const prev = await supabase.from("profiles").select("*").eq("id", user.id).single();
      const row = prev.data as { weight_kg?: unknown; weight_estimated_at?: unknown } | null;
      const w = row?.weight_kg;
      wasEstimate = wasEstimate || !!row?.weight_estimated_at;
      previousWeight = typeof w === "number" ? w : null;
    } catch {
      /* unknown: treated as a change below */
    }
    const full = {
      goals: p.goals,
      activity_level: p.activityLevel,
      meal_pattern: p.mealPattern,
      sex: p.sex,
      age_years: p.ageYears,
      weight_kg: p.weightKg,
      height_cm: p.heightCm,
      conditions: p.conditions,
      med_doses_per_day: p.medDosesPerDay,
      med_times: p.medTimes,
      med_relation_to_food: p.medRelationToFood,
    };
    let { error } = await supabase
      .from("profiles")
      .update({ ...full, med_types: p.medTypes })
      .eq("id", user.id);
    if (error) {
      // data-collection-schema.sql not run yet: save everything but med_types.
      ({ error } = await supabase.from("profiles").update(full).eq("id", user.id));
    }
    if (error) {
      // Tolerate a database that has not yet run health-profile-schema.sql —
      // same reasoning as lib/subscriptionWrite.ts: without this fallback, the
      // pre-existing goals/activity/meal-pattern save would fail outright on
      // the missing columns, the moment this file shipped ahead of the SQL.
      const { goals, activity_level, meal_pattern } = full;
      ({ error } = await supabase
        .from("profiles")
        .update({ goals, activity_level, meal_pattern })
        .eq("id", user.id));
    }
    if (error) return false;
    // Its own write, so a database without swallow-schema.sql still saves
    // everything else.
    try {
      await supabase.from("profiles").update({ swallows: p.swallows }).eq("id", user.id);
    } catch {
      /* column not there yet */
    }
    await writeNutAllergies(p.nutAllergies);
    await writeEstimate("height", user.id, p.heightCm != null ? p.heightEstimatedAt : null);
    const weightEstimatedAt = p.weightKg != null ? p.weightEstimatedAt : null;
    await writeEstimate("weight", user.id, weightEstimatedAt);
    // A guess never joins the record; the real weight does, even if it matches the guess.
    if (p.weightKg != null && !weightEstimatedAt && (p.weightKg !== previousWeight || wasEstimate)) {
      try {
        await supabase.from("weight_history").insert({ weight_kg: p.weightKg });
      } catch {
        /* history is best effort; the profile itself saved */
      }
    }
    notifyChanged();
    return true;
  } catch {
    return false;
  }
}
