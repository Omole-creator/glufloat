"use client";

import { useEffect } from "react";

/** Keeps the inviter on this phone and counts the open once. Renders nothing. */
export default function InviteVisit({ code }: { code: string }) {
  useEffect(() => {
    void fetch("/api/invite/visit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => {});
  }, [code]);
  return null;
}
