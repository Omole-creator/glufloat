"use client";

import { useEffect, useState } from "react";
import { Droplet, Pencil, Target } from "lucide-react";
import { formatIn, type Reading } from "@/lib/glucose";
import { READINGS_CHANGED, recentReadings } from "@/lib/glucoseLog";
import { rangeInline } from "@/lib/sugarTargets";
import { useSugarTargets } from "@/lib/sugarTargetsStore";
import { localDayKey } from "@/lib/mealtime";
import LogReading from "./LogReading";
import LogHbA1c from "./LogHbA1c";
import ReadingNudge from "./ReadingNudge";

function ago(iso: string): string {
  const days = Math.round((Date.parse(localDayKey()) - Date.parse(localDayKey(new Date(iso)))) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

/**
 * The sugar card on Today, all green (founder, 2026-12-23). It replaced the
 * white "I tested my sugar" section. Their own targets are always in view, so
 * the card itself prompts a test, with the last test under them and one white
 * button. The HbA1c link stays at the foot. No number here is ever graded.
 */
export default function SugarCard({ onSetTargets, onOpenReport }: { onSetTargets: () => void; onOpenReport: () => void }) {
  const { targets, ready } = useSugarTargets();
  const [last, setLast] = useState<Reading | null | undefined>(undefined);

  useEffect(() => {
    const load = () => void recentReadings().then((r) => setLast(r[0] ?? null));
    load();
    window.addEventListener(READINGS_CHANGED, load);
    return () => window.removeEventListener(READINGS_CHANGED, load);
  }, []);

  return (
    <section
      id="log-reading"
      aria-label="Sugar tests"
      className="relative scroll-mt-24 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#2f8a42] to-[#256f35] p-5 text-white shadow-[0_20px_46px_-24px_rgba(37,111,53,0.9)]"
    >
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
        <Droplet className="h-4 w-4" aria-hidden /> Your blood sugar target
      </p>

      {targets ? (
        <>
          <dl className="mt-4 grid gap-2 sm:grid-cols-2">
            {(["before", "after"] as const).map((k) => (
              <div key={k} className="rounded-2xl bg-white/15 px-4 py-3 ring-1 ring-inset ring-white/20">
                <dt className="text-xs font-semibold">Your target {k} meals</dt>
                <dd className="mt-0.5 font-display text-base font-bold leading-snug first-letter:uppercase">
                  {rangeInline(targets[k])}
                </dd>
              </div>
            ))}
          </dl>
          <button
            type="button"
            onClick={onSetTargets}
            className="mt-2 inline-flex items-center gap-1.5 py-1 text-xs font-bold underline decoration-white/50 underline-offset-4 hover:decoration-white"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden /> Change my targets
          </button>
        </>
      ) : (
        ready && (
          <button
            type="button"
            onClick={onSetTargets}
            className="mt-4 flex w-full items-center gap-2 rounded-2xl bg-white/15 px-4 py-3 text-left text-sm font-bold ring-1 ring-inset ring-white/25 transition-colors hover:bg-white/25"
          >
            <Target className="h-4 w-4 shrink-0" aria-hidden /> Set your blood sugar targets
          </button>
        )
      )}

      {last !== undefined && (
        <p className="mt-2 text-sm">
          {last ? (
            <>
              Last test: <strong>{formatIn(last.mgdl, last.unit)}</strong>, {ago(last.takenAt)}
            </>
          ) : (
            "You have not tested yet."
          )}
        </p>
      )}

      <div className="mt-4 space-y-3">
        <LogReading />
        <div className="empty:hidden">
          <ReadingNudge plain onOpenReport={onOpenReport} />
        </div>
        <LogHbA1c link />
      </div>
    </section>
  );
}
