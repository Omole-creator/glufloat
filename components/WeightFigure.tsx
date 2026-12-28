import type { Sex } from "@/lib/tdee";
import type { WeightGuess } from "@/lib/weight";

/** Half the body's width for each size, in the 100 x 150 drawing. */
const HALF: Record<WeightGuess, number> = { slim: 13, average: 17, big: 23, very_big: 30 };
const SKIN = "#8a5a3c";
const HAIR = "#1f1712";

/**
 * One drawn person per size, for "I don't know my weight" (founder, 2026-12-28).
 * The same head, height and clothes every time, so only the size changes and
 * nobody has to read a word to choose. Decoration: the label says the size.
 */
export default function WeightFigure({ size, sex }: { size: WeightGuess; sex: Sex }) {
  const w = HALF[size];
  const shoulder = 11 + w * 0.42;
  const arm = 5 + w * 0.17;
  const leg = 5.5 + w * 0.3;
  const face = 9.5 + w * 0.09;
  const hip = w * (sex === "female" ? 1.1 : 1);
  const armPath = (side: 1 | -1) =>
    `M${50 + side * (shoulder - 1)} 43 Q${50 + side * (w + arm + 2)} 60 ${50 + side * (w + arm)} 88`;
  return (
    <svg viewBox="0 0 100 150" className="h-[84px] w-14" aria-hidden>
      {([-1, 1] as const).map((s) => (
        <path key={s} d={armPath(s)} fill="none" stroke={SKIN} strokeWidth={arm} strokeLinecap="round" />
      ))}
      {([-1, 1] as const).map((s) => (
        <g key={s}>
          <rect x={50 + (s === 1 ? 1.2 : -1.2 - leg)} y={92} width={leg} height={50} rx={leg / 2.6} fill={sex === "male" ? "#22364d" : SKIN} />
          <rect x={50 + (s === 1 ? 1 : -2.5 - leg)} y={139} width={leg + 1.5} height={6} rx={3} fill="#14263a" />
        </g>
      ))}
      <rect x={50 - face * 0.42} y={26} width={face * 0.84} height={13} fill={SKIN} />
      {sex === "female" ? (
        <path
          d={`M${50 - shoulder} 38 Q50 43 ${50 + shoulder} 38 Q${50 + w + 1.5} 48 ${50 + w} 68 Q${50 + hip + 3} 88 ${50 + hip + 5} 112 L${50 - hip - 5} 112 Q${50 - hip - 3} 88 ${50 - w} 68 Q${50 - w - 1.5} 48 ${50 - shoulder} 38Z`}
          fill="#1b5faa"
        />
      ) : (
        <>
          <path
            d={`M${50 - shoulder} 38 Q50 42 ${50 + shoulder} 38 Q${50 + w + 2} 50 ${50 + w} 74 L${50 + w * 0.92} 98 L${50 - w * 0.92} 98 L${50 - w} 74 Q${50 - w - 2} 50 ${50 - shoulder} 38Z`}
            fill="#1b5faa"
          />
          <path d="M46 39.5 L50 46 L54 39.5Z" fill={SKIN} />
        </>
      )}
      {sex === "female" && <ellipse cx="50" cy="7.5" rx="6" ry="5" fill={HAIR} />}
      <ellipse cx="50" cy="20" rx={face} ry="11.5" fill={SKIN} />
      <path
        d={`M${50 - face - 0.6} 19 Q${50 - face} 7 50 7 Q${50 + face} 7 ${50 + face + 0.6} 19 Q${50 + face * 0.6} 13 50 13 Q${50 - face * 0.6} 13 ${50 - face - 0.6} 19Z`}
        fill={HAIR}
      />
    </svg>
  );
}
