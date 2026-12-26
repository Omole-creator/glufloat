"use client";

import { useEffect } from "react";

const ATTACH_TRIED = "gf_invite_attach_tried";

/**
 * The quiet half of "invite a friend" (and of a rep's patient link): the first
 * time a NEW member opens /app, ask the server to tie their account to whoever
 * invited them (the inviter lives in an httpOnly cookie set by /i/<code>).
 * Once a browser session. It used to live inside the invite card on Today;
 * the card moved to "More" (2026-12-02), and this must still run on every
 * first open, so it is its own hook.
 */
let attaching: Promise<void> | null = null;
export function attachInviteOnce(): Promise<void> {
  return (attaching ??= (async () => {
    try {
      if (sessionStorage.getItem(ATTACH_TRIED)) return;
      sessionStorage.setItem(ATTACH_TRIED, "1");
    } catch {
      /* storage blocked: still try once */
    }
    await fetch("/api/referral", { method: "POST" }).catch(() => {
      /* offline: try again next visit */
    });
  })());
}

export function useInviteAttach(enabled: boolean): void {
  useEffect(() => {
    if (enabled) void attachInviteOnce();
  }, [enabled]);
}
