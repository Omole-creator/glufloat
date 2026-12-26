"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AuthShell from "@/components/auth/AuthShell";
import { ENDED_REASONS, FEEDBACK_MAX, isEndedReason, type EndedReason } from "@/lib/feedback";

const KEY = "gf_tell_us_id";

/**
 * Where the one-tap answers in the "access has ended" email land. The tap is
 * the answer: it saves as the page opens (from the browser, so a mail
 * scanner that only fetches the link saves nothing). Words are optional.
 */
export default function TellUsPage() {
  const [reason, setReason] = useState<EndedReason | null>(null);
  const [saved, setSaved] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");

  const post = useCallback(async (body: { reason?: EndedReason; text?: string }) => {
    let id: string | null = null;
    try {
      id = sessionStorage.getItem(KEY);
    } catch {
      /* storage blocked */
    }
    setErr("");
    const r = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, id }) }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (!j?.ok) {
      setErr(j?.error ?? "This did not send. Please check your internet and try again.");
      return false;
    }
    try {
      if (j.id) sessionStorage.setItem(KEY, j.id);
    } catch {
      /* storage blocked */
    }
    return true;
  }, []);

  const choose = useCallback(
    async (r: EndedReason) => {
      setReason(r);
      setSaved(await post({ reason: r }));
    },
    [post],
  );

  useEffect(() => {
    const why = new URLSearchParams(window.location.search).get("why");
    if (isEndedReason(why)) void choose(why);
  }, [choose]);

  const send = async () => {
    if (!text.trim() || !reason || busy) return;
    setBusy(true);
    setSent(await post({ reason, text }));
    setBusy(false);
  };

  return (
    <AuthShell title={saved ? "Thank you for telling us" : "What is holding you back?"} subtitle={saved && reason ? `Your answer: ${ENDED_REASONS[reason]}.` : "Tap one."}>
      {!saved && (
        <div className="space-y-2.5">
          {(Object.keys(ENDED_REASONS) as EndedReason[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => choose(r)}
              className={`block w-full rounded-2xl border-2 px-4 py-3.5 text-left text-base font-semibold text-ink ${reason === r ? "border-brand" : "border-line hover:border-brand/40"}`}
            >
              {ENDED_REASONS[r]}
            </button>
          ))}
        </div>
      )}
      {saved && !sent && (
        <>
          <label className="block">
            <span className="text-[15px] font-semibold text-ink">Want to tell us more? You do not have to.</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              maxLength={FEEDBACK_MAX}
              className="mt-2 w-full resize-none rounded-2xl border-2 border-line bg-white p-3.5 text-base text-ink outline-none focus:border-brand"
            />
          </label>
          <button
            type="button"
            onClick={send}
            disabled={busy || !text.trim()}
            className="mt-3 w-full rounded-full bg-leaf py-4 text-base font-bold text-white hover:bg-leaf-deep disabled:opacity-50"
          >
            {busy ? "Sending..." : "Send"}
          </button>
        </>
      )}
      {sent && <p role="status" className="text-center text-base text-ink">We have your message. We read every one.</p>}
      {err && <p role="alert" className="mt-3 text-center text-sm font-semibold text-verdict-red">{err}</p>}
      {saved && reason === "payment" && (
        <a href="https://wa.me/2348132097317" target="_blank" rel="noopener noreferrer" className="mt-4 block text-center text-base font-semibold text-brand underline">
          Chat with us on WhatsApp and we will help you pay
        </a>
      )}
      {saved && (
        <Link href="/app" className="mt-4 block text-center text-base font-semibold text-brand underline">
          Go to Glufloat
        </Link>
      )}
    </AuthShell>
  );
}
