"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

/**
 * The 7 meal plans ChatGPT gave to the same question, each lifting out its
 * own rice size and filling a cup with it (scripts/chatgpt-video.mjs, from the
 * real pictures).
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
    <div className="relative pt-14 lg:pt-0">
      <video
        ref={ref}
        src="/video/chatgpt-plans-cups.mp4"
        poster="/video/chatgpt-plans-cups-poster.jpg"
        width={900}
        height={800}
        muted
        loop
        playsInline
        preload="none"
        role="img"
        aria-label="Seven meal plans ChatGPT gave to the same question. The rice in them is three-quarters of a cup, half a cup, half a cup, half a cup, one full cup, half a cup, and three-quarters of a cup."
        // The edges fade, so no line shows where the video meets the card.
        className="aspect-[9/8] h-auto w-full bg-[#E8F1FC] [mask-image:linear-gradient(to_bottom,transparent,#000_4%,#000_96%,transparent)] lg:[mask-composite:intersect] lg:[mask-image:linear-gradient(to_bottom,transparent,#000_4%,#000_96%,transparent),linear-gradient(to_right,transparent,#000_16%)]"
      />
      <div className="absolute right-3 top-3">
        <button
          type="button"
          onClick={() => setWant((p) => !p)}
          aria-label={want ? "Stop the video" : "Play the video"}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-deep shadow-sm ring-1 ring-ink/[0.08] transition-colors hover:text-brand"
        >
          {want ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
        </button>
      </div>
    </div>
  );
}
