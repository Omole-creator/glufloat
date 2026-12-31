import { currentMeal, localDayKey, type NamedMeal } from "./mealtime";

/**
 * Points, levels and streaks (founder, 2026-12-24). Every rule is his:
 *
 *   a saved meal      8, breakfast, lunch and dinner once each a day
 *                     (the extras card and snacks earn nothing)
 *   a sugar test     10, up to 3 a week, whatever the number says
 *   an active week   25, active on any 5 of its 7 days, given on the 5th day
 *   a friend         20, no limit: joined by the person's link and saved a
 *                     meal within 72 hours of signing up (founder, 2026-12-29:
 *                     a tap on View details no longer counts)
 *
 * (The prize went from ₦20,000 to ₦10,000 and a friend from 6 points to 10 on
 * 2026-12-28, and to 20 on 2026-12-29, before any friend had joined. A perfect
 * month alone is 940, so 1,000 always needs friends: 3 with nothing missed.)
 *
 * 1,000 points inside a person's own 30 days wins the cash. Their 30 days
 * start on the first day they do anything here, like a data plan, and end 30
 * days later; the next thing they do starts a new 30 days from 0. Levels count
 * every point ever, 300 a level, and never go down.
 *
 * Nothing is stored: it is all worked out from the saved meals, tests, taps and
 * friends, on the server (lib/rewardsServer.ts), so no phone can write its own
 * score. Pure. Test: npx tsx scripts/points-test.ts
 */
export const POINTS = { meal: 8, test: 10, week: 25, friend: 20 } as const;
export const GOAL_POINTS = 1000;
export const REWARD_NAIRA = 10_000;
export const LEVEL_POINTS = 300;
export const ROUND_DAYS = 30;
export const TESTS_A_WEEK = 3;
export const ACTIVE_DAYS_A_WEEK = 5;
export const FRIEND_HOURS = 72;
/** The leaderboard shows once this many people have points in the month. */
export const BOARD_MIN_PEOPLE = 10;
/** 30 days hold four full weeks; the last 2 days belong to no week. */
const WEEKS = 4;

export interface PointsInput {
  /** Saved meals. `hasMeal` is false for a row holding only extras (nuts, fruit). */
  meals: { at: string; meal: NamedMeal | null; hasMeal: boolean }[];
  tests: { at: string }[];
  /** "View details" and "Try another meal". */
  taps: { at: string }[];
  /** When each invited friend qualified. */
  friends: { at: string }[];
}

export type AwardKind = "meal" | "test" | "week" | "friend";
export interface Award {
  at: string;
  day: string;
  kind: AwardKind;
  points: number;
}

export interface Round {
  startDay: string;
  /** The day a new 30 days can begin. */
  restartDay: string;
  points: number;
  by: Record<AwardKind, number>;
  /** When it passed 1,000, or null. */
  reachedAt: string | null;
}

export interface PointsState {
  total: number;
  level: number;
  /** When the highest level was reached, or null at level 0. */
  levelAt: string | null;
  /** Points inside the current level, out of LEVEL_POINTS. */
  levelPoints: number;
  /** The round running today, or null (nothing done yet, or the last one ended). */
  round: Round | null;
  rounds: Round[];
  /** The 7 days of this week; null on the last 2 days of a round. */
  week: { days: { day: string; active: boolean }[]; active: number; tests: number; done: boolean } | null;
  mealsToday: number;
  activeToday: boolean;
  streak: number;
  /** Nothing done today, and the flame goes out at midnight if it stays that way. */
  streakEndsTonight: boolean;
  /** Days already missed in the last 7, all forgiven so far (0 to 2). */
  streakMissed: number;
  /** Points per calendar month, YYYY-MM, for the leaderboard. */
  months: Record<string, number>;
}

const DAY_MS = 86_400_000;
const num = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS);
export const addDays = (day: string, n: number) => new Date((num(day) + n) * DAY_MS).toISOString().slice(0, 10);

export const levelFor = (total: number) => Math.floor(total / LEVEL_POINTS);

/** When a friend qualifies: their first saved meal, if inside 72 hours of joining. */
export function friendQualifiedAt(joinedAt: string, mealTimes: string[]): string | null {
  const joined = Date.parse(joinedAt);
  const first = mealTimes
    .map((t) => Date.parse(t))
    .filter((t) => t >= joined)
    .sort((a, b) => a - b)[0];
  if (first === undefined || first - joined > FRIEND_HOURS * 3_600_000) return null;
  return new Date(first).toISOString();
}

/**
 * The flame: active days in a row, forgiving the same way a week is. It goes
 * out only when 3 days are missed inside any 7, so one bad network day never
 * ends it. Today counts once something is done, and is never "missed" yet.
 */
export const streakDays = (active: Set<string>, today: string): number => streakRun(active, today).count;

/** The flame, and how many of the last 7 days were missed without ending it. */
export function streakRun(active: Set<string>, today: string): { count: number; missed: number } {
  if (active.size === 0) return { count: 0, missed: 0 };
  const now = num(today);
  const first = Math.min(...[...active].map(num));
  let count = 0;
  let missed: number[] = [];
  for (let d = first; d <= now; d++) {
    if (active.has(addDays("1970-01-01", d))) {
      count += 1;
      continue;
    }
    if (d === now || count === 0) continue;
    missed = missed.filter((m) => d - m < 7);
    missed.push(d);
    if (missed.length >= 3) {
      count = 0;
      missed = [];
    }
  }
  return { count, missed: missed.filter((m) => now - m < 7).length };
}

/** True only on the 3rd missed day of any 7: one or two missed days are forgiven. */
export function endsTonight(active: Set<string>, today: string): boolean {
  const { count, missed } = streakRun(active, today);
  return !active.has(today) && count > 0 && missed >= 2;
}

export function pointsState(input: PointsInput, now: Date = new Date()): PointsState {
  type Ev = { at: string; ms: number; day: string; kind: "meal" | "test" | "tap" | "friend"; slot?: NamedMeal };
  const ev = (at: string, kind: Ev["kind"], slot?: NamedMeal): Ev => ({ at, ms: Date.parse(at), day: localDayKey(new Date(at)), kind, slot });
  const events: Ev[] = [
    ...input.meals.filter((m) => m.hasMeal).map((m) => ev(m.at, "meal", m.meal ?? currentMeal(new Date(m.at)))),
    ...input.tests.map((t) => ev(t.at, "test")),
    ...input.taps.map((t) => ev(t.at, "tap")),
    ...input.friends.map((f) => ev(f.at, "friend")),
  ]
    .filter((e) => Number.isFinite(e.ms) && e.ms <= now.getTime())
    .sort((a, b) => a.ms - b.ms);

  const today = localDayKey(now);
  const rounds: Round[] = [];
  const awards: Award[] = [];
  const activeDays = new Set<string>();
  const slots = new Set<string>();
  // Per round and week: active days and paid tests.
  let weekActive: Set<string>[] = [];
  let weekTests: number[] = [];
  let sum = 0;
  let levelAt: string | null = null;

  const give = (e: Ev, kind: AwardKind) => {
    const r = rounds[rounds.length - 1];
    const points = POINTS[kind];
    awards.push({ at: e.at, day: e.day, kind, points });
    if (levelFor(sum + points) > levelFor(sum)) levelAt = e.at;
    sum += points;
    r.points += points;
    r.by[kind] += points;
    if (r.points >= GOAL_POINTS && !r.reachedAt) r.reachedAt = e.at;
  };

  for (const e of events) {
    let r = rounds[rounds.length - 1];
    if (!r || e.day >= r.restartDay) {
      r = {
        startDay: e.day,
        restartDay: addDays(e.day, ROUND_DAYS),
        points: 0,
        by: { meal: 0, test: 0, week: 0, friend: 0 },
        reachedAt: null,
      };
      rounds.push(r);
      weekActive = Array.from({ length: WEEKS }, () => new Set<string>());
      weekTests = Array(WEEKS).fill(0);
    }
    const w = Math.floor((num(e.day) - num(r.startDay)) / 7);

    if (e.kind === "friend") {
      give(e, "friend");
      continue;
    }
    if (e.kind === "meal" && !slots.has(`${e.day}:${e.slot}`)) {
      slots.add(`${e.day}:${e.slot}`);
      give(e, "meal");
    }
    if (e.kind === "test" && w < WEEKS && weekTests[w] < TESTS_A_WEEK) {
      weekTests[w] += 1;
      give(e, "test");
    }
    // Any of the three makes the day an active one, once.
    activeDays.add(e.day);
    if (w < WEEKS && !weekActive[w].has(e.day)) {
      weekActive[w].add(e.day);
      if (weekActive[w].size === ACTIVE_DAYS_A_WEEK) give(e, "week");
    }
  }

  const total = awards.reduce((n, a) => n + a.points, 0);
  const months: Record<string, number> = {};
  for (const a of awards) months[a.day.slice(0, 7)] = (months[a.day.slice(0, 7)] ?? 0) + a.points;

  const last = rounds[rounds.length - 1];
  const round = last && today < last.restartDay ? last : null;
  let week: PointsState["week"] = null;
  const w = round ? Math.floor((num(today) - num(round.startDay)) / 7) : 0;
  if (w < WEEKS) {
    // Before anything is done, the week that would start today.
    const from = addDays(round ? round.startDay : today, w * 7);
    const active = round ? weekActive[w] : new Set<string>();
    week = {
      days: Array.from({ length: 7 }, (_, i) => ({ day: addDays(from, i), active: active.has(addDays(from, i)) })),
      active: active.size,
      tests: round ? weekTests[w] : 0,
      done: active.size >= ACTIVE_DAYS_A_WEEK,
    };
  }

  return {
    total,
    level: levelFor(total),
    levelAt,
    levelPoints: total % LEVEL_POINTS,
    round,
    rounds,
    week,
    mealsToday: (["breakfast", "lunch", "dinner"] as const).filter((s) => slots.has(`${today}:${s}`)).length,
    activeToday: activeDays.has(today),
    streak: streakDays(activeDays, today),
    streakMissed: streakRun(activeDays, today).missed,
    streakEndsTonight: endsTonight(activeDays, today),
    months,
  };
}

/**
 * The line under the streak (founder, 2026-12-27). It used to say "Open a meal
 * today to keep your streak" every day, as if one missed day ended it.
 */
export function streakLine(s: { streak: number; activeToday: boolean; streakMissed?: number }): string {
  if (s.activeToday) return "Today is counted. Well done!";
  if (!s.streak) return "Open a meal to start your streak.";
  const missed = s.streakMissed ?? 0;
  if (missed >= 2) return "Open a meal today to keep your streak.";
  if (missed === 1) return "Missed a day? Your streak is safe. It only ends if you miss 3 days in 7.";
  return `Open a meal today to make it ${s.streak + 1} days.`;
}

/** "Fa...": the first two letters of the first name, or "Someone". */
export function boardName(name: string | null | undefined, hidden: boolean): string {
  const first = (name ?? "").trim().split(/\s+/)[0]?.replace(/[^\p{L}]/gu, "") ?? "";
  if (hidden || first.length < 2) return "Someone";
  return `${first[0].toUpperCase()}${first[1].toLowerCase()}...`;
}

export interface BoardPerson {
  userId: string;
  name: string | null;
  hidden: boolean;
  points: number;
}
export interface BoardRow {
  place: number;
  name: string;
  points: number;
  me: boolean;
}

/** The top 3 and the person's own place, or null while fewer than 10 have points. */
export function boardFor(people: BoardPerson[], userId: string): BoardRow[] | null {
  const list = people.filter((p) => p.points > 0).sort((a, b) => b.points - a.points || (a.userId < b.userId ? -1 : 1));
  if (list.length < BOARD_MIN_PEOPLE) return null;
  // Equal points share a place, so a tie never looks like one beat the other.
  const rows = list.map((p) => ({
    place: list.findIndex((q) => q.points === p.points) + 1,
    name: p.userId === userId ? "You" : boardName(p.name, p.hidden),
    points: p.points,
    me: p.userId === userId,
  }));
  const mine = rows.findIndex((r) => r.me);
  return mine > 2 ? [...rows.slice(0, 3), rows[mine]] : rows.slice(0, 3);
}

/** First place in a finished month: everyone on the highest score, if it is 1,000 or more. */
export function firstPlaces(people: { userId: string; points: number }[]): string[] {
  const top = Math.max(0, ...people.map((p) => p.points));
  return top >= GOAL_POINTS ? people.filter((p) => p.points === top).map((p) => p.userId) : [];
}

export interface ReviewInput {
  meals: { at: string }[];
  tests: { at: string; mgdl: number }[];
  /** Days each qualified friend used Glufloat on. */
  friendDays: number[];
}

/** What Glufloat should look at before paying. Facts, never an accusation. */
export function reviewFlags(x: ReviewInput): string[] {
  const out: string[] = [];
  const counts = new Map<number, number>();
  for (const t of x.tests) counts.set(t.mgdl, (counts.get(t.mgdl) ?? 0) + 1);
  const [value, times] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
  if (times >= 4) out.push(`The same sugar number (${value} mg/dL) was saved ${times} times.`);
  const close = (rows: { at: string }[], mins: number) => {
    const t = rows.map((r) => Date.parse(r.at)).sort((a, b) => a - b);
    return t.filter((v, i) => i > 0 && v - t[i - 1] < mins * 60_000).length;
  };
  const quickTests = close(x.tests, 10);
  if (quickTests > 0) out.push(`${quickTests} sugar ${quickTests === 1 ? "test was" : "tests were"} saved within 10 minutes of another.`);
  const quickMeals = close(x.meals, 10);
  if (quickMeals >= 5) out.push(`${quickMeals} meals were saved within 10 minutes of another.`);
  const once = x.friendDays.filter((d) => d <= 1).length;
  if (once > 0) out.push(`${once} of ${x.friendDays.length} friends used Glufloat on one day only.`);
  return out;
}
