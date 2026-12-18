"use client";

import { loggedFoodCounts, likedFoodCounts, todaysEaten, foodCountsThisWeek } from "./history";
import { readPersonalizationProfile } from "./personalizationProfile";
import { practiceRules } from "./practiceRules";
import { withNutAllergies } from "./nutAllergy";
import { biasVector } from "./personalization";
import { clinicalTarget } from "./tdee";
import { currentMeal, localDayKey, type NamedMeal } from "./mealtime";
import { nextEatenMeal } from "./mealPattern";
import type { DayEnv } from "./dayPlan";

/**
 * Everything a day's plates are planned from, read fresh (the reads are
 * shared, so asking twice costs nothing). Used by the blue card and the
 * Planned meals tab, so both plan from the same inputs.
 *
 * `personalize` is canUseGoalPersonalization(access): without it there is no
 * calorie target and goals/activity do not steer the plate; health conditions
 * always do (safety, every tier).
 */
export async function loadDayEnv(personalize: boolean): Promise<DayEnv> {
  const [counts, liked, p, rows, week, dietitianRules] = await Promise.all([
    loggedFoodCounts(),
    likedFoodCounts(),
    readPersonalizationProfile(),
    todaysEaten(),
    foodCountsThisWeek(),
    practiceRules(),
  ]);
  const known = personalize && p.sex && p.ageYears && p.weightKg && p.heightCm && p.activityLevel;
  const dailyTarget = known
    ? clinicalTarget(p.sex!, p.weightKg!, p.heightCm!, p.ageYears!, p.activityLevel!, p.goals).target
    : null;
  const bias =
    !personalize && p.conditions.length === 0
      ? null
      : biasVector({
          goals: personalize ? p.goals : [],
          activityLevel: personalize ? p.activityLevel : null,
          conditions: p.conditions,
        });
  const clockMeal: NamedMeal = nextEatenMeal(p.mealPattern, currentMeal());
  return {
    dayKey: localDayKey(),
    clockMeal,
    counts,
    liked,
    bias,
    profile: p,
    dailyTarget,
    rows,
    week,
    rules: withNutAllergies(dietitianRules, p.nutAllergies),
  };
}
