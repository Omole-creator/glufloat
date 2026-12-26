"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { currentUser } from "@/lib/authUser";

const KEY = "glufloat_feedback_v1";
const DELAY_MS = 2 * 60 * 1000; // show once, two minutes into the visit
// Founder, 2026-12-17: not in the first days. Ask only once somebody has had
// Glufloat for 10 days (was 14 until 2026-12-24), so they have something real to tell us.
const MIN_ACCOUNT_AGE_MS = 10 * 24 * 60 * 60 * 1000;

/**
 * A gentle one-time feedback ask. It appears two minutes into a visit, and only
 * once the account is at least 10 days old (counted from sign-up).
 * "Send" saves it to Admin > Feedback (/api/feedback). Until 2026-12-26 it
 * opened the person's email app, so anyone without one could not send at all.
 */
export default function FeedbackPopup() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    try {
      if (localStorage.getItem(KEY)) return; // already sent or dismissed
    } catch {
      return;
    }
    let t: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    currentUser().then((u) => {
      const since = u?.created_at ? new Date(u.created_at).getTime() : NaN;
      if (gone || !Number.isFinite(since) || Date.now() - since < MIN_ACCOUNT_AGE_MS) return;
      t = setTimeout(() => setOpen(true), DELAY_MS);
    });
    return () => {
      gone = true;
      if (t) clearTimeout(t);
    };
  }, []);

  if (!open) return null;

  const remember = (status: "sent" | "dismissed") => {
    try {
      localStorage.setItem(KEY, status);
    } catch {
      /* ignore */
    }
  };
  const close = () => {
    if (!sent) remember("dismissed");
    setOpen(false);
  };

  const send = async () => {
    if (busy) return;
    if (!text.trim()) return setErr("Please type your feedback first.");
    setBusy(true);
    setErr("");
    const r = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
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
            {sent ? "Thank you" : "Leave us a feedback"}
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
            : "Tell us what is good, or what we can fix. It helps us make it better for you."}
        </p>
        {!sent && (<>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          aria-label="Your feedback"
          rows={3}
          placeholder="Type your feedback here..."
          className="mt-3 w-full resize-none rounded-xl border border-white/20 bg-white/10 p-3 text-sm text-white outline-none transition-colors placeholder:text-white/50 focus:border-white/50"
        />
        <div className="mt-3 flex gap-2">
          <button
            onClick={send}
            disabled={busy}
            className="flex-1 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-brand-deep shadow-sm transition-transform hover:-translate-y-0.5"
          >
            {busy ? "Sending..." : "Send feedback"}
          </button>
          <button
            onClick={close}
            className="rounded-full px-4 py-2.5 text-sm font-semibold text-white/60 transition-colors hover:text-white"
          >
            No thanks
          </button>
        </div>
        {err && <p role="alert" className="mt-2.5 text-center text-sm font-semibold text-white">{err}</p>}
        </>)}
      </div>
    </div>
  );
}
