"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { currentUser } from "@/lib/authUser";
import { takeTurn } from "@/lib/popupTurn";
import { PAID_NOTHING, PAID_QUESTION } from "@/lib/feedback";

const KEY = "glufloat_feedback_v1";
const PAID_KEY = "gf_paid_asked"; // the after-payment question, closed or answered on this phone
const PAID_DELAY_MS = 3000;
const DELAY_MS = 2 * 60 * 1000; // show once, two minutes into the visit
// Founder, 2026-12-17: not in the first days. Ask only once somebody has had
// Glufloat for 10 days (was 14 until 2026-12-24), so they have something real to tell us.
const MIN_ACCOUNT_AGE_MS = 10 * 24 * 60 * 60 * 1000;

/**
 * A gentle one-time feedback ask. It appears two minutes into a visit, and only
 * once the account is at least 10 days old (counted from sign-up).
 * Somebody who has just paid is asked "What nearly stopped you from paying?"
 * instead, once, a few seconds after they come back to the app. Never both in
 * one visit, and never on the payment page.
 *
 * "Send" saves it to Admin > Feedback (/api/feedback). Until 2026-12-26 it
 * opened the person's email app, so anyone without one could not send at all.
 */
export default function FeedbackPopup({ paying = false }: { paying?: boolean }) {
  const [paid, setPaid] = useState(false);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let seen = false;
    let askedPaid = false;
    try {
      seen = !!localStorage.getItem(KEY); // already sent or dismissed
      askedPaid = !!localStorage.getItem(PAID_KEY);
    } catch {
      return;
    }
    let t: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    (async () => {
      if (paying && !askedPaid) {
        const j = await fetch("/api/feedback")
          .then((r) => r.json())
          .catch(() => null);
        if (gone) return;
        if (j?.askPaid) {
          t = setTimeout(() => {
            if (!takeTurn("feedback")) return; // asked on another visit
            setPaid(true);
            setOpen(true);
          }, PAID_DELAY_MS);
          return;
        }
      }
      if (seen) return;
      const u = await currentUser();
      const since = u?.created_at ? new Date(u.created_at).getTime() : NaN;
      if (gone || !Number.isFinite(since) || Date.now() - since < MIN_ACCOUNT_AGE_MS) return;
      t = setTimeout(() => {
        if (takeTurn("feedback")) setOpen(true);
      }, DELAY_MS);
    })();
    return () => {
      gone = true;
      if (t) clearTimeout(t);
    };
  }, [paying]);

  if (!open) return null;

  const remember = (status: "sent" | "dismissed") => {
    try {
      localStorage.setItem(paid ? PAID_KEY : KEY, status);
    } catch {
      /* ignore */
    }
  };
  const close = () => {
    if (!sent) remember("dismissed");
    setOpen(false);
  };

  const send = async (words = text) => {
    if (busy) return;
    if (!words.trim()) return setErr(paid ? "Please type your answer first." : "Please type your feedback first.");
    setBusy(true);
    setErr("");
    const r = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: words, about: paid ? "paid" : undefined }),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    setBusy(false);
    if (!j?.ok) return setErr(j?.error ?? "This did not send. Please check your internet and try again.");
    remember("sent");
    setSent(true);
  };

  return (
    <div className="verdict-pop fixed inset-x-0 bottom-0 z-[90] flex justify-center p-4 sm:bottom-5">
      <div className="w-full max-w-sm rounded-[1.5rem] bg-gradient-to-b from-brand-deep to-ink p-5 text-left text-white shadow-[0_36px_80px_-24px_rgba(15,61,117,0.85)] ring-1 ring-white/15">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-white">
            {sent ? "Thank you" : paid ? PAID_QUESTION : "Leave us a feedback"}
          </h3>
          <button
            onClick={close}
            aria-label="Close"
            className="text-white/50 transition-colors hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-white/70">
          {sent
            ? "We have your message. We read every one."
            : paid
              ? "Thank you for subscribing. Your answer helps us make it easier for the next person."
              : "Tell us what is good, or what we can fix. It helps us make it better for you."}
        </p>
        {!sent && (<>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          aria-label={paid ? "Your answer" : "Your feedback"}
          rows={3}
          placeholder={paid ? "Type your answer here..." : "Type your feedback here..."}
          className="mt-3 w-full resize-none rounded-xl border border-white/20 bg-white/10 p-3 text-sm text-white outline-none transition-colors placeholder:text-white/50 focus:border-white/50"
        />
        <div className="mt-3 flex gap-2">
          <button
            onClick={() => send()}
            disabled={busy}
            className="flex-1 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-brand-deep shadow-sm transition-transform hover:-translate-y-0.5"
          >
            {busy ? "Sending..." : paid ? "Send" : "Send feedback"}
          </button>
          <button
            onClick={paid ? () => send(PAID_NOTHING) : close}
            disabled={busy}
            className="rounded-full px-4 py-2.5 text-sm font-semibold text-white/60 transition-colors hover:text-white"
          >
            {paid ? PAID_NOTHING : "No thanks"}
          </button>
        </div>
        {err && <p role="alert" className="mt-2.5 text-center text-sm font-semibold text-white">{err}</p>}
        </>)}
      </div>
    </div>
  );
}
