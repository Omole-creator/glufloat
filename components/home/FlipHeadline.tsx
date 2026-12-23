"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const WORDS = ["Breakfast", "Lunch", "Dinner"];
const HOLD_MS = 2200;

/**
 * The hero headline (founder, 2026-12-23): "Pick Your Favourite Breakfast,
 * Lunch, and Dinner, Tailored to Your Diabetes", with the three meals flipping
 * one after the other in ONE solid green box, always as wide as the longest
 * word, so nothing on the page moves.
 *
 * Always exactly TWO lines, on every screen (founder): the text size follows
 * the screen's width (6.6vw, at most 3.5rem), which is what makes the first
 * line fit a 320px phone. Longer words need a smaller number: re-measure.
 *
 * Screen readers and Google read the whole sentence once; the moving copy is
 * hidden from them. With reduced motion on, the word changes without flipping.
 */
export default function FlipHeadline() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % WORDS.length), HOLD_MS);
    return () => clearInterval(t);
  }, []);

  return (
    <>
      <span className="sr-only">Pick Your Favourite Breakfast, Lunch, and Dinner, Tailored to Your Diabetes</span>
      <span aria-hidden className="block whitespace-nowrap text-[min(6.6vw,3.5rem)] leading-tight">
        <span className="flex items-center justify-center gap-[0.25em]">
          Pick Your Favourite
          <span className="relative inline-grid overflow-hidden rounded-[0.22em] bg-leaf px-[0.22em] pb-[0.08em] pt-[0.03em] [perspective:700px]">
            <span className="invisible col-start-1 row-start-1">{WORDS[0]}</span>
            <AnimatePresence initial={false}>
              <motion.span
                key={WORDS[i]}
                className="col-start-1 row-start-1 text-center [backface-visibility:hidden]"
                initial={reduce ? false : { rotateX: 90, y: "45%", opacity: 0 }}
                animate={{ rotateX: 0, y: "0%", opacity: 1 }}
                exit={reduce ? { opacity: 0 } : { rotateX: -90, y: "-45%", opacity: 0 }}
                transition={{ duration: reduce ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }}
              >
                {WORDS[i]}
              </motion.span>
            </AnimatePresence>
          </span>
        </span>
        <span className="mt-[0.15em] block">Tailored to Your Diabetes</span>
      </span>
    </>
  );
}
