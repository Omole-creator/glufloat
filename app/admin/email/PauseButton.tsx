"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function PauseButton({ paused }: { paused: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const flip = async () => {
    setBusy(true);
    setProblem("");
    const res = await fetch("/api/admin/member-emails", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paused: !paused }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setProblem("This did not save. Try again.");
    router.refresh();
  };
  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={flip}
        disabled={busy}
        className={`rounded-full px-5 py-2.5 text-sm font-bold transition-colors disabled:opacity-50 ${
          paused ? "bg-leaf text-white hover:bg-leaf-deep" : "border-2 border-line bg-white text-ink hover:border-brand"
        }`}
      >
        {busy ? "Saving..." : paused ? "Start these emails" : "Pause these emails"}
      </button>
      {problem && <p className="mt-2 text-sm font-semibold text-verdict-red">{problem}</p>}
    </div>
  );
}
