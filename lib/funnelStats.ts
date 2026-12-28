import { PLACES, SIGNUP_ERRORS } from "./siteEvents";

/**
 * Two funnels for Admin > Dashboard (founder, 2026-12-28): signing up, and
 * filling in My details. Every number is people, never taps. Pure.
 * Test: npx tsx scripts/funnel-stats-test.ts
 */
export interface SiteRow {
  event: string;
  place: string;
  visitor: string;
  created_at: string;
}

export function signupFunnel(all: SiteRow[], inPeriod: (iso: string) => boolean) {
  const rows = all.filter((r) => inPeriod(r.created_at));
  const who = (event: string, place?: string) =>
    new Set(rows.filter((r) => r.event === event && (place === undefined || r.place === place)).map((r) => r.visitor));
  const done = who("signup_done");
  const opened = who("signup_open");
  const clicked = who("signup_click");
  const left = (s: Set<string>) => [...s].filter((v) => !done.has(v)).length;
  const list = (event: string, labels: Record<string, string>) =>
    Object.entries(labels)
      .map(([k, label]) => ({ label, value: who(event, k).size }))
      .filter((r) => r.value > 0)
      .sort((a, b) => b.value - a.value);
  return {
    home: who("home_open").size,
    clicked: clicked.size,
    clickedNoAccount: left(clicked),
    opened: opened.size,
    openedNoAccount: left(opened),
    started: who("signup_start").size,
    tried: who("signup_try").size,
    done: done.size,
    /** Opened the hospital or dietitian side of the page: not lost patients. */
    professionals: who("signup_tab").size,
    places: list("signup_click", PLACES),
    errors: list("signup_error", SIGNUP_ERRORS),
  };
}

/** The My details questions in the order they are asked. */
export const DETAIL_STEPS = [
  ["conditions", "Health conditions"],
  ["nuts", "Nut allergy"],
  ["medDoses", "How often they take medicine"],
  ["medTimes", "When they take it"],
  ["medRelation", "Before or after eating"],
  ["medTypes", "Which medicine"],
  ["swallows", "Swallows they eat"],
  ["goals", "Goals"],
  ["activity", "How active"],
  ["sex", "Male or female"],
  ["body", "Age, height and weight"],
] as const;

export interface UseRow {
  event: string;
  user_id: string | null;
  created_at: string;
}

/** Of people who first saw the questions in the period: who saved, and where the rest stopped. */
export function detailsFunnel(all: UseRow[], inPeriod: (iso: string) => boolean) {
  const seen = new Map<string, { first: string; steps: Set<string>; saved: boolean }>();
  for (const r of all) {
    if (!r.user_id || !r.event.startsWith("details_")) continue;
    const p = seen.get(r.user_id) ?? { first: r.created_at, steps: new Set<string>(), saved: false };
    if (r.created_at < p.first) p.first = r.created_at;
    if (r.event === "details_saved") p.saved = true;
    else p.steps.add(r.event.slice("details_".length));
    seen.set(r.user_id, p);
  }
  const people = [...seen.values()].filter((p) => p.steps.size > 0 && inPeriod(p.first));
  const stopped = new Map<string, number>();
  for (const p of people) {
    if (p.saved) continue;
    const last = [...DETAIL_STEPS].reverse().find(([k]) => p.steps.has(k));
    if (last) stopped.set(last[0], (stopped.get(last[0]) ?? 0) + 1);
  }
  const saved = people.filter((p) => p.saved).length;
  return {
    opened: people.length,
    saved,
    left: people.length - saved,
    stoppedAt: DETAIL_STEPS.map(([k, label]) => ({ label, value: stopped.get(k) ?? 0 })).filter((r) => r.value > 0),
  };
}
