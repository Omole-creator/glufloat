"use client";

import { useEffect, useState } from "react";
import { FileHeart } from "lucide-react";

type Ask = { hospitalName: string; share: "yes" | "no" | null };

/**
 * May the patient's hospital copy their Glufloat record into its own hospital
 * records system (emr-schema.sql, #46)? Shown only to a hospital patient whose
 * hospital has that connection switched on (/api/emr/consent).
 *
 *  mode "ask"      on Today, until they answer.
 *  mode "setting"  in My details, once answered, so they can change it.
 *
 * Nothing is shared until they say yes. Chat messages are never shared.
 */
export default function EmrSharePrompt({ mode }: { mode: "ask" | "setting" }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/emr/consent", { cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : { ask: null }))
      .then((d) => live && setAsk((d.ask as Ask | null) ?? null))
      .catch(() => {});
    const again = () =>
      fetch("/api/emr/consent", { cache: "no-store", credentials: "same-origin" })
        .then((r) => (r.ok ? r.json() : { ask: null }))
        .then((d) => live && setAsk((d.ask as Ask | null) ?? null))
        .catch(() => {});
    window.addEventListener("gf-emr-share", again);
    return () => {
      live = false;
      window.removeEventListener("gf-emr-share", again);
    };
  }, []);

  if (!ask) return null;
  if (mode === "ask" && ask.share !== null) return null;
  if (mode === "setting" && ask.share === null) return null;

  async function answer(a: "yes" | "no") {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/emr/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer: a }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError("This did not save. Check your connection and try again.");
      return;
    }
    setAsk((x) => (x ? { ...x, share: a } : x));
    window.dispatchEvent(new Event("gf-emr-share"));
  }

  const name = ask.hospitalName;

  if (mode === "setting") {
    return (
      <div className="rounded-3xl bg-white p-5 shadow-[0_14px_34px_-22px_rgba(12,42,71,0.4)] ring-1 ring-line">
        <p className="font-display text-base font-bold text-ink">Your hospital&apos;s records</p>
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">
          {ask.share === "yes"
            ? `${name} can copy your meals, sugar tests, weight and HbA1c into its own hospital records. Your chat messages are not copied.`
            : `${name} cannot copy your Glufloat record into its own hospital records.`}
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => answer(ask.share === "yes" ? "no" : "yes")}
          className="mt-3 rounded-full border border-line px-4 py-2 text-sm font-bold text-ink hover:bg-mist disabled:opacity-50"
        >
          {ask.share === "yes" ? "Stop sharing" : "Allow sharing"}
        </button>
        {error && <p className="mt-2 text-sm text-verdict-red">{error}</p>}
      </div>
    );
  }

  return (
    <div className="rounded-3xl bg-white p-5 shadow-[0_14px_34px_-22px_rgba(12,42,71,0.4)] ring-1 ring-line">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <FileHeart className="h-5 w-5" strokeWidth={2.2} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-display text-base font-bold text-ink">Can {name} copy your Glufloat record into its own hospital records?</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">
            This is your meals, sugar tests, weight and HbA1c, so your doctor sees them in one place. Your chat messages are not copied. You can stop it any time in My details.
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => answer("yes")}
          className="rounded-full bg-brand px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-deep disabled:opacity-50"
        >
          Yes, copy it
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => answer("no")}
          className="rounded-full border border-line px-4 py-2.5 text-sm font-bold text-ink hover:bg-mist disabled:opacity-50"
        >
          No
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-verdict-red">{error}</p>}
    </div>
  );
}
