"use client";

import { detailsMissing } from "@/lib/detailsDone";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { RefreshCw, ArrowRight, ArrowLeftRight, Sunrise, Sun, Moon, Check, Flame, Route, UserRound, Wheat, ListChecks, Utensils, Plus, ChevronDown, Undo2 } from "lucide-react";
import FoodIcon from "./FoodIcon";
import SnackRow from "./SnackRow";
import { currentMeal, localDayKey, type NamedMeal } from "@/lib/mealtime";
import { isOatPlate, oatFoodKind, oatNextChoice, oatPlateWith, mealIdeaCalories, mealIdeaCarbs, mealIdeaFoodsForBuilder, ideasFor, isExtraFood, swapInPlate, swapTurn, swappableFoods, type MealIdea } from "@/lib/nextMeal";
import { writeSwap, shownPlateWithSwap, swapFor } from "@/lib/mealSwapMemory";
import { choosePlanned, readPlanned, syncPlannedToPhone, PLANNED_CHANGED, type PlannedRecord } from "@/lib/plannedMeals";
import MealDetailsSheet from "./MealDetailsSheet";
import { withNutAllergies } from "@/lib/nutAllergy";
import { differentMealBefore, recoveryLine, followUpLine } from "@/lib/mealRecovery";
import { getFood } from "@/lib/search";
import { cleanFoodName } from "@/lib/foodName";
import { practiceRules } from "@/lib/practiceRules";
import { loggedFoodCounts, likedFoodCounts, todaysEaten, foodCountsThisWeek, INTAKE_CHANGED } from "@/lib/history";
import { trackUsage } from "@/lib/usage";
import type { Food } from "@/lib/types";
import { MEAL_OPENED } from "./Placard";
import { nextEatenMeal } from "@/lib/mealPattern";
import { readPersonalizationProfile, PERSONALIZATION_CHANGED, type PersonalizationProfile } from "@/lib/personalizationProfile";
import { biasVector, type PlateAxes } from "@/lib/personalization";
import { clinicalTarget } from "@/lib/tdee";
import { clearShownToday, markOatSkipped, writeOatShown, writeShown, writeSkipped, shownToday } from "@/lib/mealRotationMemory";
import { logImpression, rememberSuggested, type ImpressionPlate } from "@/lib/mealImpressions";
import { isMainFood, scaledGrams, scaledKcal, DAY_PLAN_CHANGED, MEAL_ORDER, mealsOfDay, mealWhen, planMealToday, type DayEnv, type PlannedMeal } from "@/lib/dayPlan";

const NO_PROFILE: PersonalizationProfile = {
  nutAllergies: null,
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
};

const MEAL_ICON = {
  breakfast: Sunrise,
  lunch: Sun,
  dinner: Moon,
} as const;

function impressionPlate(
  meal: NamedMeal,
  dayKey: string,
  idea: MealIdea,
  calorieTarget: number | null,
): ImpressionPlate {
  return {
    meal,
    dayKey,
    plateIndex: idea.index,
    foodIds: idea.foods.map((f) => f.id),
    calorieTarget,
  };
}

/** A food's name as the card shows it. */
function cleanName(f: Food): string {
  return cleanFoodName(f.name);
}

/** Join clean food names into one plain line: "A, B and C". */
function line(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const MEAL_LABEL = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
} as const;

function byMeal(list: PlannedRecord[]): Partial<Record<NamedMeal, PlannedRecord>> {
  const out: Partial<Record<NamedMeal, PlannedRecord>> = {};
  for (const r of list) out[r.meal] = r;
  return out;
}

/**
 * The first thing on the /app home: the app telling them what to eat, as an
 * authority. Since 2026-12-18 it shows the WHOLE DAY (founder: most homes plan
 * breakfast, lunch and dinner in the morning): one tab per meal, the meal of
 * right now open first. Each plate is kept all day once shown
 * (lib/dayPlan.ts), so a plan made at 8am is still the plan at 5pm. Nothing is
 * recorded as eaten until "I ate this meal".
 */
export default function TodaysMeal({
  onOpenDetails,
  personalize = false,
  openMeal,
}: {
  /** Opens the "My details" tab. */
  onOpenDetails?: () => void;
  /** canUseGoalPersonalization(access) — trial previews it, Basic never sees it. */
  personalize?: boolean;
  /** Open this meal's tab first (a meal-time reminder, /app?meal=lunch). */
  openMeal?: NamedMeal | null;
}) {
  // The meal of right now, and the one whose tab is open.
  const [clockMeal, setClockMeal] = useState<NamedMeal | null>(null);
  const [view, setView] = useState<NamedMeal | null>(null);
  // The Snack row: opening it closes the open meal, and the other way round.
  const [snackOpen, setSnackOpen] = useState(false);
  const [dayKey, setDayKey] = useState("");
  const [meals, setMeals] = useState<NamedMeal[]>(["breakfast", "lunch", "dinner"]);
  const [plans, setPlans] = useState<Partial<Record<NamedMeal, PlannedMeal>>>({});
  const offsetsRef = useRef<Partial<Record<NamedMeal, number>>>({});
  const countsRef = useRef<Map<string, number>>(new Map());
  const likedRef = useRef<Map<string, number>>(new Map());
  const profileRef = useRef<PersonalizationProfile>(NO_PROFILE);
  const nowRef = useRef<{ meal: NamedMeal | null; day: string }>({ meal: null, day: "" });
  // "Fill in My details" line, until they do (null while the profile loads,
  // so it never flashes for someone who already has).
  const [needsDetails, setNeedsDetails] = useState<boolean | null>(null);
  // Whether "View details" should pulse because a swap's new size is shown there.
  const [pulseDetails, setPulseDetails] = useState(false);
  // The meals they chose for today ("Choose this meal"), kept on the account
  // (lib/plannedMeals.ts) and listed in the Planned meals tab.
  const [chosen, setChosenState] = useState<Partial<Record<NamedMeal, PlannedRecord>>>({});
  // "View details": the meal opens on its own screen (MealDetailsSheet).
  const [details, setDetails] = useState<{ meal: NamedMeal; foods: Food[] } | null>(null);

  // Conditions are free on every tier (safety), goals and activity are gated.
  const bias = useCallback((): PlateAxes | null => {
    const conditions = profileRef.current.conditions;
    if (!personalize && conditions.length === 0) return null;
    return biasVector({
      goals: personalize ? profileRef.current.goals : [],
      activityLevel: personalize ? profileRef.current.activityLevel : null,
      conditions,
    });
  }, [personalize]);

  /** Everything a plate is planned from, read fresh. */
  const buildEnv = useCallback(
    async (clock: NamedMeal, dk: string): Promise<DayEnv> => {
      const p = profileRef.current;
      const known = personalize && p.sex && p.ageYears && p.weightKg && p.heightCm && p.activityLevel;
      const dailyTarget = known
        ? clinicalTarget(p.sex!, p.weightKg!, p.heightCm!, p.ageYears!, p.activityLevel!, p.goals).target
        : null;
      const [rows, week, dietitianRules] = await Promise.all([todaysEaten(), foodCountsThisWeek(), practiceRules()]);
      return {
        dayKey: dk,
        clockMeal: clock,
        counts: countsRef.current,
        liked: likedRef.current,
        bias: bias(),
        profile: p,
        dailyTarget,
        rows,
        week,
        // Her dietitian's food rules (Glufloat for dietitians), with nut allergies.
        rules: withNutAllergies(dietitianRules, p.nutAllergies),
      };
    },
    [personalize, bias],
  );

  /**
   * Plan every meal of the day, in order, remembering each plate before the
   * next is planned: a later meal must see the earlier ones' starches, weekly
   * counts and oat swallow card.
   */
  const planAll = useCallback(
    async (clock: NamedMeal, dk: string) => {
      // The plates chosen on any phone come first, so this phone plans them too.
      const planned = await syncPlannedToPhone(dk);
      setChosenState(byMeal(planned));
      const env = await buildEnv(clock, dk);
      const next: Partial<Record<NamedMeal, PlannedMeal>> = {};
      for (const m of mealsOfDay(profileRef.current.mealPattern)) {
        const pm = planMealToday(env, m);
        next[m] = pm;
        writeShown(m, dk, pm.base.index);
        if (isOatPlate(pm.base)) writeOatShown(dk, m);
      }
      offsetsRef.current = {};
      setPlans(next);
      window.dispatchEvent(new Event(DAY_PLAN_CHANGED));
    },
    [buildEnv],
  );

  const goToNow = useCallback((profile: PersonalizationProfile) => {
    const clock = nextEatenMeal(profile.mealPattern, currentMeal());
    const dk = localDayKey();
    nowRef.current = { meal: clock, day: dk };
    setClockMeal(clock);
    // Every meal starts closed; the person opens the one they want (founder).
    setView(null);
    setDayKey(dk);
    setMeals(mealsOfDay(profile.mealPattern));
    return { clock, dk };
  }, []);

  useEffect(() => {
    // What they eat, what they eat that is good for them, and their details.
    Promise.all([loggedFoodCounts(), likedFoodCounts(), readPersonalizationProfile()]).then(([c, l, profile]) => {
      countsRef.current = c;
      likedRef.current = l;
      profileRef.current = profile;
      setNeedsDetails(detailsMissing(profile, personalize));
      const { clock, dk } = goToNow(profile);
      if (openMeal && mealsOfDay(profile.mealPattern).includes(openMeal)) setView(openMeal);
      void planAll(clock, dk);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planAll, goToNow, personalize]);

  // A reminder opened one of today's meals: that counts as opening it.
  const openedByLink = !!openMeal && !needsDetails && view === openMeal && !!plans[openMeal];
  useEffect(() => {
    if (openedByLink) window.dispatchEvent(new Event(MEAL_OPENED));
  }, [openedByLink]);

  // A reminder tapped while the app is already open.
  useEffect(() => {
    if (openMeal && meals.includes(openMeal)) {
      setView(openMeal);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openMeal]);

  // Chosen on the Planned meals tab or on another phone.
  useEffect(() => {
    if (!dayKey) return;
    const reread = () => void readPlanned(dayKey).then((list) => setChosenState(byMeal(list)));
    window.addEventListener(PLANNED_CHANGED, reread);
    return () => window.removeEventListener(PLANNED_CHANGED, reread);
  }, [dayKey]);

  /**
   * Follow the clock: the open tab moves to the next meal when its time comes,
   * and a new day plans a new day. Checked every minute.
   */
  useEffect(() => {
    const id = setInterval(() => {
      const was = nowRef.current;
      if (was.meal === null) return;
      const clock = nextEatenMeal(profileRef.current.mealPattern, currentMeal());
      const dk = localDayKey();
      if (clock === was.meal && dk === was.day) return;
      goToNow(profileRef.current);
      setPulseDetails(false);
      void planAll(clock, dk);
    }, 60_000);
    return () => clearInterval(id);
  }, [planAll, goToNow]);

  // New details (weight, swallows, conditions...) plan the meals still to come
  // again, for the new numbers. Earlier meals keep their plates.
  useEffect(() => {
    function onChanged() {
      readPersonalizationProfile().then((profile) => {
        profileRef.current = profile;
        setNeedsDetails(detailsMissing(profile, personalize));
        const was = nowRef.current;
        if (was.meal === null) return;
        const clock = nextEatenMeal(profile.mealPattern, currentMeal());
        clearShownToday(
          MEAL_ORDER.filter((m) => mealWhen(m, clock) !== "past"),
          was.day,
        );
        nowRef.current = { meal: clock, day: was.day };
        setClockMeal(clock);
        setMeals(mealsOfDay(profile.mealPattern));
        void planAll(clock, was.day);
      });
    }
    window.addEventListener(PERSONALIZATION_CHANGED, onChanged);
    return () => window.removeEventListener(PERSONALIZATION_CHANGED, onChanged);
  }, [planAll, personalize]);

  const planned = view ? plans[view] : undefined;
  const idea = planned?.idea ?? null;

  /**
   * "shown" is recorded once a plate has stayed on screen for 3 seconds, so a
   * tab flicked past does not count as seen.
   */
  useEffect(() => {
    if (!view || !idea || idea.foods.length === 0 || !dayKey) return;
    // Not on screen while "My details" is still to fill in (see below).
    if (onOpenDetails && needsDetails !== false) return;
    const plate = impressionPlate(view, dayKey, idea, planned?.calTarget ?? null);
    const t = setTimeout(() => logImpression(plate, "shown"), 3000);
    return () => clearTimeout(t);
  }, [view, idea, planned, dayKey, needsDetails, onOpenDetails]);

  // Back on track (co-founder dietitian, 2026-10-23): when the meal before
  // this one today was not its blue-card plate, say so calmly at the top.
  // Only for the meal of right now and later ones. Re-read whenever a meal is saved.
  const [earlier, setEarlier] = useState<NamedMeal | null>(null);
  const [followUp, setFollowUp] = useState<string | null>(null);
  useEffect(() => {
    if (!view || !clockMeal || !dayKey || mealWhen(view, clockMeal) === "past") {
      setEarlier(null);
      setFollowUp(null);
      return;
    }
    let live = true;
    const check = () =>
      todaysEaten().then((rows) => {
        if (!live) return;
        const found = differentMealBefore(
          view,
          rows,
          (m) => {
            const i = shownToday(m, dayKey);
            const plate = i == null ? null : ideasFor(m)[i] ?? null;
            // A food swapped on the card ("I don't have this") is not a different meal.
            return plate && i != null ? shownPlateWithSwap(m, dayKey, i, plate) : plate;
          },
          isExtraFood,
        );
        setEarlier(found);
        setFollowUp(followUpLine(view, rows, getFood, isExtraFood));
      });
    check();
    window.addEventListener(INTAKE_CHANGED, check);
    return () => {
      live = false;
      window.removeEventListener(INTAKE_CHANGED, check);
    };
  }, [view, clockMeal, dayKey]);

  if (!view || !clockMeal) {
    // Still loading: the blue shell only, so nothing flashes.
    if (!onOpenDetails) return null;
  }

  // Founder, 2026-12-17: no meal until "My details" is filled in. The card's
  // place holds one clear step instead, so a new person's first meal is
  // already sized for them. While the profile is still loading (null), the
  // same blue shell shows with nothing in it.
  if (onOpenDetails && needsDetails !== false) {
    return (
      <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-b from-[#0d3568] via-[#134b85] to-[#1b5faa] shadow-[0_24px_60px_-22px_rgba(12,42,71,0.65)]">
        <div className="dots-light pointer-events-none absolute inset-x-0 top-0 h-48 opacity-30" aria-hidden />
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-white/10 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-leaf/20 blur-3xl" aria-hidden />
        <div className="relative flex min-h-[22rem] flex-col items-center justify-center px-6 py-10 text-center">
          {needsDetails && (
            <>
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-inset ring-white/25">
                <UserRound className="h-7 w-7" strokeWidth={2.2} aria-hidden />
              </span>
              <p className="mt-5 font-display text-2xl font-bold leading-tight text-white sm:text-[1.7rem]">
                Your meals will show here
              </p>
              <p className="mt-3 max-w-sm text-base leading-relaxed text-white/85">
                First, fill in &quot;My details&quot;. Then Glufloat picks meals that suit you.
              </p>
              <button
                type="button"
                onClick={onOpenDetails}
                className="cta-pulse mt-6 flex items-center justify-center gap-2 rounded-full bg-leaf px-6 py-3.5 text-base font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5"
              >
                Fill in My details <ArrowRight className="h-5 w-5" aria-hidden />
              </button>
            </>
          )}
        </div>
      </section>
    );
  }

  if (!clockMeal || meals.every((m) => !plans[m])) return null;

  /** The open meal: its plate and its buttons. */
  const renderOpen = (meal: NamedMeal): ReactNode => {
    const planned = plans[meal];
    if (!planned || planned.idea.foods.length === 0) return null;
    const idea = planned.idea;
    const when = mealWhen(meal, clockMeal);
    const mealCalories = mealIdeaCalories(idea);
    const mealCarbs = mealIdeaCarbs(idea);
    const base = planned.base;
    // "Change" is checked against the other meals as they stand now.
    const others = meals.filter((m) => m !== meal).flatMap((m) => chosen[m]?.foodIds ?? plans[m]?.idea.foods.map((f) => f.id) ?? []);
    const swapCtx = { ...planned.ctx, sameDay: new Set(others.filter(isMainFood)) };
    const setIdeaFor = (m: NamedMeal, next: MealIdea, newBase?: MealIdea) =>
      setPlans((all) => {
        const cur = all[m];
        if (!cur) return all;
        return { ...all, [m]: { ...cur, idea: next, base: newBase ?? cur.base } };
      });

    const openDetailsFor = (m: NamedMeal) => {
      const pm = plans[m];
      if (!pm) return;
      void trackUsage("check_this_meal");
      const plate = impressionPlate(m, dayKey, pm.idea, pm.calTarget);
      logImpression(plate, "details");
      rememberSuggested(plate, scaledGrams(pm.idea), scaledKcal(pm.idea));
      setPulseDetails(false);
      setDetails({ meal: m, foods: mealIdeaFoodsForBuilder(pm.idea) });
    };
    const openDetails = () => openDetailsFor(meal);

    // This plate is the one chosen for this meal; or another plate was chosen
    // for this meal (only one breakfast, one lunch and one dinner a day).
    const isChosen = chosen[meal]?.plateIndex === base.index;
    const otherChosen = !!chosen[meal] && !isChosen;
    /** Save this meal's plate (with its swap) as chosen for today. */
    const saveChosen = (plateIdea: MealIdea, swapIdea: MealIdea) => {
      const rec: PlannedRecord = {
        meal,
        plateIndex: plateIdea.index,
        foodIds: swapIdea.foods.map((f) => f.id),
        swap: swapFor(meal, dayKey),
      };
      setChosenState((c) => ({ ...c, [meal]: rec }));
      void choosePlanned(dayKey, rec);
    };
    const choose = () => {
      if (chosen[meal]) return;
      void trackUsage("meal_chosen");
      saveChosen(base, idea);
    };

    const another = () => {
      void trackUsage("meal_reroll");
      logImpression(impressionPlate(meal, dayKey, idea, planned.calTarget), "skipped");
      // They are walking away from this plate. Remember it, so it is not the one
      // we hand them tomorrow.
      writeSkipped(meal, idea.index);
      if (isOatPlate(base)) markOatSkipped(dayKey, meal);
      writeSwap(meal, null);
      setPulseDetails(false);
      // The chosen meal stays in Planned meals (founder): "Try another meal"
      // only browses. Removing it is done there.
      const n = (offsetsRef.current[meal] ?? 0) + 1;
      offsetsRef.current[meal] = n;
      void buildEnv(clockMeal, dayKey).then((env) => {
        const pm = planMealToday(env, meal, n);
        writeShown(meal, dayKey, pm.base.index);
        if (isOatPlate(pm.base)) writeOatShown(dayKey, meal);
        setPlans((all) => ({ ...all, [meal]: pm }));
        window.dispatchEvent(new Event(DAY_PLAN_CHANGED));
      });
    };

    const canSwap = idea.swapped ? new Set<string>() : swappableFoods(meal, idea, swapCtx);
    const swap = (food: Food) => {
      // An oat swallow plate: step to the next soup or protein, as often as they like.
      const kind = isOatPlate(idea) ? oatFoodKind(food.id) : null;
      const choice = kind ? oatNextChoice(idea, food.id, swapCtx) : null;
      if (kind && choice) {
        const change = { ...idea.changed, [kind]: choice };
        void trackUsage("meal_swap");
        writeSwap(meal, { day: dayKey, meal, plate: idea.index, from: "", to: "", turn: 0, oat: change });
        const changedIdea = oatPlateWith(base, change, swapCtx);
        setIdeaFor(meal, changedIdea);
        if (isChosen) saveChosen(base, changedIdea);
        setPulseDetails(true);
        return;
      }
      const turn = swapTurn(meal, idea, food.id, swapCtx);
      const next = turn === null ? null : swapInPlate(meal, idea, food.id, swapCtx, turn);
      if (!next) return;
      void trackUsage("meal_swap");
      // The plate kept for today stays the planned one; the swap is laid on it.
      writeSwap(meal, { day: dayKey, meal, plate: idea.index, from: food.id, to: next.swapped!.to.id, turn: turn! });
      setIdeaFor(meal, next);
      if (isChosen) saveChosen(base, next);
      setPulseDetails(true);
    };
    const changeBack = () => {
      writeSwap(meal, null);
      setIdeaFor(meal, base);
      if (isChosen) saveChosen(base, base);
      setPulseDetails(false);
    };
    /** "Undo" on a changed food: puts back the food it replaced. */
    const undo = (food: Food) => {
      const kind: "soup" | "protein" | null =
        idea.changed?.soup === food.id ? "soup" : idea.changed?.protein === food.id ? "protein" : null;
      if (!kind || !idea.changed) return changeBack();
      const rest = { ...idea.changed };
      delete rest[kind];
      if (!rest.soup && !rest.protein) return changeBack();
      writeSwap(meal, { day: dayKey, meal, plate: idea.index, from: "", to: "", turn: 0, oat: rest });
      const back = oatPlateWith(base, rest, swapCtx);
      setIdeaFor(meal, back);
      if (isChosen) saveChosen(base, back);
    };

    return (
      <div className="px-2 pb-3 sm:px-5 sm:pb-5">
            {/* What a later or earlier tab is for, in one line. */}
            {when !== "now" && (
              <p className="mt-3 text-sm leading-relaxed text-white/85">
                {when === "later"
                  ? `This is your ${meal} for later today. It stays the same all day, so you can plan and cook it now.`
                  : `This was your ${meal} for today.`}
              </p>
            )}

            {(earlier || followUp) && (
              <div className="mt-4 flex items-start gap-3 rounded-2xl bg-white/[0.08] p-3.5 ring-1 ring-inset ring-white/15">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white">
                  <Route className="h-4 w-4" strokeWidth={2.2} aria-hidden />
                </span>
                <div className="min-w-0 space-y-1.5 pt-1 text-sm leading-relaxed text-white/90">
                  {earlier && <p>{recoveryLine(earlier, meal)}</p>}
                  {followUp && <p>{followUp}</p>}
                </div>
              </div>
            )}

            {/* The plate: one row per food, with its numbers at the foot. */}
            <div className="mt-5 overflow-hidden rounded-3xl bg-white/[0.07] ring-1 ring-inset ring-white/15">
              {!idea.swapped && !idea.changed && canSwap.size > 0 && (
                <p className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5 text-xs font-semibold text-white/80">
                  <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.6} aria-hidden />
                  {isOatPlate(idea) ? "Want a different soup, fish or meat? Tap Change." : <>Don&apos;t have one of the foods? Tap Change to swap it.</>}
                </p>
              )}
              <ul className="divide-y divide-white/10">
                {idea.foods.map((f, i) => {
                  const isNew = idea.swapped?.to.id === f.id || idea.changed?.soup === f.id || idea.changed?.protein === f.id;
                  return (
                    <li key={f.id} className="flex items-center gap-3 px-3.5 py-3 sm:px-4">
                      <span className="relative">
                        <FoodIcon food={f} tone="dark" />
                        {isNew && (
                          <span aria-hidden className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-leaf text-white ring-2 ring-[#134b85]">
                            <ArrowLeftRight className="h-2.5 w-2.5" strokeWidth={3} />
                          </span>
                        )}
                      </span>
                      <p className="min-w-0 flex-1 font-display text-lg font-semibold leading-snug text-white sm:text-xl">
                        {idea.names[i] ?? cleanName(f)}
                      </p>
                      {/* A changed food shows "Undo" in place of "Change" (founder,
                          2026-12-18: less to read than a "Swapped… Change back" line). */}
                      {isNew ? (
                        <button
                          type="button"
                          onClick={() => undo(f)}
                          aria-label={`Undo, put back the food ${cleanName(f)} replaced`}
                          className="flex shrink-0 items-center gap-1.5 rounded-full bg-leaf py-2 pl-2.5 pr-3.5 text-xs font-bold text-white shadow-[0_6px_14px_-8px_rgba(0,0,0,0.6)] transition-all hover:bg-leaf-deep active:scale-95"
                        >
                          <Undo2 className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden />
                          Undo
                        </button>
                      ) : !idea.swapped && canSwap.has(f.id) && (
                        <button
                          type="button"
                          onClick={() => swap(f)}
                          aria-label={`Change ${cleanName(f)} if you don't have it`}
                          className="group flex shrink-0 items-center gap-1.5 rounded-full bg-white py-2 pl-2.5 pr-3.5 text-xs font-bold text-brand shadow-[0_6px_14px_-8px_rgba(0,0,0,0.6)] transition-all hover:bg-mint active:scale-95"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-180" strokeWidth={2.6} aria-hidden />
                          Change
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>

              {/* Carbs leads: it is the number that matters for insulin (carb
                  counting), calories second. Shown before they commit to the plate. */}
              {(mealCarbs > 0 || mealCalories > 0) && (
                <div className="grid grid-cols-2 border-t border-white/10 bg-black/10">
                  {mealCarbs > 0 && (
                    <p className="flex items-center gap-3 px-4 py-3.5">
                      <Wheat className="h-5 w-5 shrink-0 text-white/50" strokeWidth={2} aria-hidden />
                      <span>
                        <span className="block font-display text-2xl font-bold leading-none text-white">{mealCarbs}g</span>
                        <span className="mt-1 block text-xs font-semibold text-white/70"> carbs</span>
                      </span>
                    </p>
                  )}
                  {mealCalories > 0 && (
                    <p className="flex items-center gap-3 border-l border-white/10 px-4 py-3.5">
                      <Flame className="h-5 w-5 shrink-0 text-white/50" strokeWidth={2} aria-hidden />
                      <span>
                        <span className="block font-display text-2xl font-bold leading-none text-white">{mealCalories}</span>
                        <span className="mt-1 block text-xs font-semibold text-white/70"> kcal</span>
                      </span>
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* The size line, the 50g meat line and the medicine note used to
                sit here. They moved to "View details" only (founder, 2026-12-05:
                the card should be easy on the eye; every one of them is shown
                there, beside the amounts). */}

            {/* One big white button that plainly opens the rest; "Try another
                meal" is the quiet second choice under it. */}
            <div className="mt-5 space-y-2.5">
              <button
                onClick={openDetails}
                className={`${pulseDetails ? "cta-pulse " : ""}group flex w-full items-center justify-between gap-3 rounded-2xl bg-white py-2 pl-5 pr-2 text-left shadow-[0_14px_30px_-12px_rgba(0,0,0,0.55)] transition-all hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-12px_rgba(0,0,0,0.6)] active:translate-y-0`}
              >
                <span className="font-display text-lg font-bold text-brand-deep">View details</span>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-leaf text-white shadow-[0_8px_18px_-8px_rgba(62,155,79,0.9)]">
                  <ArrowRight className="details-nudge h-5 w-5" strokeWidth={2.6} />
                </span>
              </button>
              {/* "Choose this meal" adds it to Planned meals. It shares one row
                  with "Try another meal", so the card gains no extra row. One
                  breakfast, one lunch and one dinner a day: once one is chosen,
                  another plate for that meal cannot be. */}
              <div className={`grid gap-2.5 ${when === "past" ? "grid-cols-1" : "grid-cols-2"}`}>
                {when !== "past" && (
                  <button
                    type="button"
                    onClick={choose}
                    disabled={!!chosen[meal]}
                    className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-2xl px-1 py-3.5 text-[13px] font-bold transition-all active:scale-[0.99] sm:gap-1.5 sm:text-base ${
                      isChosen
                        ? "bg-leaf text-white ring-2 ring-inset ring-leaf"
                        : otherChosen
                          ? "bg-white/5 text-white/55 ring-2 ring-inset ring-white/20"
                          : "bg-white/10 text-white ring-2 ring-inset ring-white/50 hover:bg-white/20 hover:ring-white"
                    }`}
                  >
                    {isChosen ? (
                      <>
                        <Check className="h-5 w-5" strokeWidth={3} aria-hidden /> Chosen
                      </>
                    ) : otherChosen ? (
                      <>
                        <Check className="h-4 w-4 shrink-0" strokeWidth={3} aria-hidden /> Already chosen
                      </>
                    ) : (
                      <>
                        <Plus className="hidden h-5 w-5 shrink-0 sm:block" strokeWidth={2.6} aria-hidden /> Choose this meal
                      </>
                    )}
                  </button>
                )}
                <button
                  onClick={another}
                  className="group flex items-center justify-center gap-1 whitespace-nowrap rounded-2xl bg-white/10 px-1 py-3.5 text-[13px] font-bold text-white ring-2 ring-inset ring-white/50 transition-all hover:bg-white/20 hover:ring-white active:scale-[0.99] sm:gap-1.5 sm:text-base"
                >
                  <RefreshCw className="hidden h-5 w-5 shrink-0 sm:block transition-transform duration-500 group-hover:rotate-180" strokeWidth={2.4} aria-hidden /> Try another meal
                </button>
              </div>
              {/* An earlier meal cannot be chosen: say so, instead of a button
              that silently is not there (founder, 2026-12-19). */}
          {when === "past" && (
            <p className="text-center text-sm leading-relaxed text-white/80">
              This meal&apos;s time has passed. You can still view it or save it if you ate it.
            </p>
          )}
          {otherChosen && when !== "past" && (
                <p className="text-center text-sm leading-relaxed text-white/80">
                  You already chose a {meal} for today. To choose this one, remove that one in Planned meals.
                </p>
              )}
            </div>

      </div>
    );
  };

  return (
    <>
    {/* Brand blue, the same canvas as the landing hero, because this card IS the
       hero of /app. Redesigned 2026-10-25 with the same words: the plate is a
       list of foods (each swappable one has its own "Change" button; the words
       were "I don't have", which read as "leave it out", founder 2026-10-25), the numbers are large, and "View
       details" is one big white button that clearly opens the rest. */}
    <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-b from-[#0d3568] via-[#134b85] to-[#1b5faa] shadow-[0_24px_60px_-22px_rgba(12,42,71,0.65)]">
      <div className="dots-light pointer-events-none absolute inset-x-0 top-0 h-48 opacity-30" aria-hidden />
      <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-white/10 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-leaf/20 blur-3xl" aria-hidden />

      <div className="relative px-4 pb-5 pt-5 sm:px-7 sm:pb-7 sm:pt-6">
        {/* Header: the day's meals, and that they are good to eat */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-2xl font-bold leading-tight text-white sm:text-[1.7rem]">
              Today&apos;s meals
            </p>
            <span className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold text-white/85">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-verdict-green">
                <Check className="h-3 w-3 text-white" strokeWidth={3.5} />
              </span>
              Good to eat <span className="text-white/40">·</span> Picked for you
            </span>
          </div>
        </div>

        {/* The day's meals, one row each, all closed until tapped (founder,
            2026-12-18). The meal of right now blinks "Tap to open". A closed
            row shows its foods in one line, so the day can be read at a glance. */}
        <div className="mt-4 space-y-2.5">
          {meals.map((m) => {
            const pm = plans[m];
            if (!pm) return null;
            const Icon = MEAL_ICON[m];
            const isOpen = view === m;
            const w = mealWhen(m, clockMeal);
            const status = w === "now" ? "now" : w === "past" ? "earlier today" : "later today";
            return (
              <div
                key={m}
                className={`overflow-hidden rounded-3xl ring-1 ring-inset transition-colors ${
                  isOpen ? "bg-white/[0.09] ring-white/25" : "bg-white/[0.06] ring-white/15"
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-label={`${MEAL_LABEL[m]}, ${status}${chosen[m] ? ", chosen" : ""}`}
                  onClick={() => {
                    setView(isOpen ? null : m);
                    if (!isOpen) window.dispatchEvent(new Event(MEAL_OPENED));
                    setSnackOpen(false);
                    setPulseDetails(false);
                  }}
                  className="flex w-full items-center gap-3 px-3.5 py-3.5 text-left sm:px-5"
                >
                  <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-inset ring-white/25">
                    <Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden />
                    {/* Chosen: a green tick on the icon, so the row stays one line on a phone. */}
                    {chosen[m] && (
                      <span aria-hidden className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-leaf text-white ring-2 ring-[#134b85]">
                        <Check className="h-3 w-3" strokeWidth={3.5} />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-display text-xl font-bold text-white">{MEAL_LABEL[m]}</span>
                      <span
                        aria-hidden
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          w === "now" ? "bg-leaf text-white" : "bg-white/15 text-white/80"
                        }`}
                      >
                        {w === "now" ? "Now" : w === "past" ? "Earlier" : "Later"}
                      </span>
                    </span>
                    {!isOpen && (
                      <span className="mt-1 block truncate text-sm text-white/75">
                        {line(pm.idea.names)} · {mealIdeaCalories(pm.idea)} kcal
                      </span>
                    )}
                  </span>
                  {/* "Tap to open" on every closed meal, so people know lunch and
                      dinner open too (founder). Only the meal of right now blinks:
                      three blinking pills at once would compete. */}
                  {!isOpen ? (
                    <span
                      aria-hidden
                      className={`${w === "now" ? "tap-open bg-leaf text-white" : "bg-white/15 text-white ring-1 ring-inset ring-white/30"} flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold`}
                    >
                      Tap to open
                    </span>
                  ) : (
                    <ChevronDown
                      aria-hidden
                      className={`h-5 w-5 shrink-0 text-white/70 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`}
                    />
                  )}
                </button>
                {isOpen && renderOpen(m)}
              </div>
            );
          })}
          {/* The day's snacks, their own row (founder, 2026-12-25). */}
          <SnackRow
            show={personalize}
            open={snackOpen}
            onToggle={() => {
              setSnackOpen((o) => !o);
              setView(null);
            }}
          />
        </div>
      </div>
    </section>

    <MealDetailsSheet meal={details?.meal ?? clockMeal} foods={details?.foods ?? null} onClose={() => setDetails(null)} />
    </>
  );
}
