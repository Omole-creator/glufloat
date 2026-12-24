"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

/**
 * The 7 meal plans ChatGPT gave to the same question, each zooming in on its
 * own rice size (made by scripts/chatgpt-video.mjs from the real pictures).
 * Silent. It is only downloaded and played once it is on screen, and stays a
 * still picture under "reduce motion" or data saver until the person starts it.
 */
export default function ChatGptVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [want, setWant] = useState(true);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData || window.matchMedia("(prefers-reduced-motion: reduce)").matches) setWant(false);
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.35 });
    io.observe(v);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (want && seen) void v.play().catch(() => setWant(false));
    else v.pause();
  }, [want, seen]);

  return (
    <div>
      <video
        ref={ref}
        src="/video/chatgpt-seven-plans.mp4"
        poster="/video/chatgpt-seven-plans-poster.jpg"
        width={720}
        height={720}
        muted
        loop
        playsInline
        preload="none"
        role="img"
        aria-label="Seven meal plans ChatGPT gave to the same question. The rice in them is three-quarters of a cup, half a cup, half a cup, half a cup, one full cup, half a cup, and three-quarters of a cup."
        className="aspect-square h-auto w-full rounded-[28px] bg-[#124A8C] shadow-[0_30px_70px_-34px_rgba(11,46,92,0.7)]"
      />
      <div className="mt-4 flex justify-center">
        <button
          type="button"
          onClick={() => setWant((p) => !p)}
          className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-brand-deep shadow-sm ring-1 ring-ink/[0.08] transition-colors hover:bg-brand/[0.05]"
        >
          {want ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
          {want ? "Stop the video" : "Play the video"}
        </button>
      </div>
    </div>
  );
}
