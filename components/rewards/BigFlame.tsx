/** The two shapes, also drawn on the picture people share (lib/streakPicture.ts). */
export const FLAME_OUTER = "M62 3C67 34 108 54 108 97A48 50 0 0 1 12 97C12 74 25 63 31 45C37 55 43 60 48 61C44 39 49 18 62 3Z";
export const FLAME_INNER = "M61 72C65 86 83 95 83 116A23 25 0 0 1 37 116C37 98 56 89 61 72Z";

/** The streak flame. Orange because everybody reads that as fire; pale until the first day. */
export default function BigFlame({ lit, className = "" }: { lit: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 120 150" className={className} aria-hidden>
      <defs>
        <linearGradient id="gf-flame" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lit ? "#ff6a1f" : "#ffffff"} stopOpacity={lit ? 1 : 0.35} />
          <stop offset="1" stopColor={lit ? "#ffab2e" : "#ffffff"} stopOpacity={lit ? 1 : 0.35} />
        </linearGradient>
      </defs>
      <path d={FLAME_OUTER} fill="url(#gf-flame)" />
      <path d={FLAME_INNER} fill={lit ? "#ffe48a" : "rgba(255,255,255,0.4)"} />
    </svg>
  );
}
