"use client";

import { motion } from "framer-motion";

/**
 * The founder's reward2.jpg, redrawn in our own blue and green so it is sharp
 * at any size. The whole chart is what is watched for coming on screen: a line
 * that is still clipped away counts as never seen, and would never draw.
 */
const line = (delay: number, duration: number) => ({
  hidden: { clipPath: "inset(-10% 100% -10% 0%)" },
  show: { clipPath: "inset(-10% 0% -10% 0%)", transition: { delay, duration, ease: "easeInOut" as const } },
});

export default function ConsistencyChart() {
  return (
    <motion.svg
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.4 }}
      viewBox="0 0 640 410"
      role="img"
      aria-label="A chart of progress over time. With consistency the line climbs. With inconsistency it stays flat."
      className="h-auto w-full"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M70 40V330H610" stroke="#fff" strokeWidth="3.5" />
      <motion.path variants={line(0.2, 1.2)} d="M90 310C115 310 115 301 140 301S165 312 190 312S215 298 240 298S265 309 290 309S315 302 340 302S365 312 390 312S415 298 440 298S475 308 505 304" stroke="#fff" strokeWidth="4.5" strokeDasharray="11 12" />
      <motion.path variants={line(0.5, 1.6)} d="M90 288C260 286 410 210 500 84" stroke="#46B85E" strokeWidth="8" />
      <g fill="#fff" fontSize="29" fontWeight="600" fontFamily="inherit">
        <text x="490" y="60" textAnchor="middle">Consistency</text>
        <text x="612" y="266" textAnchor="end">Inconsistency</text>
        <text x="340" y="376" textAnchor="middle">Time</text>
        <text transform="translate(46 185) rotate(-90)" textAnchor="middle">Progress</text>
      </g>
    </motion.svg>
  );
}
