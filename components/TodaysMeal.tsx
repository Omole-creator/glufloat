"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { RefreshCw, ArrowRight, ArrowLeftRight, Sunrise, Sun, Moon, Check, Flame, Route, UserRound, Wheat, ListChecks, Utensils, Plus } from "lucide-react";
import FoodIcon from "./FoodIcon";
import { currentMeal, localDayKey, type NamedMeal } from "@/lib/mealtime";
import { isOatPlate, oatFoodKind, oatNextChoice, oatPlateWith, mealIdeaCalories, mealIdeaCarbs, mealIdeaFoodsForBuilder, ideasFor, isExtraFood, swapInPlate, swappableFoods, type MealIdea } from "@/lib/nextMeal";
import { writeSwap, shownPlateWithSwap } from "@/lib/mealSwapMemory";
import { withNutAllergies } from "@/lib/nutAllergy";
import { differentMealBefore, recoveryLine, followUpLine } from "@/lib/mealRecovery";
import { getFood } from "@/lib/search";
import { cleanFoodName } from "@/lib/foodName";
import { practiceRules } from "@/lib/practiceRules";
import { loggedFoodCounts, likedFoodCounts, todaysEaten, foodCountsThisWeek, INTAKE_CHANGED } from "@/lib/history";
import { trackUsage } from "@/lib/usage";
import type { Food } from "@/lib/types";
import { nextEatenMeal } from "@/lib/mealPattern";
import { readPersonalizationProfile, PERSONALIZATION_CHANGED, type PersonalizationProfile } from "@/lib/personalizationProfile";
import { biasVector, type PlateAxes } from "@/lib/personalization";
import { clinicalTarget } from "@/lib/tdee";
import { chosenToday, setChosen, clearShownToday, markOatSkipped, writeOatShown, writeShown, writeSkipped, shownToday } from "@/lib/mealRotationMemory";
import { logImpression, rememberSuggested, type ImpressionPlate } from "@/lib/mealImpressions";
import { DAY_PLAN_CHANGED, MEAL_ORDER, mealsOfDay, mealWhen, planMealToday, type DayEnv, type PlannedMeal } from "@/lib/dayPlan";

const NO_PROFILE: PersonalizationProfile = {
  nutAllergies: null,
  goals: [],
  activityLevel: null,
  mealPattern: ["breakfast", "lunch", "dinner"],
  sex: null,
  ageYears: null,
  weightKg: null,
  heightCm: null,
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

/** The servings the blue card made bigger today, food id → grams. */
function scaledGrams(idea: MealIdea): Record<string, number> {
  const out: Record<string, number> = {};
  if (idea.scaledProtein) out[idea.scaledProtein.food.id] = Math.round(idea.scaledProtein.grams);
  if (idea.scaledSide) out[idea.scaledSide.food.id] = Math.round(idea.scaledSide.grams);
  if (idea.swapped?.serving) out[idea.swapped.serving.food.id] = Math.round(idea.swapped.serving.grams);
  return out;
}

/** The same servings' calories, food id -> kcal. */
function scaledKcal(idea: MealIdea): Record<string, number> {
  const out: Record<string, number> = {};
  if (idea.scaledProtein) out[idea.scaledProtein.food.id] = Math.round(idea.scaledProtein.calories);
  if (idea.scaledSide) out[idea.scaledSide.food.id] = Math.round(idea.scaledSide.calories);
  if (idea.swapped?.serving) out[idea.swapped.serving.food.id] = Math.round(idea.swapped.serving.calories);
  return out;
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

/**
 * True until this person has answered what "My details" asks them: the full
 * calorie questions for a tier that has them, else the medicine question
 * (Basic sees only health conditions and medicine). Founder, 2026-10-24.
 */
function detailsMissing(p: PersonalizationProfile, personalize: boolean): boolean {
  if (personalize) return !p.sex || !p.ageYears || !p.weightKg || !p.heightCm || !p.activityLevel;
  return p.medDosesPerDay === null;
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
  onBuild,
  onOpenDetails,
  personalize = false,
  extras,
  openMeal,
}: {
  onBuild: (foods: Food[]) => void;
  /** Opens the "My details" tab. */
  onOpenDetails?: () => void;
  /** canUseGoalPersonalization(access) — trial previews it, Basic never sees it. */
  personalize?: boolean;
  /** The extras, shown inside the card under its buttons (TodaysExtras
   *  embedded), for the meal of right now only. Handed this plate's kcal so
   *  the panel can add them up. */
  extras?: (mealCalories: number) => ReactNode;
  /** Open this meal's tab first (a meal-time reminder, /app?meal=lunch). */
  openMeal?: NamedMeal | null;
}) {
  // The meal of right now, and the one whose tab is open.
  const [clockMeal, setClockMeal] = useState<NamedMeal | null>(null);
  const [view, setView] = useState<NamedMeal | null>(null);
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
  // The meals they chose for today ("Choose this meal"), and the meals
  // already saved today (a real meal, not only extras).
  const [chosen, setChosenState] = useState<NamedMeal[]>([]);
  const [saved, setSaved] = useState<Set<NamedMeal>>(new Set());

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
    setView(clock);
    setDayKey(dk);
    setMeals(mealsOfDay(profile.mealPattern));
    setChosenState(chosenToday(dk) as NamedMeal[]);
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

  // A reminder tapped while the app is already open.
  useEffect(() => {
    if (openMeal && meals.includes(openMeal)) {
      setView(openMeal);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openMeal]);

  // Which meals are saved today (extras alone do not count).
  useEffect(() => {
    if (!clockMeal || !dayKey) return;
    let live = true;
    const check = () =>
      todaysEaten().then((rows) => {
        if (!live) return;
        setSaved(new Set(rows.filter((r) => r.foodIds.some((id) => !isExtraFood(id))).map((r) => r.meal)));
      });
    check();
    window.addEventListener(INTAKE_CHANGED, check);
    return () => {
      live = false;
      window.removeEventListener(INTAKE_CHANGED, check);
    };
  }, [clockMeal, dayKey]);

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

  if (!view || !clockMeal || !planned || !idea || idea.foods.length === 0) return null;

  const meal = view;
  const when = mealWhen(meal, clockMeal);
  const mealCalories = mealIdeaCalories(idea);
  const mealCarbs = mealIdeaCarbs(idea);
  const base = planned.base;
  const swapCtx = planned.ctx;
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
    onBuild(mealIdeaFoodsForBuilder(pm.idea));
  };
  const openDetails = () => openDetailsFor(meal);

  const isChosen = chosen.includes(meal);
  const toggleChosen = () => {
    if (!isChosen) void trackUsage("meal_chosen");
    setChosenState(setChosen(dayKey, meal, !isChosen) as NamedMeal[]);
  };
  const openMealTab = (m: NamedMeal) => {
    setView(m);
    setPulseDetails(false);
    document.getElementById("todays-meal")?.scrollIntoView({ behavior: "smooth", block: "start" });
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
    // A new plate is a new choice: it leaves My Planned Meals Today.
    if (isChosen) setChosenState(setChosen(dayKey, meal, false) as NamedMeal[]);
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
      setIdeaFor(meal, oatPlateWith(base, change, swapCtx));
      setPulseDetails(true);
      return;
    }
    const next = swapInPlate(meal, idea, food.id, swapCtx);
    if (!next) return;
    void trackUsage("meal_swap");
    // The plate kept for today stays the planned one; the swap is laid on it.
    writeSwap(meal, { day: dayKey, meal, plate: idea.index, from: food.id, to: next.swapped!.to.id, turn: 0 });
    setIdeaFor(meal, next);
    setPulseDetails(true);
  };
  const changeBack = () => {
    writeSwap(meal, null);
    setIdeaFor(meal, base);
    setPulseDetails(false);
  };

  const chosenList = meals.filter((m) => chosen.includes(m) && plans[m]);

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

        {/* One tab per meal. The meal of right now opens first and says "Now". */}
        <div role="tablist" aria-label="Today's meals" className="mt-4 grid gap-1.5 rounded-2xl bg-black/15 p-1.5 ring-1 ring-inset ring-white/10" style={{ gridTemplateColumns: `repeat(${meals.length}, minmax(0, 1fr))` }}>
          {meals.map((m) => {
            const Icon = MEAL_ICON[m];
            const active = m === meal;
            const w = mealWhen(m, clockMeal);
            const tag = w === "now" ? "Now" : w === "past" ? "Earlier" : "Later";
            return (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`${MEAL_LABEL[m]}, ${w === "now" ? "now" : w === "past" ? "earlier today" : "later today"}`}
                onClick={() => {
                  if (active) return;
                  setView(m);
                  setPulseDetails(false);
                }}
                className={`flex flex-col items-center gap-0.5 rounded-xl px-1 py-2 transition-all ${
                  active ? "bg-white text-brand-deep shadow-[0_8px_18px_-10px_rgba(0,0,0,0.6)]" : "text-white/85 hover:bg-white/10"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden />
                <span className="text-sm font-bold leading-tight">{MEAL_LABEL[m]}</span>
                <span
                  aria-hidden
                  className={`rounded-full px-1.5 text-[10px] font-bold uppercase tracking-wide ${
                    w === "now" ? "bg-leaf text-white" : active ? "text-ink-soft" : "text-white/55"
                  }`}
                >
                  {tag}
                </span>
              </button>
            );
          })}
        </div>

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
          {!idea.swapped && canSwap.size > 0 && (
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
                  {!idea.swapped && canSwap.has(f.id) && (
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

          {idea.changed && (
            <div className="flex items-start gap-2.5 border-t border-white/10 bg-leaf/20 px-4 py-3 text-sm text-white">
              <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0 text-white/80" strokeWidth={2.4} aria-hidden />
              <p className="min-w-0 leading-relaxed">
                Tap View details to see how much to eat.{" "}
                <button type="button" onClick={changeBack} className="font-bold text-white underline decoration-white/50 underline-offset-2">
                  Change back
                </button>
              </p>
            </div>
          )}

          {idea.swapped && (
            <div className="flex items-start gap-2.5 border-t border-white/10 bg-leaf/20 px-4 py-3 text-sm text-white">
              <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0 text-white/80" strokeWidth={2.4} aria-hidden />
              <p className="min-w-0 leading-relaxed">
                Swapped {line([cleanName(idea.swapped.from)])} for {line([cleanName(idea.swapped.to)])}. Tap View details to see how much to eat.{" "}
                <button type="button" onClick={changeBack} className="font-bold text-white underline decoration-white/50 underline-offset-4 hover:decoration-white">
                  Change back
                </button>
              </p>
            </div>
          )}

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
          {/* "Choose this meal" puts it in My Planned Meals Today (under the
              card). It shares one row with "Try another meal", so the card
              gains no extra row. An earlier meal can no longer be chosen. */}
          <div className={`grid gap-2.5 ${when === "past" ? "grid-cols-1" : "grid-cols-2"}`}>
            {when !== "past" && (
              <button
                type="button"
                onClick={toggleChosen}
                aria-pressed={isChosen}
                className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-2xl px-1 py-3.5 text-sm font-bold sm:gap-1.5 transition-all active:scale-[0.99] sm:text-base ${
                  isChosen
                    ? "bg-leaf text-white ring-2 ring-inset ring-leaf"
                    : "bg-white/10 text-white ring-2 ring-inset ring-white/50 hover:bg-white/20 hover:ring-white"
                }`}
              >
                {isChosen ? (
                  <>
                    <Check className="h-5 w-5" strokeWidth={3} aria-hidden /> Chosen
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" strokeWidth={2.6} aria-hidden /> Choose this meal
                  </>
                )}
              </button>
            )}
            <button
              onClick={another}
              className="group flex items-center justify-center gap-1 whitespace-nowrap rounded-2xl bg-white/10 px-1 py-3.5 text-sm font-bold text-white ring-2 ring-inset ring-white/50 transition-all hover:bg-white/20 hover:ring-white active:scale-[0.99] sm:gap-1.5 sm:text-base"
            >
              <RefreshCw className="h-4 w-4 shrink-0 sm:h-5 sm:w-5 transition-transform duration-500 group-hover:rotate-180" strokeWidth={2.4} aria-hidden /> Try another meal
            </button>
          </div>
        </div>

        {/* The extra food for today, folded behind one button (founder,
            2026-12-05: the green card under the blue one made Today hard to
            follow). TodaysExtras renders nothing when there is nothing extra. */}
        {when === "now" && extras?.(mealCalories)}
      </div>
    </section>

    {/* My Planned Meals Today: only the meals they chose, under the card.
        The meal of right now, chosen and not saved yet, carries the one
        "Eating now?" line (founder, 2026-12-18). */}
    {chosenList.length > 0 && (
      <section aria-label="My Planned Meals Today" className="mt-4 rounded-[28px] bg-white p-4 shadow-[0_18px_40px_-24px_rgba(12,42,71,0.45)] ring-1 ring-line sm:p-5">
        <p className="flex items-center gap-2 font-display text-lg font-bold text-ink">
          <ListChecks className="h-5 w-5 text-brand" strokeWidth={2.4} aria-hidden /> My Planned Meals Today
        </p>
        <ul className="mt-3 divide-y divide-line">
          {chosenList.map((m) => {
            const pm = plans[m]!;
            const Icon = MEAL_ICON[m];
            const w = mealWhen(m, clockMeal);
            const done = saved.has(m);
            return (
              <li key={m} className="py-3 first:pt-0 last:pb-0">
                <button type="button" onClick={() => openMealTab(m)} className="flex w-full items-start gap-3 text-left">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
                    <Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-display text-base font-bold text-ink">{MEAL_LABEL[m]}</span>
                      {done ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-leaf/10 px-2 text-[11px] font-bold text-leaf-deep">
                          <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> Saved
                        </span>
                      ) : w === "now" ? (
                        <span className="rounded-full bg-leaf px-1.5 text-[10px] font-bold uppercase tracking-wide text-white">Now</span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-sm leading-snug text-ink-soft">{line(pm.idea.names)}</span>
                    <span className="mt-0.5 block text-xs font-semibold text-ink-soft/80">
                      {mealIdeaCarbs(pm.idea)}g carbs · {mealIdeaCalories(pm.idea)} kcal
                    </span>
                  </span>
                  <ArrowRight className="mt-2.5 h-4 w-4 shrink-0 text-ink-soft" aria-hidden />
                </button>
                {w === "now" && !done && (
                  <button
                    type="button"
                    onClick={() => openDetailsFor(m)}
                    className="cta-pulse mt-3 flex w-full items-center gap-2.5 rounded-2xl bg-leaf px-4 py-3 text-left text-sm font-bold text-white"
                  >
                    <Utensils className="h-4 w-4 shrink-0" strokeWidth={2.4} aria-hidden />
                    <span className="min-w-0 flex-1">Eating now? Save it and test your sugar.</span>
                    <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.6} aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    )}
    </>
  );
}
