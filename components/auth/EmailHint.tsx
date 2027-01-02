"use client";

import { useEffect, useState } from "react";
import { suggestEmail } from "@/lib/emailCheck";

/** "Did you mean ada@gmail.com?" under an email box. One tap fixes it. */
export default function EmailHint({ email, onFix }: { email: string; onFix: (v: string) => void }) {
  const [settled, setSettled] = useState("");
  // Wait until they stop typing, or "gmail.co" on the way to "gmail.com" flashes.
  useEffect(() => {
    const t = setTimeout(() => setSettled(email), 700);
    return () => clearTimeout(t);
  }, [email]);
  const fix = settled === email ? suggestEmail(email) : null;
  if (!fix) return null;
  return (
    <button
      type="button"
      onClick={() => onFix(fix)}
      className="block w-full rounded-2xl [overflow-wrap:anywhere] bg-white px-4 py-2.5 text-left text-sm text-ink ring-1 ring-inset ring-verdict-yellow"
    >
      Did you mean <span className="font-bold text-brand underline underline-offset-2">{fix}</span>? Tap to fix it.
    </button>
  );
}
