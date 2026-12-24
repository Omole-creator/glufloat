/** The streak flame, with the number of days inside it. Grey-blue until the first active day. */
export default function BigFlame({ days, className = "" }: { days: number; className?: string }) {
  const lit = days > 0;
  const size = days > 99 ? 27 : days > 9 ? 36 : 42;
  return (
    <svg viewBox="0 0 120 150" className={className} aria-hidden>
      <defs>
        <linearGradient id="gf-flame" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lit ? "#ff5a1f" : "#8fb0d6"} />
          <stop offset="1" stopColor={lit ? "#ffa51f" : "#6f95c4"} />
        </linearGradient>
      </defs>
      <path
        d="M62 3C67 34 108 54 108 97A48 50 0 0 1 12 97C12 74 25 63 31 45C37 55 43 60 48 61C44 39 49 18 62 3Z"
        fill="url(#gf-flame)"
      />
      <path d="M61 60C66 75 89 86 89 111A29 30 0 0 1 31 111C31 91 54 80 61 60Z" fill={lit ? "#ffe27a" : "#d5e3f4"} />
      <text x="60" y={118 + size / 6} textAnchor="middle" fontSize={size} fontWeight="800" fill={lit ? "#7a2e00" : "#0f3d75"} style={{ fontFamily: "var(--font-display)" }}>
        {days}
      </text>
    </svg>
  );
}
