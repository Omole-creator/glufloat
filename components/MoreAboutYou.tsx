"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Pill } from "lucide-react";
import { PERSONALIZATION_CHANGED, readPersonalizationProfile } from "@/lib/personalizationProfile";
import { detailsMissing } from "@/lib/detailsDone";
import { INTAKE_CHANGED, recentChecks } from "@/lib/history";
import { targetsAsked, useSugarTargets } from "@/lib/sugarTargetsStore";

const KEY = "gf_more_about_you";
const WAIT_DAYS = 7;
/** Asked this many times, then left to My details. */
const MAX_ASKS = 3;

function snoozed(): boolean {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { count: number; at: number } | null;
    return !!v && (v.count >= MAX_ASKS || Date.now() - v.at < WAIT_DAYS * 86_400_000);
  } catch {
    return false;
  }
}

/**
 * The medicine and swallow questions, asked after the first saved meal instead
 * of before the first one shown (founder, 2026-12-29: My details is five
 * questions now). They stay in My details the whole time, under "More about
 * you"; this only points at them. Never beside the sugar target question.
 */
export default function MoreAboutYou({ personalize, onAnswer }: { personalize: boolean; onAnswer: () => void }) {
  const [due, setDue] = useState(false);
  const { targets, ready } = useSugarTargets();

  useEffect(() => {
    let live = true;
    const check = async () => {
      if (snoozed()) return setDue(false);
      const p = await readPersonalizationProfile();
      const ask = p.medDosesPerDay === null && !detailsMissing(p, personalize) && (await recentChecks(1)).length > 0;
      if (live) setDue(ask);
    };
    void check();
    window.addEventListener(INTAKE_CHANGED, check);
    window.addEventListener(PERSONALIZATION_CHANGED, check);
    return () => {
      live = false;
      window.removeEventListener(INTAKE_CHANGED, check);
      window.removeEventListener(PERSONALIZATION_CHANGED, check);
    };
  }, [personalize]);

  if (!due || !ready || (!targets && !targetsAsked())) return null;

  const later = () => {
    try {
      const was = JSON.parse(localStorage.getItem(KEY) ?? "null") as { count: number } | null;
      localStorage.setItem(KEY, JSON.stringify({ count: (was?.count ?? 0) + 1, at: Date.now() }));
    } catch {
      /* hides for this visit */
    }
    setDue(false);
  };

  return (
    <section aria-label="More about you" className="rounded-3xl bg-white p-5 shadow-[0_14px_34px_-22px_rgba(12,42,71,0.4)] ring-1 ring-line">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <Pill className="h-5 w-5" strokeWidth={2.2} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-display text-base font-bold text-ink">Do you take diabetes medicine?</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">
            Tell us when you take it. Your meals will then remind you to take it before or after eating.
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onAnswer}
          className="flex items-center justify-center gap-1.5 rounded-full bg-brand px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-deep"
        >
          Answer now <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
        <button type="button" onClick={later} className="rounded-full border border-line px-4 py-2.5 text-sm font-bold text-ink hover:bg-mist">
          Ask me later
        </button>
      </div>
    </section>
  );
}
