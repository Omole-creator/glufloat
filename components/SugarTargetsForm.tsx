"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { STANDARD, parseTarget, type SugarTargets, type TargetKind } from "@/lib/sugarTargets";
import { saveTargets, useSugarTargets } from "@/lib/sugarTargetsStore";
import { showToast } from "./Toast";

type Choice = "standard" | "doctor" | null;

const QUESTION: Record<TargetKind, { title: string; help?: string; label: string; other: string; hint: string }> = {
  before: {
    title: "What is your target blood sugar level before meals?",
    label: "80 to 130 mg/dL",
    other: "4.4 to 7.2 mmol/L",
    hint: "80-130 or 4.4-7.2",
  },
  after: {
    title: "What is your target blood sugar level after meals?",
    help: "Measured 1 to 2 hours after you start eating.",
    label: "Below 180 mg/dL",
    other: "10 mmol/L",
    hint: "100-180 or 5.6-10",
  },
};

/**
 * "Set Your Blood Sugar Targets" (founder's wording, 2026-12-23). Shown by
 * itself right after My details is saved, once on Today to somebody who filled
 * My details in earlier, and any time from "More". Nothing is picked for them.
 *
 * One numbered question at a time (founder, 2026-12-23: the first version,
 * both questions on one long card, was "very poorly designed" and "too long").
 * The whole card fits a phone screen above the bottom menu; keep it that way.
 */
export default function SugarTargetsForm({ onDone, onSkip }: { onDone?: () => void; onSkip?: () => void }) {
  const { targets, ready } = useSugarTargets();
  const [choice, setChoice] = useState<Record<TargetKind, Choice>>({ before: null, after: null });
  const [typed, setTyped] = useState<Record<TargetKind, string>>({ before: "", after: "" });
  const [problem, setProblem] = useState<Partial<Record<TargetKind | "save", string>>>({});
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<TargetKind>("before");

  // Coming back to change it: their last answer is already picked.
  useEffect(() => {
    if (!targets) return;
    const back = (k: TargetKind) => {
      const r = targets[k];
      return !r.doctor ? "" : r.low === null ? `${r.high}` : `${r.low}-${r.high}`;
    };
    setChoice({ before: targets.before.doctor ? "doctor" : "standard", after: targets.after.doctor ? "doctor" : "standard" });
    setTyped({ before: back("before"), after: back("after") });
  }, [targets]);

  if (!ready) return null;

  /** This question's answer, or null after saying what is missing. */
  const answer = (k: TargetKind): SugarTargets[TargetKind] | null => {
    if (choice[k] === "standard") return STANDARD[k];
    const r = choice[k] === "doctor" ? parseTarget(typed[k], k) : null;
    if (r?.ok) return { low: r.low, high: r.high, doctor: true };
    setProblem({ [k]: r ? r.problem : "Pick one of the two." });
    return null;
  };

  const next = () => {
    if (answer("before")) setStep("after");
  };

  const save = async () => {
    const after = answer("after");
    const before = answer("before");
    if (!before) return setStep("before");
    if (!after) return;
    setBusy(true);
    const ok = await saveTargets({ before, after });
    setBusy(false);
    if (!ok) return setProblem({ save: "This did not save. Check your internet and try again." });
    showToast("Saved");
    onDone?.();
  };

  const k = step;
  const q = QUESTION[k];
  const no = k === "before" ? 1 : 2;
  const parsed = choice[k] === "doctor" && typed[k].trim() ? parseTarget(typed[k], k) : null;

  const option = (value: "standard" | "doctor", title: React.ReactNode, sub: string) => {
    const on = choice[k] === value;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        onClick={() => {
          setChoice((c) => ({ ...c, [k]: value }));
          setProblem({});
        }}
        className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left ring-inset transition-all ${
          on ? "bg-brand/[0.07] ring-2 ring-brand" : "bg-mist ring-1 ring-line hover:ring-brand/40"
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold leading-snug text-ink">{title}</span>
          <span className="block text-xs text-ink-soft">{sub}</span>
        </span>
        <span
          aria-hidden
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${on ? "bg-brand" : "bg-white ring-1 ring-inset ring-line"}`}
        >
          {on && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3.5} />}
        </span>
      </button>
    );
  };

  return (
    <section
      id="sugar-targets"
      aria-label="Blood sugar targets"
      className="relative scroll-mt-28 rounded-[28px] bg-white p-5 shadow-[0_18px_44px_-24px_rgba(12,42,71,0.5)] ring-1 ring-line"
    >
      {onSkip && (
        <button
          type="button"
          onClick={onSkip}
          aria-label="Not now"
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-mist hover:text-ink"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      )}
      <h2 className="pr-8 font-display text-[17px] font-bold leading-tight text-ink">Set Your Blood Sugar Targets</h2>
      <p className="mt-1 text-xs leading-relaxed text-ink-soft">Select the target that applies to you. You can change it anytime.</p>
      <div className="mt-3 flex gap-1.5" aria-hidden>
        <span className="h-1 flex-1 rounded-full bg-brand" />
        <span className={`h-1 flex-1 rounded-full transition-colors ${no === 2 ? "bg-brand" : "bg-line"}`} />
      </div>

      <div key={k} className="step-in mt-4" role="radiogroup" aria-labelledby="target-question">
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand font-display text-base font-bold text-white">
            {no}
          </span>
          <div className="pt-0.5">
            <h3 id="target-question" className="font-display text-base font-semibold leading-snug text-ink">
              {q.title}
            </h3>
            {q.help && <p className="mt-0.5 text-xs text-ink-soft">{q.help}</p>}
          </div>
        </div>
        <div className="mt-3 space-y-2">
          {option(
            "standard",
            <>
              {q.label} <span className="whitespace-nowrap text-xs font-semibold text-ink-soft">({q.other})</span>
            </>,
            "Recommended target for most adults with diabetes",
          )}
          {option("doctor", "My doctor gave me a different target", "I'll enter my doctor's recommended range.")}
        </div>
        {choice[k] === "doctor" && (
          <div className="step-in mt-3">
            <label htmlFor="target-range" className="block text-sm font-semibold text-ink">
              Enter your doctor&apos;s target range
            </label>
            <input
              id="target-range"
              value={typed[k]}
              onChange={(e) => {
                setTyped((t) => ({ ...t, [k]: e.target.value }));
                setProblem({});
              }}
              placeholder={q.hint}
              autoComplete="off"
              className="mt-1.5 w-full rounded-2xl border-2 border-line bg-white px-4 py-2.5 text-lg font-semibold text-ink outline-none transition-colors placeholder:font-normal placeholder:text-ink-soft/50 focus:border-brand"
            />
            {parsed?.ok && <p className="mt-1.5 text-sm text-ink-soft">{parsed.echo}</p>}
          </div>
        )}
        {(problem[k] || problem.save) && (
          <p className="mt-2 text-sm font-semibold text-verdict-red">{problem[k] ?? problem.save}</p>
        )}
      </div>

      <div className="mt-4 flex gap-2">
        {no === 2 && (
          <button
            type="button"
            onClick={() => {
              setProblem({});
              setStep("before");
            }}
            className="flex items-center gap-1.5 rounded-full bg-mist px-5 py-3 text-sm font-semibold text-ink ring-1 ring-inset ring-line transition-colors hover:ring-brand/40"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
        )}
        <button
          type="button"
          onClick={no === 1 ? next : save}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-leaf px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-leaf-deep disabled:opacity-50"
        >
          {no === 1 ? (
            <>
              Next <ArrowRight className="h-4 w-4" />
            </>
          ) : busy ? (
            "Saving..."
          ) : (
            "Save my targets"
          )}
        </button>
      </div>
      {no === 2 && <p className="mt-3 text-center text-xs text-ink-soft">Please confirm your targets with your doctor.</p>}
    </section>
  );
}
