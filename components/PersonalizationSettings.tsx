"use client";

import SugarTargetsForm from "./SugarTargetsForm";
import { markTargetsAsked, useSugarTargets } from "@/lib/sugarTargetsStore";
import { trackUsage } from "@/lib/usage";
import { NUT_ALL, NUT_NONE, NUT_OPTIONS, nutAllergyLabel } from "@/lib/nutAllergy";
import { useEffect, useRef, useState } from "react";
import { Activity, ArrowLeft, Check, ChevronDown, ChevronRight, Clock, HeartPulse, Pill, ShieldAlert, Ruler, Target, UserRound, Utensils, type LucideIcon } from "lucide-react";
import {
  GOALS,
  ACTIVITY_LEVELS,
  GOAL_LABEL,
  ACTIVITY_LABEL,
  type Goal,
  type ActivityLevel,
} from "@/lib/personalization";
import { bmr, bmi, bmiCategory, BMI_CATEGORY_LABEL, CONDITIONS, CONDITION_LABEL, ACTIVITY_DESCRIPTION, type Sex, type Condition, clinicalTarget } from "@/lib/tdee";
import {
  readPersonalizationProfile,
  savePersonalizationProfile,
  MED_TYPE_OPTIONS,
  SWALLOW_OPTIONS,
  type MedTime,
  type MedType,
} from "@/lib/personalizationProfile";
import type { NamedMeal } from "@/lib/mealtime";
import { GUESS_CM, GUESS_FEET, HEIGHT_GUESSES, HEIGHT_HINT, askHeightAgain, guessOf, parseHeight } from "@/lib/height";
import { MAX_KG, MIN_KG, WEIGHT_GUESSES, askWeightAgain, guessKg, weightGuessOf, type WeightGuess } from "@/lib/weight";
import WeightFigure from "./WeightFigure";
import { showToast } from "@/components/Toast";

// No longer asked as a question (founder's call, 2026-08-29: one less thing
// to answer) — everyone is planned for all 3 meals. normalizeMealPattern in
// lib/mealPattern.ts already treats an empty/full list as "eats all 3", so
// this is simply always saved as the full set now.
const MEALS: NamedMeal[] = ["breakfast", "lunch", "dinner"];

const SEX_LABEL: Record<Sex, string> = { male: "Male", female: "Female" };
const SEXES: Sex[] = ["male", "female"];

const MED_DOSE_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: "I don't take medication" },
  { value: 1, label: "Once" },
  { value: 2, label: "Twice" },
  { value: 3, label: "Three times" },
];

const MED_TIME_LABEL: Record<MedTime, string> = {
  morning: "Morning (8am–11am)",
  afternoon: "Afternoon (12pm–4pm)",
  evening: "Evening (5pm–9pm)",
};
const MED_TIMES: MedTime[] = ["morning", "afternoon", "evening"];

/**
 * A full-width, left-aligned option row, one choice per line (founder
 * instruction, 2026-08-29: never two side by side). Text stays the size it always
 * was (founder: do not increase the font size); the row itself is a tall,
 * easy target with a tick box or dot that shows the choice at a glance.
 */
function OptionRow({
  active,
  onClick,
  children,
  sub,
  multi = false,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  /** A second, quieter line (the activity levels' descriptions). */
  sub?: string;
  /** Square tick box for "select all that apply", round dot for one answer. */
  multi?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-full items-center gap-3.5 rounded-2xl px-4 py-3.5 text-left transition-all duration-200 ${
        active
          ? "bg-leaf text-white shadow-[0_10px_24px_-12px_rgba(46,204,113,0.9)]"
          : "bg-white/95 text-ink hover:bg-white"
      }`}
    >
      <span
        aria-hidden
        className={`flex h-6 w-6 shrink-0 items-center justify-center border-2 transition-colors ${
          multi ? "rounded-md" : "rounded-full"
        } ${active ? "border-white bg-white text-leaf-deep" : "border-ink/25 bg-white"}`}
      >
        {active && <Check className="h-3.5 w-3.5" strokeWidth={3.5} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-snug">{children}</span>
        {sub && (
          <span className={`mt-0.5 block text-xs leading-snug ${active ? "text-white/90" : "text-ink-soft"}`}>
            {sub}
          </span>
        )}
      </span>
    </button>
  );
}

function NumberField({
  id,
  label,
  unit,
  value,
  onChange,
  placeholder,
  min,
  max,
}: {
  id: string;
  label: string;
  unit: string;
  value: number | null;
  onChange: (n: number | null) => void;
  placeholder: string;
  /** Matches the DB check constraint (health-profile-schema.sql) — clamped
   *  here too, so the calorie readout can never show a nonsense number from
   *  an out-of-range weight/height/age while typing. */
  min: number;
  max: number;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-white/80">
        {label}
      </label>
      <div className="mt-1.5 flex items-center rounded-2xl bg-white pr-4 ring-2 ring-transparent transition focus-within:ring-leaf">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          value={value ?? ""}
          onChange={(e) => {
            // Clamping every keystroke would trap a multi-digit number typed
            // from the low end (typing "70" clamps to the min the moment "7"
            // is on screen), so accept anything here and clamp on blur.
            const raw = e.target.value;
            onChange(raw === "" ? null : Number(raw));
          }}
          onBlur={() => {
            if (value != null && !Number.isNaN(value)) {
              onChange(Math.min(max, Math.max(min, value)));
            }
          }}
          placeholder={placeholder}
          className="w-full rounded-2xl bg-transparent px-4 py-3 text-sm text-ink outline-none placeholder:font-normal placeholder:text-ink-soft/50"
        />
        <span className="shrink-0 text-xs font-semibold text-ink-soft">{unit}</span>
      </div>
    </div>
  );
}

/**
 * One box for cm or feet, and a way on for somebody who knows neither
 * (founder, 2026-12-27: many could not finish because nobody was there to
 * measure them).
 */
function HeightField({
  text,
  onText,
  cm,
  estimated,
  sex,
  onGuess,
  onAskSex,
  problem,
}: {
  text: string;
  onText: (t: string) => void;
  cm: number | null;
  estimated: boolean;
  sex: Sex | null;
  onGuess: (cm: number) => void;
  onAskSex: () => void;
  problem: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(false);
  const wrong = text.trim() !== "" && cm == null && (left || problem);
  return (
    <div>
      <label htmlFor="gf-height" className="block text-xs font-semibold text-white/80">
        Height
      </label>
      <input
        id="gf-height"
        type="text"
        autoComplete="off"
        value={text}
        onChange={(e) => {
          setLeft(false);
          onText(e.target.value);
        }}
        onBlur={() => setLeft(true)}
        placeholder={HEIGHT_HINT}
        aria-describedby="gf-height-note"
        className="mt-1.5 w-full rounded-2xl bg-white px-4 py-3 text-sm text-ink outline-none ring-2 ring-transparent transition placeholder:font-normal placeholder:text-ink-soft/50 focus:ring-leaf"
      />
      <p id="gf-height-note" aria-live="polite" className={wrong ? "mt-2 rounded-xl bg-white/90 px-3 py-2 text-sm font-semibold text-verdict-red" : "mt-1.5 text-sm font-semibold text-white empty:hidden"}>
        {wrong ? `Type your height like ${HEIGHT_HINT}.` : cm == null ? "" : estimated ? `Estimated height: about ${cm} cm.` : `That is ${cm} cm.`}
      </p>

      <button
        type="button"
        aria-expanded={open}
        aria-controls="gf-height-guess"
        onClick={() => setOpen((o) => !o)}
        className="mt-2.5 flex w-full items-center justify-between gap-3 rounded-2xl bg-white/15 px-4 py-3 text-left text-sm font-semibold text-white ring-1 ring-inset ring-white/30 transition-colors hover:bg-white/25"
      >
        I don&apos;t know my height
        <ChevronDown className={`h-5 w-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div id="gf-height-guess" className="mt-2 space-y-2 rounded-2xl bg-white/10 p-3 ring-1 ring-inset ring-white/20">
          {sex ? (
            <>
              <p className="px-1 text-sm font-semibold text-white">Select an estimated height</p>
              {HEIGHT_GUESSES.map((g) => (
                <OptionRow
                  key={g.value}
                  active={estimated && guessOf(sex, cm) === g.value}
                  onClick={() => {
                    onGuess(GUESS_CM[sex][g.value]);
                    setOpen(false);
                  }}
                >
                  {g.label} (about {GUESS_FEET[sex][g.value]})
                </OptionRow>
              ))}
              <p className="px-1 text-xs text-white/80">You can change it any time.</p>
            </>
          ) : (
            <button type="button" onClick={onAskSex} className="w-full px-1 py-1 text-left text-sm font-semibold text-white underline underline-offset-4">
              Please choose male or female first.
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The weight box, and "I don't know my weight" with four pictures (founder,
 * 2026-12-28), the same shape as the height above it. The kg beside each
 * picture is worked out from their height (lib/weight.ts), so height comes first.
 */
function WeightField({
  kg,
  onType,
  estimated,
  sex,
  heightCm,
  onGuess,
  onAskSex,
}: {
  kg: number | null;
  onType: (n: number | null) => void;
  estimated: boolean;
  sex: Sex | null;
  heightCm: number | null;
  onGuess: (g: WeightGuess) => void;
  onAskSex: () => void;
}) {
  const [open, setOpen] = useState(false);
  const link = "w-full px-1 py-1 text-left text-sm font-semibold text-white underline underline-offset-4";
  return (
    <div>
      <NumberField id="gf-weight" label="Weight" unit="kg" value={kg} onChange={onType} placeholder="70" min={MIN_KG} max={MAX_KG} />
      <p aria-live="polite" className="mt-1.5 text-sm font-semibold text-white empty:hidden">
        {estimated && kg != null ? `Estimated weight: about ${kg} kg.` : ""}
      </p>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="gf-weight-guess"
        onClick={() => setOpen((o) => !o)}
        className="mt-2.5 flex w-full items-center justify-between gap-3 rounded-2xl bg-white/15 px-4 py-3 text-left text-sm font-semibold text-white ring-1 ring-inset ring-white/30 transition-colors hover:bg-white/25"
      >
        I don&apos;t know my weight
        <ChevronDown className={`h-5 w-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div id="gf-weight-guess" className="mt-2 space-y-2 rounded-2xl bg-white/10 p-3 ring-1 ring-inset ring-white/20">
          {!sex ? (
            <button type="button" onClick={onAskSex} className={link}>
              Please choose male or female first.
            </button>
          ) : heightCm == null ? (
            <button type="button" onClick={() => document.getElementById("gf-height")?.focus()} className={link}>
              Please fill in your height first.
            </button>
          ) : (
            <>
              <p className="px-1 text-sm font-semibold text-white">Which one looks most like you?</p>
              {WEIGHT_GUESSES.map((g) => {
                const on = estimated && weightGuessOf(heightCm, kg) === g.value;
                return (
                  <button
                    key={g.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      onGuess(g.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center gap-3.5 rounded-2xl px-4 py-2 text-left transition-colors ${on ? "bg-leaf text-white" : "bg-white/95 text-ink hover:bg-white"}`}
                  >
                    <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-white bg-white text-leaf-deep" : "border-ink/25 bg-white"}`}>
                      {on && <Check className="h-3.5 w-3.5" strokeWidth={3.5} />}
                    </span>
                    <span className="flex h-[92px] w-[72px] shrink-0 items-center justify-center rounded-xl bg-[#eaf2fb]">
                      <WeightFigure size={g.value} sex={sex} />
                    </span>
                    <span className="text-sm font-semibold leading-snug">
                      {g.label} <span className="block font-medium">(about {guessKg(heightCm, g.value)} kg)</span>
                    </span>
                  </button>
                );
              })}
              <p className="px-1 text-xs text-white/80">You can change it any time.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** "Not yet" to "Do you know your height (or weight) now?", on this phone. */
type Measure = "height" | "weight";
function readAsks(what: Measure): { count: number; last: number } {
  try {
    const v = JSON.parse(localStorage.getItem(`gf_${what}_asks`) ?? "{}") as { count?: number; last?: number };
    return { count: Number(v.count) || 0, last: Number(v.last) || 0 };
  } catch {
    return { count: 0, last: 0 };
  }
}

/** A picture chip for each answer on the summary. Decoration only. */
const STEP_ICON: Record<StepId, LucideIcon> = {
  about: UserRound,
  body: Ruler,
  activity: Activity,
  goals: Target,
  health: HeartPulse,
  medDoses: Pill,
  medTimes: Clock,
  medRelation: Utensils,
  medTypes: Pill,
  swallows: Utensils,
};

type FirstStep = "about" | "body" | "activity" | "goals" | "health";
type LaterStep = "medDoses" | "medTimes" | "medRelation" | "medTypes" | "swallows";
type StepId = FirstStep | LaterStep;

/**
 * "My details": health conditions, medicine timing and, for Plus/Dietitian
 * (and a trial), the goal/activity/body numbers behind the daily calorie target.
 * Nothing here writes a number to any food card: it only feeds
 * lib/personalization.ts's ranking bias and lib/tdee.ts's calorie maths.
 *
 * ONE QUESTION PER SCREEN (UX review, 2026-10-07). It used to be a single long
 * blue form of about 15 questions with one Save button at the very bottom, and
 * people lost their place or left without saving. Now:
 * - a first-timer walks through the questions one at a time, with a progress
 *   bar, Back, and Next (which reads "Skip" while nothing is chosen);
 * - answers are saved once: by "Save my details" on the LAST question
 *   (2026-12-17, it used to say "See my details" and save only on the
 *   summary), or on the summary after a change. Saving on
 *   every Next was tried and was a real bug: each save makes the meal card,
 *   the calorie tile and the extras card reload, and seven of those at once
 *   left the final Save stuck behind them on a slow connection. The tab stays
 *   mounted while hidden, so moving between tabs loses nothing, and the
 *   summary says plainly when there are changes not saved yet;
 * - after saving, the summary of every answer opens at its top, on the
 *   calorie target, with "See my meal for today". Tapping any answer goes straight back to that question;
 * - somebody who has answered before opens straight onto that summary.
 *
 * FIVE QUESTIONS FIRST (founder, 2026-12-29: 11 lost people before their first
 * meal). Medicine and swallows are "More about you": in the summary from day
 * one, and asked on Today after the first saved meal (components/MoreAboutYou).
 * They change no food a new person sees. Health and nuts stay in the five,
 * because without them a meal could harm somebody.
 *
 * Conditions and medicine are free on every tier (safety, not a perk); the goal
 * and body questions only appear when `showGoals` is true.
 */
export default function PersonalizationSettings({
  showGoals,
  active,
  openMore = 0,
  onSaved,
  dietitian,
}: {
  showGoals: boolean;
  /** This tab is the one on screen. The form stays mounted while hidden, and a
   *  question nobody can see must not be counted as reached. */
  active: boolean;
  /** Goes up when "Answer now" on Today is tapped: opens the medicine question. */
  openMore?: number;
  /** Where "Talk to our dietitian first" leads: the chat for a Premium member,
   *  the Premium payment page for everyone else (founder, 2026-10-11). */
  dietitian?: { canChat: boolean; onOpenChat: () => void; premiumUrl: string };
  /** Called after "Save my details" — the caller sends the person to today's
   *  meal card, so "did it save?" is answered a second, unmissable way beyond
   *  the toast (founder instruction, 2026-08-29). */
  onSaved?: () => void;
}) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel | null>(null);
  const [mealPattern, setMealPattern] = useState<NamedMeal[]>(MEALS);
  const [sex, setSex] = useState<Sex | null>(null);
  const [ageYears, setAgeYears] = useState<number | null>(null);
  const [weightKg, setWeightKg] = useState<number | null>(null);
  const [heightCm, setHeightCm] = useState<number | null>(null);
  const [heightText, setHeightText] = useState("");
  const [heightEstimatedAt, setHeightEstimatedAt] = useState<string | null>(null);
  /** They tried to save with a height we cannot read. */
  const [heightProblem, setHeightProblem] = useState(false);
  const [askHeight, setAskHeight] = useState(false);
  const [weightEstimatedAt, setWeightEstimatedAt] = useState<string | null>(null);
  /** The picture they chose, so a changed height moves the estimate with it. */
  const [weightGuess, setWeightGuess] = useState<WeightGuess | null>(null);
  const [askWeight, setAskWeight] = useState(false);
  /** Never answered before: each question they reach is counted once (lib/funnelStats.ts). */
  const [firstTime, setFirstTime] = useState(false);
  const counted = useRef(new Set<string>());
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [medDosesPerDay, setMedDosesPerDay] = useState<number | null>(null);
  const [medTimes, setMedTimes] = useState<MedTime[]>([]);
  const [medRelationToFood, setMedRelationToFood] = useState<"before" | "after" | null>(null);
  const [medTypes, setMedTypes] = useState<MedType[]>([]);
  const [swallows, setSwallows] = useState<string[]>([]);
  const [nutAllergies, setNutAllergies] = useState<string[] | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  /** Saved from the last question just now: the summary shows the calorie
   *  target at the top, with a way on to today's meal (founder, 2026-12-17). */
  const [justSaved, setJustSaved] = useState(false);
  const [askTargets, setAskTargets] = useState(false);
  const { targets, ready: targetsReady } = useSugarTargets();
  // Whatever follows a save (the targets, else the summary) starts at its top.
  useEffect(() => {
    if (!justSaved) return;
    const t = setTimeout(
      () =>
        (document.getElementById("sugar-targets") ?? document.getElementById("my-details-card"))?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        }),
      150,
    );
    return () => clearTimeout(t);
  }, [justSaved]);
  /** The question on screen, or null for the summary. */
  const [step, setStep] = useState<StepId | null>("health");
  /** The answers as last saved, to tell "changes not saved yet". */
  const [savedSnap, setSavedSnap] = useState("");

  useEffect(() => {
    readPersonalizationProfile().then((p) => {
      setGoals(p.goals);
      setActivityLevel(p.activityLevel);
      setMealPattern(p.mealPattern);
      setSex(p.sex);
      setAgeYears(p.ageYears);
      setWeightKg(p.weightKg);
      setHeightCm(p.heightCm);
      setHeightText(p.heightCm != null ? String(p.heightCm) : "");
      setHeightEstimatedAt(p.heightEstimatedAt);
      setAskHeight(askHeightAgain(p.heightEstimatedAt, readAsks("height"), Date.now()));
      setWeightEstimatedAt(p.weightEstimatedAt);
      setWeightGuess(p.weightEstimatedAt ? weightGuessOf(p.heightCm, p.weightKg) : null);
      setAskWeight(askWeightAgain(p.weightEstimatedAt, readAsks("weight"), Date.now()));
      setConditions(p.conditions);
      setMedDosesPerDay(p.medDosesPerDay);
      setMedTimes(p.medTimes);
      setMedRelationToFood(p.medRelationToFood);
      setMedTypes(p.medTypes);
      setSwallows(p.swallows);
      setNutAllergies(p.nutAllergies);
      // Answered before: open on the summary, not on question 1 again.
      const answeredBefore =
        p.medDosesPerDay != null || p.conditions.length > 0 || p.sex != null || p.activityLevel != null || (!showGoals && p.nutAllergies != null);
      setStep(answeredBefore ? null : showGoals ? "about" : "health");
      setFirstTime(!answeredBefore);
      setSavedSnap(
        JSON.stringify([
          p.goals, p.activityLevel, p.sex, p.ageYears, p.weightKg, p.heightCm, p.heightEstimatedAt, p.weightEstimatedAt,
          p.conditions, p.medDosesPerDay, p.medTimes, p.medRelationToFood, p.medTypes, p.swallows, p.nutAllergies,
        ]),
      );
      setLoaded(true);
    });
    // Read once: the plan is known before this is on the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (openMore > 0) setStep("medDoses");
  }, [openMore]);

  const toggleGoal = (g: Goal) =>
    setGoals((cur) => (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]));
  const toggleCondition = (c: Condition) =>
    setConditions((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]));
  // Picking a nut clears "no" and "not sure", and the other way round.
  const toggleNut = (id: string) =>
    setNutAllergies((cur) => {
      const picked = (cur ?? []).filter((v) => v !== NUT_NONE && v !== NUT_ALL);
      return picked.includes(id) ? picked.filter((v) => v !== id) : [...picked, id];
    });
  const toggleSwallow = (id: string) =>
    setSwallows((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const toggleMedTime = (t: MedTime) =>
    setMedTimes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  // "I don't know the name" stands alone; picking a name clears it.
  const toggleMedType = (t: MedType) =>
    setMedTypes((cur) => {
      if (cur.includes(t)) return cur.filter((x) => x !== t);
      if (t === "unknown") return ["unknown"];
      return [...cur.filter((x) => x !== "unknown"), t];
    });

  // An estimated weight belongs to a height, so it follows the height.
  const changeHeight = (cm: number | null) => {
    setHeightCm(cm);
    if (cm != null && weightEstimatedAt && weightGuess) setWeightKg(guessKg(cm, weightGuess));
  };
  const typeWeight = (kg: number | null) => {
    if (kg === weightKg) return; // leaving the box is not typing in it
    setWeightKg(kg);
    setWeightEstimatedAt(null);
    setWeightGuess(null);
  };
  const guessWeight = (g: WeightGuess) => {
    if (heightCm == null) return;
    setWeightKg(guessKg(heightCm, g));
    setWeightGuess(g);
    setWeightEstimatedAt((at) => at ?? new Date().toISOString());
    setAskWeight(false);
  };
  const typeHeight = (t: string) => {
    setHeightText(t);
    changeHeight(parseHeight(t));
    setHeightEstimatedAt(null);
    setHeightProblem(false);
  };
  const guessHeight = (cm: number) => {
    setHeightText(String(cm));
    changeHeight(cm);
    setHeightEstimatedAt((at) => at ?? new Date().toISOString());
    setHeightProblem(false);
    setAskHeight(false);
  };
  const pickSex = (s: Sex) => {
    // "Average" for a woman is not "Average" for a man.
    const guess = heightEstimatedAt && sex ? guessOf(sex, heightCm) : null;
    if (guess) guessHeight(GUESS_CM[s][guess]);
    setSex(s);
  };
  // What to ask for again, two weeks after an estimate: one card for both.
  const asking: Measure[] = [
    ...(askHeight && heightEstimatedAt ? (["height"] as const) : []),
    ...(askWeight && weightEstimatedAt ? (["weight"] as const) : []),
  ];
  const notYet = () => {
    for (const what of asking) {
      try {
        localStorage.setItem(`gf_${what}_asks`, JSON.stringify({ count: readAsks(what).count + 1, last: Date.now() }));
      } catch {
        /* hides for this visit */
      }
    }
    setAskHeight(false);
    setAskWeight(false);
  };

  useEffect(() => {
    if (!active || !loaded || !firstTime || !step || counted.current.has(step)) return;
    counted.current.add(step);
    void trackUsage(`details_${step}`);
  }, [active, loaded, firstTime, step]);

  const persist = () =>
    savePersonalizationProfile({
      goals,
      activityLevel,
      mealPattern,
      sex,
      ageYears,
      weightKg,
      heightCm,
      heightEstimatedAt,
      weightEstimatedAt,
      conditions,
      medDosesPerDay,
      medTimes,
      medRelationToFood,
      medTypes,
      swallows,
      nutAllergies: nutsAnswered ? nutAllergies : null,
    });

  const save = async () => {
    setSaved(false);
    setSaveFailed(false);
    const ok = await persist();
    if (ok) {
      setSavedSnap(snapshot);
      setSaved(true);
      showToast("Saved");
      setTimeout(() => setSaved(false), 2500);
      onSaved?.();
    } else {
      // A failed save must say so; the button sitting there silently was a
      // real bug once (see CLAUDE.md).
      setSaveFailed(true);
    }
  };

  const snapshot = JSON.stringify([
    goals, activityLevel, sex, ageYears, weightKg, heightCm, heightEstimatedAt, weightEstimatedAt,
    conditions, medDosesPerDay, medTimes, medRelationToFood, medTypes, swallows, nutAllergies,
  ]);
  const unsaved = loaded && snapshot !== savedSnap;

  if (!loaded) return null;

  const takesMedicine = medDosesPerDay != null && medDosesPerDay > 0;
  const firstSteps: StepId[] = showGoals ? ["about", "body", "activity", "goals", "health"] : ["health"];
  const laterSteps: StepId[] = ["medDoses", ...(takesMedicine ? (["medTimes", "medRelation", "medTypes"] as const) : []), "swallows"];
  const onLater = !!step && laterSteps.includes(step);
  // One answer changed from the summary: that question alone, with its own Save.
  const single = !firstTime && !!step && !onLater;
  const steps = onLater ? laterSteps : single ? [step] : firstSteps;
  const index = step ? steps.indexOf(step) : steps.length;
  const goTo = (s: StepId | null) => {
    setStep(s);
    setSaveFailed(false);
    if (s) setJustSaved(false);
  };
  /**
   * The last question saves straight away (founder, 2026-12-17). It used to
   * say "See my details" and open the summary, where "Save my details" sat
   * below the fold, so people missed the save. Now one tap saves, and the
   * summary opens at its top, on the calorie target. It does not jump to
   * today's meal here, so the new number is seen; the summary offers that.
   */
  const saveFromLast = async () => {
    setSaveFailed(false);
    if (!onLater) {
      if (showGoals && !sex) return goTo("about");
      if (unreadableHeight) {
        setHeightProblem(true);
        return goTo("body");
      }
    }
    const ok = await persist();
    if (!ok) {
      setSaveFailed(true);
      return;
    }
    if (firstTime) void trackUsage("details_saved");
    setFirstTime(false);
    setSavedSnap(snapshot);
    showToast("Saved");
    setJustSaved(true);
    setAskTargets(!onLater);
    setStep(null);
  };
  const afterTargets = () => {
    markTargetsAsked();
    setAskTargets(false);
    requestAnimationFrame(() =>
      document.getElementById("my-details-card")?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };
  const unreadableHeight = heightText.trim() !== "" && heightCm == null;
  const next = () => {
    if (step === "body" && unreadableHeight) return setHeightProblem(true);
    goTo(index + 1 < steps.length ? steps[index + 1] : null);
  };
  const back = () => goTo(index > 0 ? steps[index - 1] : null);

  // The clinic way (lib/tdee.ts clinicalTarget): the same numbers every other
  // screen plans the day with.
  const clinical =
    sex && ageYears && weightKg && heightCm && activityLevel
      ? clinicalTarget(sex, weightKg, heightCm, ageYears, activityLevel, goals)
      : null;
  const bmrValue = sex && ageYears && weightKg && heightCm
    ? clinical?.bmr ?? bmr(sex, weightKg, heightCm, ageYears)
    : null;
  const tdeeValue = clinical?.tdee ?? null;
  const targetValue = clinical?.target ?? null;
  // Needs only weight/height, so it can show before sex/age/activity are in.
  // Never from an estimated height or weight: a guess can name the wrong group
  // (founder, 2026-12-27 and 28).
  const guessed = !!heightEstimatedAt || !!weightEstimatedAt;
  const bmiValue = weightKg && heightCm && !guessed ? bmi(weightKg, heightCm) : null;

  // [] is "Yes" with no nut picked yet: not an answer.
  const nutsAnswered = nutAllergies !== null && nutAllergies.length > 0;
  const nutsYes = nutAllergies !== null && !nutAllergies.includes(NUT_NONE) && !nutAllergies.includes(NUT_ALL);

  /** Each question: what it asks, a helper line, whether it has an answer, and the options. */
  const QUESTIONS: Record<StepId, { title: string; help?: string; answered: boolean; body: React.ReactNode }> = {
    health: {
      title: "Do you have any of these?",
      help: "Tick all that apply.",
      answered: nutsAnswered,
      body: (
        <>
          {CONDITIONS.map((c) => (
            <OptionRow key={c} multi active={conditions.includes(c)} onClick={() => toggleCondition(c)}>
              {CONDITION_LABEL[c]}
            </OptionRow>
          ))}
          <OptionRow multi active={conditions.length === 0} onClick={() => setConditions([])}>
            None of these
          </OptionRow>

          <div className="pt-5">
            <h3 className="text-sm font-semibold leading-snug text-white">Has eating any nut ever made your body react?</h3>
            <p className="mt-1 text-xs text-white/70">
              For example itching, swelling of the lips or face, a rash, vomiting, or trouble breathing.
            </p>
          </div>
          <OptionRow active={nutAllergies?.includes(NUT_NONE) ?? false} onClick={() => setNutAllergies([NUT_NONE])}>
            No
          </OptionRow>
          <OptionRow active={nutsYes} onClick={() => setNutAllergies((cur) => (nutsYes ? cur : []))}>
            Yes
          </OptionRow>
          {nutsYes && (
            <div className="space-y-2.5 rounded-2xl bg-white/10 p-3 ring-1 ring-inset ring-white/20">
              <p className="px-1 text-sm font-semibold text-white">Which ones? Tick all that apply.</p>
              {NUT_OPTIONS.map((o) => (
                <OptionRow key={o.value} multi active={nutAllergies?.includes(o.value) ?? false} onClick={() => toggleNut(o.value)}>
                  {o.label}
                </OptionRow>
              ))}
            </div>
          )}
          <OptionRow active={nutAllergies?.includes(NUT_ALL) ?? false} onClick={() => setNutAllergies([NUT_ALL])}>
            I am not sure, or I don&apos;t know which
          </OptionRow>
          {nutAllergies?.includes(NUT_ALL) && (
            <p className="pt-1 text-sm text-white/90">We will keep all nuts off your meals. Please ask your doctor.</p>
          )}
        </>
      ),
    },
    medDoses: {
      title: "How many times a day do you take diabetes medicine?",
      answered: medDosesPerDay != null,
      body: MED_DOSE_OPTIONS.map((o) => (
        <OptionRow
          key={o.value}
          active={medDosesPerDay === o.value}
          onClick={() => {
            setMedDosesPerDay(o.value);
            if (o.value === 0) {
              setMedTimes([]);
              setMedRelationToFood(null);
              setMedTypes([]);
            }
          }}
        >
          {o.label}
        </OptionRow>
      )),
    },
    medTimes: {
      title: "When do you take it?",
      help: "Tick all that apply.",
      answered: medTimes.length > 0,
      body: MED_TIMES.map((t) => (
        <OptionRow key={t} multi active={medTimes.includes(t)} onClick={() => toggleMedTime(t)}>
          {MED_TIME_LABEL[t]}
        </OptionRow>
      )),
    },
    medRelation: {
      title: "Do you take it before or after eating?",
      answered: medRelationToFood != null,
      body: (["before", "after"] as const).map((r) => (
        <OptionRow
          key={r}
          active={medRelationToFood === r}
          onClick={() => setMedRelationToFood((cur) => (cur === r ? null : r))}
        >
          {r === "before" ? "Before eating" : "After eating"}
        </OptionRow>
      )),
    },
    medTypes: {
      title: "Which medicine do you take?",
      help: "Tick all that apply.",
      answered: medTypes.length > 0,
      body: MED_TYPE_OPTIONS.map((o) => (
        <OptionRow key={o.value} multi active={medTypes.includes(o.value)} onClick={() => toggleMedType(o.value)}>
          {o.label}
        </OptionRow>
      )),
    },
    swallows: {
      title: "Which swallows do you eat?",
      help: "Tick all that apply. We will only show you these.",
      answered: swallows.length > 0,
      body: SWALLOW_OPTIONS.map((o) => (
        <OptionRow key={o.value} multi active={swallows.includes(o.value)} onClick={() => toggleSwallow(o.value)}>
          {o.label}
        </OptionRow>
      )),
    },
    goals: {
      title: "What are your goals?",
      help: "Tick all that apply.",
      answered: goals.length > 0,
      body: GOALS.map((g) => (
        <OptionRow key={g} multi active={goals.includes(g)} onClick={() => toggleGoal(g)}>
          {GOAL_LABEL[g]}
        </OptionRow>
      )),
    },
    activity: {
      title: "How active are you?",
      help: "Pick the one closest to a normal week for you.",
      answered: activityLevel != null,
      body: ACTIVITY_LEVELS.map((a) => (
        <OptionRow key={a} active={activityLevel === a} onClick={() => setActivityLevel(a)} sub={ACTIVITY_DESCRIPTION[a]}>
          {ACTIVITY_LABEL[a]}
        </OptionRow>
      )),
    },
    about: {
      title: "Are you male or female?",
      help: "This changes how many calories your body uses.",
      answered: sex != null && ageYears != null,
      body: (
        <>
          {SEXES.map((s) => (
            <OptionRow key={s} active={sex === s} onClick={() => pickSex(s)}>
              {SEX_LABEL[s]}
            </OptionRow>
          ))}
          <div className="pt-3">
            <NumberField id="gf-age" label="How old are you?" unit="years" value={ageYears} onChange={setAgeYears} placeholder="45" min={1} max={120} />
          </div>
        </>
      ),
    },
    body: {
      title: "Your height and weight",
      help: "We use these to work out your daily calories.",
      answered: weightKg != null && heightCm != null,
      body: (
        <div className="space-y-3.5">
          <HeightField
            text={heightText}
            onText={typeHeight}
            cm={heightCm}
            estimated={!!heightEstimatedAt}
            sex={sex}
            onGuess={guessHeight}
            onAskSex={() => goTo("about")}
            problem={heightProblem}
          />
          <WeightField
            kg={weightKg}
            onType={typeWeight}
            estimated={!!weightEstimatedAt}
            sex={sex}
            heightCm={heightCm}
            onGuess={guessWeight}
            onAskSex={() => goTo("about")}
          />
        </div>
      ),
    },
  };

  /** One line per answer on the summary. */
  const ANSWERS: Record<StepId, { label: string; value: string | null }> = {
    health: {
      label: "Health and nut allergy",
      value: nutsAnswered
        ? `${conditions.length ? conditions.map((c) => CONDITION_LABEL[c]).join(", ") : "No health condition"}. Nut allergy: ${nutAllergyLabel(nutAllergies)}.`
        : null,
    },
    medDoses: {
      label: "Diabetes medicine",
      value: MED_DOSE_OPTIONS.find((o) => o.value === medDosesPerDay)?.label ?? null,
    },
    medTimes: {
      label: "When you take it",
      value: medTimes.length ? medTimes.map((t) => MED_TIME_LABEL[t]).join(", ") : null,
    },
    medRelation: {
      label: "Before or after eating",
      value: medRelationToFood ? (medRelationToFood === "before" ? "Before eating" : "After eating") : null,
    },
    medTypes: {
      label: "Which medicine",
      value: medTypes.length
        ? medTypes.map((t) => MED_TYPE_OPTIONS.find((o) => o.value === t)?.label ?? t).join(", ")
        : null,
    },
    swallows: {
      label: "Swallows you eat",
      value: swallows.length
        ? SWALLOW_OPTIONS.filter((o) => swallows.includes(o.value)).map((o) => o.label).join(", ")
        : "All of them",
    },
    goals: { label: "Goals", value: goals.length ? goals.map((g) => GOAL_LABEL[g]).join(", ") : null },
    activity: { label: "How active", value: activityLevel ? ACTIVITY_LABEL[activityLevel] : null },
    about: { label: "Male or female, and age", value: [sex ? SEX_LABEL[sex] : null, ageYears != null ? `${ageYears} years` : null].filter(Boolean).join(", ") || null },
    body: {
      label: "Height and weight",
      value:
        [
          heightCm != null ? `${heightEstimatedAt ? "about " : ""}${heightCm} cm${heightEstimatedAt ? " (estimate)" : ""}` : null,
          weightKg != null ? `${weightEstimatedAt ? "about " : ""}${weightKg} kg${weightEstimatedAt ? " (estimate)" : ""}` : null,
        ]
          .filter(Boolean)
          .join(", ") || null,
    },
  };

  /** The rows of the summary: the five, then "More about you". */
  const rows = (list: StepId[]) => (
    <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white shadow-[0_12px_30px_-18px_rgba(0,0,0,0.45)]">
        {list.map((s) => {
          const a = ANSWERS[s];
          const StepIcon = STEP_ICON[s];
          return (
            <li key={s}>
              <button
                type="button"
                onClick={() => goTo(s)}
                aria-label={`Change: ${a.label}`}
                className="group flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-mist"
              >
                <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${a.value ? "bg-brand/[0.08] text-brand" : "bg-verdict-yellow/20 text-ink"}`}>
                  <StepIcon className="h-[18px] w-[18px]" strokeWidth={2.2} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-ink-soft">{a.label}</span>
                  <span className={`block text-sm font-semibold ${a.value ? "text-ink" : "text-brand"}`}>
                    {a.value ?? "Tap to answer"}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-ink-soft/60 transition-transform group-hover:translate-x-0.5" />
              </button>
            </li>
          );
        })}
    </ul>
  );

  const header = (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-inset ring-white/25">
        <UserRound className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <div className="min-w-0">
        <p className="font-display text-base font-bold leading-tight text-white">My details</p>
        <p className="text-xs text-white/75">
          {single ? "Change your answer, then save." : step ? `Question ${index + 1} of ${steps.length}` : "Tap any answer to change it."}
        </p>
      </div>
    </div>
  );

  // ---- One question ----------------------------------------------------------
  if (step) {
    const q = QUESTIONS[step];
    const last = index === steps.length - 1;
    // The two that cannot be skipped: calories and the estimated heights both
    // need male or female (founder, 2026-12-27), and no meal may be picked for
    // somebody before the nut question is answered (2026-12-29).
    const mustAnswer = step === "about" ? !sex : step === "health" && !nutsAnswered;
    return (
      // Solid brand blue, white text (founder instruction, 2026-08-30).
      <div id="my-details-card" className="scroll-mt-28 rounded-3xl bg-brand p-5 shadow-[0_18px_44px_-20px_rgba(12,42,71,0.6)] sm:p-6">
        {header}
        {!single && <div
          className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/20"
          role="progressbar"
          aria-label="How far through the questions you are"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={index + 1}
        >
          <div
            className="h-full rounded-full bg-leaf transition-[width] duration-500 ease-out"
            style={{ width: `${((index + 1) / steps.length) * 100}%` }}
          />
        </div>}

        <div key={step} className="step-in mt-6">
          <h2 className="text-sm font-semibold leading-snug text-white">{q.title}</h2>
          {q.help && <p className="mt-1 text-xs text-white/70">{q.help}</p>}
          <div className="mt-5 space-y-2.5">{q.body}</div>
        </div>

        <div className="mt-7 flex items-center gap-3">
          {index > 0 || !firstTime ? (
            <button
              type="button"
              onClick={back}
              className="flex items-center gap-1.5 rounded-full bg-white/15 px-5 py-3 text-sm font-semibold text-white ring-1 ring-inset ring-white/25 transition-colors hover:bg-white/25"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.5} /> Back
            </button>
          ) : null}
          <button
            type="button"
            onClick={last ? saveFromLast : next}
            disabled={mustAnswer}
            className={`flex flex-1 disabled:opacity-50 items-center justify-center gap-1.5 rounded-full px-5 py-3 text-sm font-bold transition-all ${
              q.answered || last
                ? "bg-leaf text-white shadow-[0_12px_26px_-12px_rgba(46,204,113,0.95)] hover:bg-leaf-deep"
                : "bg-white/15 text-white ring-1 ring-inset ring-white/30 hover:bg-white/25"
            }`}
          >
            {last ? "Save my details" : q.answered || mustAnswer || (step === "body" && (heightText.trim() !== "" || weightKg != null)) ? "Next" : "Skip"}
            {!last && <ChevronRight className="h-4 w-4" strokeWidth={2.5} />}
          </button>
        </div>
        {mustAnswer && (
          <p className="mt-3 text-center text-sm font-semibold text-white">
            {step === "about" ? "Please choose male or female to continue." : "Please answer the nut question to continue."}
          </p>
        )}
        {last && saveFailed && (
          <p className="mt-3 rounded-xl bg-white/90 px-3 py-2 text-sm font-semibold text-verdict-red">
            This did not save. Check your connection and try again.
          </p>
        )}
      </div>
    );
  }

  // Saved for the first time just now: the sugar targets, on their own, before
  // the summary (founder, 2026-12-23). Never while they are already set.
  if (askTargets && targetsReady && !targets) {
    return <SugarTargetsForm onDone={afterTargets} onSkip={() => {
          void trackUsage("targets_skipped");
          afterTargets();
        }}
      />;
  }

  // ---- The summary -------------------------------------------------------------
  return (
    <div id="my-details-card" className="step-in scroll-mt-28 rounded-[28px] bg-gradient-to-b from-[#0d3568] via-[#134b85] to-[#1b5faa] p-5 shadow-[0_24px_60px_-22px_rgba(12,42,71,0.65)] sm:p-6">
      {header}

      {justSaved && (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-white/[0.12] p-4 ring-1 ring-inset ring-white/25 sm:flex-row sm:items-center">
          <p className="flex flex-1 items-center gap-2 text-sm font-semibold text-white">
            <Check className="h-4 w-4 shrink-0" strokeWidth={3} aria-hidden /> Your details are saved.
          </p>
          {onSaved && (
            <button
              type="button"
              onClick={onSaved}
              className="flex items-center justify-center gap-1.5 rounded-full bg-leaf px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-leaf-deep"
            >
              See my meal for today <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
            </button>
          )}
        </div>
      )}

      {asking.length > 0 && (
        <section aria-label={`Your ${asking.join(" and ")}`} className="mt-5 rounded-2xl bg-white p-4 text-ink">
          <p className="font-display text-base font-bold">Do you know your {asking.join(" and ")} now?</p>
          <p className="mt-1 text-sm text-ink-soft">Your real {asking.join(" and ")} {asking.length > 1 ? "make" : "makes"} your daily calories more exact. A clinic or pharmacy can {asking[0] === "height" ? "measure" : "weigh"} you.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => goTo("body")} className="rounded-full bg-leaf px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-leaf-deep">
              Add my {asking.join(" and ")}
            </button>
            <button type="button" onClick={notYet} className="rounded-full border-2 border-line bg-white px-4 py-3 text-sm font-bold text-ink transition-colors hover:border-brand">
              Not yet
            </button>
          </div>
        </section>
      )}

      {targetValue != null && (
        <div className="mt-5 overflow-hidden rounded-3xl bg-white/[0.12] p-5 text-white ring-1 ring-inset ring-white/25">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">Your daily calorie target</p>
          <p className="mt-1 font-display text-5xl font-bold leading-none tracking-tight">
            {targetValue} <span className="text-base font-semibold tracking-normal text-white/80">kcal a day</span>
          </p>
          <div className={`mt-4 grid gap-2 text-xs text-white/80 ${bmiValue != null ? "grid-cols-3" : "grid-cols-2"}`}>
            <p className="rounded-2xl bg-white/10 px-3 py-2.5">
              Resting energy <strong className="mt-0.5 block font-display text-sm text-white">{Math.round(bmrValue!)} kcal</strong>
            </p>
            <p className="rounded-2xl bg-white/10 px-3 py-2.5">
              Full daily need <strong className="mt-0.5 block font-display text-sm text-white">{Math.round(tdeeValue!)} kcal</strong>
            </p>
            {bmiValue != null && (
              <p className="rounded-2xl bg-white/10 px-3 py-2.5">
                Weight status{" "}
                <strong className="mt-0.5 block font-display text-sm text-white">{BMI_CATEGORY_LABEL[bmiCategory(bmiValue)]}</strong>
              </p>
            )}
          </div>
          {/* Why a gain or muscle goal adds no food (lib/tdee.ts clinicalTarget).
              One line, founder's words (2026-10-11): both goals together get
              one combined line, not two that say nearly the same thing. Only
              weight gain sends them to the dietitian; building muscle is good
              at any weight. */}
          {(() => {
            const skipped = clinical?.skippedGoals ?? [];
            const gain = skipped.includes("gain_weight");
            const muscle = skipped.includes("build_muscle");
            // Lose weight skipped (2026-10-12): underweight, or 65+ under BMI 30.
            const lose = skipped.includes("lose_weight");
            const gainLine =
              gain && muscle
                ? "We still pick meals that help you build muscle. But for your weight, we will not add more food to help you gain weight. Talk to our dietitian first."
                : gain
                  ? "For your weight, we will not add more food to help you gain weight. Talk to our dietitian first."
                  : muscle
                    ? "We still pick meals that help you build muscle. But for your weight, we will not add more food."
                    : null;
            const loseLine = lose
              ? "For your age and weight, we will not cut your food to help you lose weight. Eating less now can make you lose muscle. Talk to our dietitian first."
              : null;
            const line = [loseLine, gainLine].filter(Boolean).join(" ") || null;
            // It gives the weight group away, so not from an estimate.
            if (!line || guessed) return null;
            return (
              <div className="mt-3 border-t border-white/25 pt-3">
                <p className="text-sm text-white/90">{line}</p>
                {(gain || lose) && dietitian && (
                  dietitian.canChat ? (
                    <button
                      type="button"
                      onClick={dietitian.onOpenChat}
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-bold text-brand transition-colors hover:bg-white/90"
                    >
                      Chat with our dietitian
                    </button>
                  ) : (
                    <a
                      href={dietitian.premiumUrl}
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-bold text-brand transition-colors hover:bg-white/90"
                    >
                      Get Glufloat Premium to chat with our dietitian
                    </a>
                  )
                )}
              </div>
            );
          })()}
        </div>
      )}
      {/* Weight and height alone are enough for this, so it does not wait on
          the rest (a reviewing dietitian found no weight status anywhere). */}
      {targetValue == null && bmiValue != null && (
        <p className="mt-5 rounded-2xl bg-white/15 p-4 text-sm text-white ring-1 ring-inset ring-white/25">
          Weight status: <strong className="font-display">{BMI_CATEGORY_LABEL[bmiCategory(bmiValue)]}</strong>
        </p>
      )}

      <div className="mt-5">{rows(firstSteps)}</div>
      <h2 className="mb-2.5 mt-6 px-1 text-sm font-bold text-white">More about you</h2>
      {rows(laterSteps)}

      {unsaved && (
        <p className="mt-5 rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold text-white ring-1 ring-inset ring-white/25">
          You have changes that are not saved yet.
        </p>
      )}

      {/* Green, not blue: the card is blue, and the house rule is that a
          surface is blue or green, so its one action is the other colour. */}
      <button
        onClick={save}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-leaf to-leaf-deep px-5 py-4 text-base font-bold text-white shadow-[0_12px_26px_-12px_rgba(46,204,113,0.95)] transition-transform hover:-translate-y-0.5"
      >
        {saved ? (
          <>
            <Check className="h-4 w-4" /> Saved
          </>
        ) : (
          "Save my details"
        )}
      </button>
      {saveFailed && (
        <p className="mt-3 rounded-xl bg-white/90 px-3 py-2 text-sm font-semibold text-verdict-red">
          This did not save. Check your connection and try again.
        </p>
      )}
    </div>
  );
}
