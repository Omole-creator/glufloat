"use client";

import { ArrowRight, UtensilsCrossed } from "lucide-react";
import { trackPost } from "@/lib/attribution";
import { trackSite } from "@/lib/siteEvents";
import { useAccess } from "@/lib/useAccess";
import { BLOG_FOOD_KEY, type BlogMealsTarget } from "@/lib/blogMeals";

/**
 * The meals box in the middle of a post. A plain link to /trial, so it works
 * with no JavaScript; the click also remembers the food for /app and counts
 * the click once per device (event cta_mid).
 */
export default function BlogMealsBox({ slug, target }: { slug: string; target: BlogMealsTarget }) {
  const { access } = useAccess();
  const onClick = () => {
    if (access.status === "anon") trackSite("signup_click", "blog-box");
    try {
      if ("foodId" in target) localStorage.setItem(BLOG_FOOD_KEY, target.foodId);
      else localStorage.removeItem(BLOG_FOOD_KEY);
      if (!localStorage.getItem(`gf_ctamid_${slug}`)) {
        localStorage.setItem(`gf_ctamid_${slug}`, "1");
        trackPost(slug, "cta_mid");
      }
    } catch {
      trackPost(slug, "cta_mid");
    }
  };
  return (
    <aside className="my-8 rounded-3xl bg-brand p-5 text-white shadow-[0_24px_60px_-28px_rgba(15,61,117,0.8)] sm:p-6">
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25">
          <UtensilsCrossed className="h-5 w-5" />
        </span>
        <div>
          <p className="font-display text-lg font-bold leading-snug text-white">
            {"title" in target ? target.title : `See Glufloat meals with ${target.label}`}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-white/80">
            {"text" in target
              ? target.text
              : "What to eat it with, and the right portion size. Free for 7 days. No card needed."}
          </p>
        </div>
      </div>
      <a
        href="/trial"
        onClick={onClick}
        className="mt-4 inline-flex items-center gap-2 rounded-full bg-leaf px-5 py-3 text-sm font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5"
      >
        Show me the meals
        <ArrowRight aria-hidden className="h-4 w-4" />
      </a>
    </aside>
  );
}
