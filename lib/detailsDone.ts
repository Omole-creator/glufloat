/**
 * Whether "My details" is filled in enough to plan meals: the calorie
 * questions for a plan that has them (Plus, Premium, the free trial), else the
 * health question, whose nut answer cannot be skipped (Basic sees only that
 * one first). Medicine moved to "More about you" on 2026-12-29; an answer from
 * before then still counts.
 * Founder, 2026-10-24. Shared by the meal card, the sugar-target question and
 * the morning email, so they can never disagree. Pure.
 */
export interface DetailFields {
  sex: string | null;
  ageYears: number | null;
  weightKg: number | null;
  heightCm: number | null;
  activityLevel: string | null;
  medDosesPerDay: number | null;
  nutAllergies: string[] | null;
}

export function detailsMissing(p: DetailFields, personalize: boolean): boolean {
  if (personalize) return !p.sex || !p.ageYears || !p.weightKg || !p.heightCm || !p.activityLevel;
  return p.medDosesPerDay === null && p.nutAllergies === null;
}
