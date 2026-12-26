"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function FeedbackActions({ id, done, who }: { id: string; done: boolean; who: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const call = async (method: "PATCH" | "DELETE") => {
    if (method === "DELETE" && !window.confirm("Delete this message for good?")) return;
    setBusy(true);
    const r = await fetch("/api/admin/feedback", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, done: !done }) }).catch(() => null);
    setBusy(false);
    if (r?.ok) router.refresh();
    else setErr("This did not save. Please try again.");
  };
  const b = "rounded-lg border border-[#e3e9f1] px-3 py-1.5 text-xs font-bold disabled:opacity-50";
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy} onClick={() => call("PATCH")} aria-label={`${done ? "Mark as not done" : "Mark as done"}: ${who}`} className={`${b} text-ink hover:bg-mist`}>
        {done ? "Mark as not done" : "Mark as done"}
      </button>
      <button type="button" disabled={busy} onClick={() => call("DELETE")} aria-label={`Delete the message from ${who}`} className={`${b} text-verdict-red hover:bg-verdict-red/5`}>
        Delete
      </button>
      {err && <span className="text-xs font-semibold text-verdict-red">{err}</span>}
    </div>
  );
}
