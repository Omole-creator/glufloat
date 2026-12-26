"use client";

import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";
import { myShareLink, streakCaption, streakPicture } from "@/lib/streakPicture";
import { trackUsage } from "@/lib/usage";
import { showToast } from "../Toast";

/**
 * Share the streak as a picture (founder, 2026-12-26): a full button on the
 * "Well done" screen, a small icon on the streak card.
 *
 * The picture is made as soon as the button appears, not on the tap: an iPhone
 * refuses to open its share menu if anything slow happens after the tap.
 */
export default function ShareStreak({ streak, look }: { streak: number; look: "button" | "icon" }) {
  const [ready, setReady] = useState<{ file: File; text: string } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const link = await myShareLink();
        const file = await streakPicture(streak, link);
        if (live) setReady({ file, text: streakCaption(streak, link) });
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => void (live = false);
  }, [streak]);

  const share = async () => {
    if (!ready) return;
    const what: ShareData = { files: [ready.file], text: ready.text };
    if (navigator.canShare?.(what)) {
      try {
        await navigator.share(what);
        void trackUsage("streak_shared");
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // they closed the menu
      }
    }
    // A computer, or a browser with no share menu: give them the picture.
    const url = URL.createObjectURL(ready.file);
    const a = document.createElement("a");
    a.href = url;
    a.download = ready.file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    void trackUsage("streak_shared");
    showToast("Picture saved. You can post it anywhere.");
  };

  if (failed) return null;
  if (look === "icon")
    return (
      <button
        type="button"
        onClick={share}
        disabled={!ready}
        aria-label="Share this streak"
        className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30 disabled:opacity-50"
      >
        <Share2 className="h-5 w-5" aria-hidden />
      </button>
    );
  return (
    <button
      type="button"
      onClick={share}
      disabled={!ready}
      className="flex w-full items-center justify-center gap-2 rounded-full bg-white/20 py-3.5 text-base font-bold text-white hover:bg-white/30 disabled:opacity-60"
    >
      <Share2 className="h-5 w-5" aria-hidden />
      Share my streak
    </button>
  );
}
