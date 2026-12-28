"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useAccess } from "@/lib/useAccess";
import { trackSite, type Place } from "@/lib/siteEvents";

// The call to action on every public page, said the right way to whoever is reading.
//
// A paying member used to read "Start my 7-day free trial" six times on the home page.
// This is a small client island on purpose: app/page.tsx stays a server component and
// stays pre-rendered, which is what the whole SEO side of the site depends on.

type Props = {
  /** Which button this is, so the admin can see which one people tap. */
  place: Place;
  /** The button's own look, copied from the section it sits in. */
  className: string;
  arrowClassName?: string;
};

export default function TrialCta({
  place,
  className,
  arrowClassName = "h-5 w-5 transition-transform group-hover:translate-x-1",
}: Props) {
  const { access } = useAccess();

  // Signed in and paying, or in the trial: the app is what they want, not an offer.
  // Signed in but the trial is over: the only thing left to do is pay, and /app is
  // where that card lives with their email already on the link.
  const { label, href } =
    access.status === "trial" || access.status === "subscribed"
      ? { label: "Open my app", href: "/app" }
      : access.status === "expired"
        ? // Three tiers now exist at three prices, so the choice happens on the
          // one screen that actually shows them (/app's expired screen) rather
          // than naming a single price here. Still never straight to Paystack:
          // /app stays the single paywall.
          { label: "Choose a plan to continue", href: "/app" }
        : { label: "Sign up for free", href: "/trial" };

  return (
    <Link href={href} className={className} onClick={() => access.status === "anon" && trackSite("signup_click", place)}>
      {label}
      <ArrowRight className={arrowClassName} />
    </Link>
  );
}
