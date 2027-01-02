"use client";

import { useEffect, useState } from "react";
import type { AwardKind, BoardRow } from "./points";
import { INTAKE_CHANGED } from "./history";
import { READINGS_CHANGED } from "./glucoseLog";
import { ACTIVITY } from "./usage";

/**
 * Points in the browser (rules: lib/points.ts, server: /api/rewards). One copy
 * for the whole page. `on` is false until the rewards are switched on in Admin,
 * and then every screen here shows exactly what it showed before.
 */
export interface RewardClaim {
  id: string;
  kind: "cash" | "first_place";
  prize: "cash" | "meter" | "free_month";
  period: string;
  status: "waiting" | "paid" | "refused";
  reason: string | null;
  choice: "meter" | "strips" | null;
}
export interface Rewards {
  blocked: boolean;
  prizes: boolean;
  total: number;
  level: number;
  levelPoints: number;
  round: { startDay: string; restartDay: string; points: number; by: Record<AwardKind, number>; reachedAt: string | null } | null;
  week: { days: { day: string; active: boolean }[]; active: number; tests: number; done: boolean } | null;
  mealsToday: number;
  activeToday: boolean;
  streak: number;
  /** Days missed in the last 7 without ending the streak. */
  streakMissed?: number;
  friends: number;
  board?: BoardRow[] | null;
  hidden?: boolean;
  claims?: RewardClaim[];
  hasBank?: boolean;
  /** Their saved account, number hidden but for the last 4. */
  bank?: { bankName: string | null; accountShown: string | null; accountName: string | null } | null;
}

export type WellDone = { kind: "goal" | "level" | "week" | "day"; gained: number; now: Rewards };
export const WELL_DONE = "glufloat:well-done";
/** Points gained with nothing bigger to celebrate. */
export const POINTS_GAINED = "glufloat:points-gained";

const ON_KEY = "gf_rewards_on";
const DAY_KEY = "gf_well_done_day";
let data: Rewards | null = null;
let on = false;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
let turn = 0;

export async function loadRewards(light = false): Promise<void> {
  const mine = ++turn;
  const res = await fetch(`/api/rewards${light ? "?light=1" : ""}`, { cache: "no-store" }).catch(() => null);
  if (!res?.ok) return; // offline or busy: keep what is on screen
  const j = (await res.json().catch(() => null)) as ({ ready: boolean } & Rewards) | null;
  if (!j || mine !== turn) return;
  on = j.ready;
  try {
    if (on) localStorage.setItem(ON_KEY, "1");
    else localStorage.removeItem(ON_KEY);
  } catch {
    /* private mode: the bar settles once the answer is back */
  }
  if (!on) {
    data = null;
    return tell();
  }
  const before = data;
  data = { ...before, ...j };
  tell();
  if (before && data.total > before.total) celebrate(before, data);
}

function celebrate(before: Rewards, now: Rewards): void {
  const gained = now.total - before.total;
  let first = false;
  try {
    const today = new Date().toDateString();
    first = localStorage.getItem(DAY_KEY) !== today;
    localStorage.setItem(DAY_KEY, today);
  } catch {
    /* no storage: the small message only */
  }
  const sameRound = before.round?.startDay === now.round?.startDay;
  const kind: WellDone["kind"] | null =
    now.round?.reachedAt && !(sameRound && before.round?.reachedAt)
      ? "goal"
      : now.level > before.level
        ? "level"
        : (now.round?.by.week ?? 0) > (sameRound ? (before.round?.by.week ?? 0) : 0)
          ? "week"
          : first
            ? "day"
            : null;
  if (kind) window.dispatchEvent(new CustomEvent<WellDone>(WELL_DONE, { detail: { kind, gained, now } }));
  else window.dispatchEvent(new CustomEvent<number>(POINTS_GAINED, { detail: gained }));
}

/** Mount once, where a signed-in person is on /app. Reads the points and keeps them fresh. */
export function useRewardsSync(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    void loadRewards();
    let t: ReturnType<typeof setTimeout>;
    const saved = () => {
      if (!on) return;
      clearTimeout(t);
      t = setTimeout(() => void loadRewards(true), 400); // a meal and its test saved together are one check
    };
    const tapped = () => {
      if (data && !data.activeToday) saved();
    };
    window.addEventListener(INTAKE_CHANGED, saved);
    window.addEventListener(READINGS_CHANGED, saved);
    window.addEventListener(ACTIVITY, tapped);
    return () => {
      clearTimeout(t);
      window.removeEventListener(INTAKE_CHANGED, saved);
      window.removeEventListener(READINGS_CHANGED, saved);
      window.removeEventListener(ACTIVITY, tapped);
    };
  }, [enabled]);
}

/** `on` is remembered on the phone, so the bottom bar does not change shape as the page opens. */
export function useRewards(): { on: boolean; data: Rewards | null } {
  const [, redraw] = useState(0);
  useEffect(() => {
    const f = () => redraw((n) => n + 1);
    subs.add(f);
    try {
      if (!on && !data && localStorage.getItem(ON_KEY)) {
        on = true;
        f();
      }
    } catch {
      /* no storage */
    }
    return () => void subs.delete(f);
  }, []);
  return { on, data };
}
