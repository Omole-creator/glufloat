/**
 * A person's own blood sugar targets (founder, 2026-12-23), asked once right
 * after "My details" is saved and changeable any time from "More".
 *
 * Pure: reading what they typed, the words, and whether a test is inside the
 * target THEY chose. It never says "high" or "low" (lib/glucose.ts rule 1);
 * the only extra it adds is a "well done" inside their own target. Under 70 is
 * never a well done, whatever the target says: "below 180" also covers 55.
 *
 * The standard targets are the ADA's for most non-pregnant adults: 80 to 130
 * before a meal, below 180 one to two hours after the START of the meal.
 * Test: npx tsx scripts/sugar-targets-test.ts
 */
import { LOW_MGDL, detectUnit, toMgdl, toMmol, unitLabel, type GlucoseUnit } from "./glucose";

/** mg/dL. `low` null means "below `high`". */
export interface TargetRange {
  low: number | null;
  high: number;
  /** True when it is their doctor's range, not the standard one. */
  doctor: boolean;
}

export interface SugarTargets {
  before: TargetRange;
  after: TargetRange;
}

export type TargetKind = "before" | "after";

export const STANDARD: SugarTargets = {
  before: { low: 80, high: 130, doctor: false },
  after: { low: null, high: 180, doctor: false },
};

const MAX_HIGH = 350;

export type ParsedTarget =
  | { ok: true; low: number | null; high: number; unit: GlucoseUnit; echo: string }
  | { ok: false; problem: string };

/**
 * One box, typed any way: "80-130", "80 to 130", "4.4 - 7.2 mmol", "4,4-7,2",
 * and for after meals also one number ("180", "below 10"). The unit is read
 * off the size of the numbers, exactly like a sugar test.
 */
export function parseTarget(input: string, kind: TargetKind): ParsedTarget {
  const text = String(input ?? "").trim();
  const example = kind === "before" ? "80-130 or 4.4-7.2" : "100-180, 5.6-10 or just 180";
  const bad: ParsedTarget = { ok: false, problem: `Type it like this: ${example}` };
  const nums = (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(",", ".")));
  if (nums.length === 0 || nums.length > 2 || nums.some((n) => !Number.isFinite(n) || n < 1)) return bad;
  if (nums.length === 1 && kind === "before") {
    return { ok: false, problem: `Type both numbers, like this: ${example}` };
  }
  const unit = detectUnit(nums[0]);
  if (nums.some((n) => detectUnit(n) !== unit)) return bad;
  // A target typed in mmol/L is a rounded one: 4.4 means 80 and 5.6 means 100,
  // not 79 and 101. Within 1 of a round ten, use the round ten.
  const [a, b] = nums.map((n) => {
    const v = toMgdl(n, unit);
    const ten = Math.round(v / 10) * 10;
    return unit === "mmol" && Math.abs(v - ten) <= 1 ? ten : v;
  });
  const low = nums.length === 2 ? a : null;
  const high = nums.length === 2 ? b : a;
  if (low !== null && low >= high) return { ok: false, problem: "Type the smaller number first." };
  if ((low !== null && low < LOW_MGDL) || high < 90 || high > MAX_HIGH) {
    return { ok: false, problem: "Please check these numbers with your doctor and type them again." };
  }
  const u = unitLabel(unit);
  const other = unit === "mmol" ? "mgdl" : "mmol";
  const typed = low === null ? `Below ${nums[0]} ${u}` : `${nums[0]} to ${nums[1]} ${u}`;
  return { ok: true, low, high, unit, echo: `${typed} is the same as ${rangeIn({ low, high }, other).replace(/^Below/, "below")}.` };
}

function rangeIn(r: { low: number | null; high: number }, unit: GlucoseUnit): string {
  const v = (n: number) => (unit === "mmol" ? toMmol(n) : Math.round(n));
  return r.low === null ? `Below ${v(r.high)} ${unitLabel(unit)}` : `${v(r.low)} to ${v(r.high)} ${unitLabel(unit)}`;
}

/** "80 to 130 mg/dL (4.4 to 7.2 mmol/L)" or "Below 180 mg/dL (10 mmol/L)". */
export function rangeText(r: { low: number | null; high: number }): string {
  const mmol = r.low === null ? `${toMmol(r.high)} mmol/L` : rangeIn(r, "mmol");
  return `${rangeIn(r, "mgdl")} (${mmol})`;
}

/** The same, for the middle of a sentence. */
export function rangeInline(r: { low: number | null; high: number }): string {
  return rangeText(r).replace(/^Below/, "below");
}

/** Longest and shortest time after starting to eat that an after-meal target speaks for. */
const AFTER_FROM_MIN = 45;
const AFTER_TO_MIN = 180;

/**
 * Whether a test is inside their target. Null = say nothing about it: no
 * target, a test under 70 (the safety line speaks instead), or an after-meal
 * test too soon or too late to compare. A sharp fall (30 or more, to under
 * 100) is never a "well done" either: it can mean the sugar is still dropping.
 */
export function inTarget(
  mgdl: number,
  kind: TargetKind,
  targets: SugarTargets | null,
  extra: { minutesAfter?: number | null; beforeMgdl?: number | null } = {},
): boolean | null {
  if (!targets || mgdl < LOW_MGDL) return null;
  if (kind === "after") {
    const m = extra.minutesAfter;
    if (m == null || m < AFTER_FROM_MIN || m > AFTER_TO_MIN) return null;
    if (extra.beforeMgdl != null && extra.beforeMgdl - mgdl >= 30 && mgdl < 100) return null;
  }
  const r = targets[kind];
  if (r.low === null) return mgdl < r.high;
  return mgdl >= r.low && mgdl <= r.high;
}

export const WELL_DONE = "Well done! Your sugar is within your target.";

export function outLine(kind: TargetKind, targets: SugarTargets): string {
  return `Saved. Your target ${kind === "before" ? "before" : "after"} meals is ${rangeInline(targets[kind])}.`;
}

function cleanRange(v: unknown): TargetRange | null {
  const r = v as Partial<TargetRange> | null;
  if (!r || typeof r.high !== "number" || !Number.isFinite(r.high)) return null;
  const low = typeof r.low === "number" && Number.isFinite(r.low) ? r.low : null;
  if (low !== null && low >= r.high) return null;
  return { low, high: r.high, doctor: r.doctor === true };
}

/** What the database or the phone holds, or null when it is not a full answer. */
export function cleanTargets(v: unknown): SugarTargets | null {
  const t = v as { before?: unknown; after?: unknown } | null;
  if (!t || typeof t !== "object") return null;
  const before = cleanRange(t.before);
  const after = cleanRange(t.after);
  return before && after ? { before, after } : null;
}
