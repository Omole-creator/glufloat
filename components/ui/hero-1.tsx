"use client";

import { motion, type Variants } from "framer-motion";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { ArrowRight, Check } from "lucide-react";

/**
 * The landing hero: ONE solid brand colour, not a faint wash on white.
 *
 * The canvas is deep brand blue (--blue-deep to --blue) with white type, and
 * GREEN is spent on one thing only: the button you are meant to press. That is
 * the whole reason it reads as ours. The reference this was built from painted
 * two big clip-path gradient blobs on white; both are gone on purpose, and so is
 * its own <header> — the shared components/Navbar.tsx carries the navigation,
 * the auth state and the sign-out swap, and two navigation bars on one page
 * would fight.
 *
 * Typography follows the reference: the body font (Inter), semibold, tight
 * tracking, balanced. Inter is already loaded as --font-body, so nothing extra
 * is downloaded and every other heading on the site keeps Geist.
 */

interface AnnouncementBanner {
  text: string;
  icon?: ReactNode;
}

interface CallToAction {
  text: string;
  href: string;
  variant: "primary" | "secondary";
}

export interface HeroLandingProps {
  /** Plain words, or a ready-made headline (components/home/FlipHeadline.tsx). */
  title: ReactNode;
  description: string;
  announcementBanner?: AnnouncementBanner;
  callToActions?: CallToAction[];
  /**
   * A ready-made button, used instead of `callToActions` when the label depends on
   * who is reading (see components/TrialCta.tsx). It has to arrive already rendered:
   * app/page.tsx is a server component and cannot hand a client component across.
   */
  ctaSlot?: ReactNode;
  /** The small print under the buttons. */
  /** Short lines under the button, each with a green check (like a checklist). */
  reassurance?: string[];
  /** The product picture (the looping demo device). */
  media?: ReactNode;
  titleSize?: "small" | "medium" | "large";
  className?: string;
  /**
   * A quiet looping video behind everything (founder, 2026-12-05). It sits
   * under a strong blue wash, so it reads as movement and warmth, never as
   * something to watch, and the white text stays easy to read. Muted, no
   * sound track at all. Paused for anyone who asks their phone for less
   * motion or to save data; the still frame (`poster`) shows instead.
   */
  backgroundVideo?: { src: string; poster: string };
}

const TITLE_SIZE = {
  small: "text-2xl sm:text-3xl md:text-4xl",
  medium: "text-3xl sm:text-4xl md:text-5xl",
  large: "text-4xl sm:text-5xl md:text-6xl",
} as const;

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.14, delayChildren: 0.05 } },
};

const item: Variants = {
  hidden: { opacity: 0, y: 24 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] },
  },
};

export function HeroLanding({
  title,
  description,
  announcementBanner,
  callToActions,
  ctaSlot,
  reassurance,
  media,
  titleSize = "large",
  className,
  backgroundVideo,
}: HeroLandingProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (reduce || saveData) {
      v.pause();
      v.removeAttribute("autoplay");
    } else {
      void v.play().catch(() => {
        /* autoplay refused: the still frame stays */
      });
    }
  }, []);

  return (
    <section
      className={`relative isolate overflow-hidden bg-gradient-to-b from-[#0d3568] via-[#14538f] to-[#1b5faa] pb-20 pt-28 sm:pt-32 ${
        className || ""
      }`}
    >
      {backgroundVideo && (
        <>
          <video
            ref={videoRef}
            src={backgroundVideo.src}
            poster={backgroundVideo.poster}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            // Fades out before the bottom, so the hero ends in the same solid
            // blue as the food strip under it (no seam).
            aria-hidden
            tabIndex={-1}
            className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover [mask-image:linear-gradient(to_bottom,black_45%,transparent_85%)]"
          />
          {/* The blue wash: brand blue over the video, strongest where the
              words are, so the film is only a faint warmth behind them. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-[#0d3568]/[0.82] via-[#14538f]/[0.72] to-[#1b5faa]/[0.94]"
          />
        </>
      )}
      {/* Light, not colour: two soft white glows and a fine dot grid, so the
          blue has depth without a second hue muddying it. */}
      <div
        className="dots-light pointer-events-none absolute inset-x-0 top-0 h-96 opacity-50"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-32 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -left-24 top-56 h-80 w-80 rounded-full bg-leaf-bright/15 blur-3xl"
        aria-hidden
      />
      <div className="grain pointer-events-none absolute inset-0" aria-hidden />

      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="relative mx-auto flex max-w-4xl flex-col items-center px-4 text-center sm:px-6"
      >
        {announcementBanner && (
          <motion.div
            variants={item}
            className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-medium text-white/90 ring-1 ring-inset ring-white/25 backdrop-blur"
          >
            {announcementBanner.icon}
            {announcementBanner.text}
          </motion.div>
        )}

        <motion.h1
          variants={item}
          className={`mt-6 text-balance font-sans font-semibold leading-[1.08] tracking-tight text-white [text-shadow:0_2px_18px_rgba(6,26,50,0.55)] ${TITLE_SIZE[titleSize]}`}
        >
          {title}
        </motion.h1>

        <motion.p
          variants={item}
          className="mt-6 max-w-2xl text-pretty text-base leading-relaxed text-white/90 [text-shadow:0_1px_12px_rgba(6,26,50,0.7)] sm:text-lg"
        >
          {description}
        </motion.p>

        {(ctaSlot || (callToActions && callToActions.length > 0)) && (
          <motion.div
            variants={item}
            className="mt-9 flex w-full max-w-2xl flex-row items-center justify-center gap-2.5 sm:gap-5"
          >
            {ctaSlot}
            {callToActions?.map((cta) =>
              cta.variant === "primary" ? (
                <Link
                  key={cta.text}
                  href={cta.href}
                  className="group inline-flex items-center gap-2 rounded-full bg-leaf px-8 py-4 text-base font-bold text-white shadow-[0_16px_34px_-12px_rgba(70,184,94,0.85)] transition-all hover:-translate-y-1 hover:bg-leaf-deep hover:shadow-[0_22px_44px_-12px_rgba(70,184,94,0.95)]"
                >
                  {cta.text}
                  <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </Link>
              ) : (
                <Link
                  key={cta.text}
                  href={cta.href}
                  className="group inline-flex items-center gap-1.5 text-base font-semibold text-white/85 transition-colors hover:text-white"
                >
                  {cta.text}
                  <span
                    aria-hidden
                    className="transition-transform group-hover:translate-x-1"
                  >
                    &rarr;
                  </span>
                </Link>
              ),
            )}
          </motion.div>
        )}

        {/* One row on a phone (founder, 2026-10-16), a short stacked list from
            sm up. If a very small phone has no room, it wraps, centred. */}
        {reassurance && (
          <motion.ul
            variants={item}
            className="-mx-3 mt-5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-2 sm:mx-0 sm:mt-6 sm:flex-col sm:items-start sm:gap-y-2 sm:text-left"
          >
            {reassurance.map((r) => (
              <li key={r} className="flex items-center gap-1 whitespace-nowrap text-[12px] font-semibold text-white/95 [text-shadow:0_1px_8px_rgba(6,26,50,0.7)] sm:gap-2.5 sm:text-[15px]">
                {/* A plain green tick on a phone, so all three fit on one row;
                    the round green badge from sm up. */}
                <Check className="h-3.5 w-3.5 shrink-0 text-leaf-bright sm:hidden" strokeWidth={3.5} aria-hidden />
                <span className="hidden h-5 w-5 shrink-0 items-center justify-center rounded-full bg-leaf text-white sm:flex">
                  <Check className="h-3 w-3" strokeWidth={3.5} aria-hidden />
                </span>
                {r}
              </li>
            ))}
          </motion.ul>
        )}

        {media && (
          <motion.div variants={item} className="relative mt-14 w-full max-w-2xl">
            <div
              className="pointer-events-none absolute -inset-8 -z-10 rounded-full bg-white/10 blur-3xl"
              aria-hidden
            />
            {media}
          </motion.div>
        )}
      </motion.div>
    </section>
  );
}

export type { AnnouncementBanner, CallToAction };
