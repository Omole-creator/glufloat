"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const WORDS = ["Breakfast", "Lunch", "Dinner"];
const HOLD_MS = 2200;

/**
 * The hero headline (founder, 2026-12-23): "Pick Your Favourite Breakfast,
 * Lunch, and Dinner, Tailored to Your Diabetes", with the three meals flipping
 * one after the other in ONE place, on its own line, like a flip board. The
 * box is always as wide as the longest word, so nothing on the page moves.
 *
 * Screen readers and Google read the whole sentence once; the moving copy is
 * hidden from them. With reduced motion on, all three words stand still.
 */
export default function FlipHeadline() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setI((n) => (n + 1) % WORDS.length), HOLD_MS);
    return () => clearInterval(t);
  }, [reduce]);

  return (
    <>
      <span className="sr-only">Pick Your Favourite Breakfast, Lunch, and Dinner, Tailored to Your Diabetes</span>
      <span aria-hidden>
        <span className="block">Pick Your Favourite</span>
        {reduce ? (
          <span className="block">Breakfast, Lunch, and Dinner,</span>
        ) : (
          <span className="my-2 block [perspective:700px]">
            <span className="relative inline-grid overflow-hidden rounded-2xl bg-white/15 px-5 pb-[0.14em] pt-[0.06em] ring-1 ring-inset ring-white/25">
              <span className="invisible col-start-1 row-start-1">{WORDS[0]}</span>
              <AnimatePresence initial={false}>
                <motion.span
                  key={WORDS[i]}
                  className="col-start-1 row-start-1 text-center [backface-visibility:hidden]"
                  initial={{ rotateX: 90, y: "45%", opacity: 0 }}
                  animate={{ rotateX: 0, y: "0%", opacity: 1 }}
                  exit={{ rotateX: -90, y: "-45%", opacity: 0 }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                >
                  {WORDS[i]}
                </motion.span>
              </AnimatePresence>
            </span>
          </span>
        )}
        <span className="block">Tailored to Your Diabetes</span>
      </span>
    </>
  );
}
