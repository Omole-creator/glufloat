"use client";

import { Zap } from "lucide-react";
import { useTodaysCalories } from "@/lib/useTodaysCalories";

/**
 * Calories left today, under the meal card. Shows only once My details is
 * filled in and the plan allows it (`show`). The "This month" tile was removed
 * on 2026-12-24 (founder): the progress screen replaces it.
 */
export default function DashboardSnapshot({ show }: { show: boolean }) {
  const { target: calTarget, remaining: calRemaining, overPlan } = useTodaysCalories(show);

  const hasCalories = calTarget != null && calRemaining != null;

  if (!hasCalories) return null;

  const tiles: {
    key: string;
    icon: typeof Zap;
    tone: "blue";
    eyebrow: string;
    percent: number;
    ringLabel: string;
    value: string;
    unit: string;
  }[] = [];

  if (hasCalories) {
    // After a bigger meal earlier today the meals left keep their normal size
    // (co-founder dietitian, 2026-10-23), so the tile shows what is still
    // planned, which agrees with the meal card, and never an "over" number.
    const done = overPlan && calRemaining === 0;
    const eatenShare = done
      ? 100
      : calTarget! > 0
        ? Math.max(0, ((calTarget! - calRemaining!) / calTarget!) * 100)
        : 0;
    tiles.push({
      key: "calories",
      icon: Zap,
      tone: "blue",
      eyebrow: done ? "Calories today" : overPlan ? "Still planned" : "Calories left today",
      percent: eatenShare,
      ringLabel: `${Math.round(eatenShare)}%`,
      value: done ? "Done" : `${calRemaining}`,
      unit: done ? "for today" : "kcal",
    });
  }

  const TONE = {
    blue: { chip: "bg-brand/10 text-brand ring-brand/15" },
  } as const;

  return (
    <div className="grid gap-3">
      {tiles.map((t) => {
        const Icon = t.icon;
        const tone = TONE[t.tone];
        return (
          <div
            key={t.key}
            className="min-w-0 rounded-3xl bg-white p-4 shadow-[0_10px_34px_-18px_rgba(12,42,71,0.3)] ring-1 ring-ink/[0.05]"
          >
            <div className="flex items-center gap-2">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${tone.chip}`}>
                <Icon className="h-3.5 w-3.5" strokeWidth={2.4} />
              </span>
              <p className="truncate text-[11px] font-bold uppercase tracking-wide text-ink-soft sm:text-xs">
                {t.eyebrow}
              </p>
            </div>
            <p className="mt-3 min-w-0 font-display leading-none text-ink">
              <span className="text-3xl font-bold sm:text-4xl">{t.value}</span>{" "}
              <span className="text-sm font-semibold text-ink-soft">{t.unit}</span>
            </p>
            {/* A bar, not a ring (2026-10-25): a "0%" in a circle next to the
                number read as a second, different number. */}
            <div className="mt-3 flex items-center gap-2.5">
              <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-mist">
                <span
                  className="block h-full rounded-full bg-gradient-to-r from-brand to-leaf transition-[width] duration-700"
                  style={{ width: `${Number.isFinite(t.percent) ? Math.max(0, Math.min(100, t.percent)) : 0}%` }}
                />
              </span>
              <span className="shrink-0 text-xs font-bold text-ink-soft">{t.ringLabel}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
