/**
 * The "See Glufloat meals with X" box in the middle of a blog post (founder,
 * 2026-12-17). It gives a reader who came for one food a free next step on that
 * same food: tapping it remembers the food, and /app opens Search on it after
 * sign-up, where the card and "Glufloat meals with X" show.
 *
 * The box IS the post's one call to action in the body (house rule: one, plus
 * the box at the foot). On 2026-12-17 the old "check Glufloat for personalised
 * food guidance" lines and "try it free for 7 days" links were taken out of
 * these 16 posts, so a post here must not get another sign-up line in its text.
 * Left out on purpose: pap, zobo, malt, Indomie, "foods that raise sugar the
 * most" (no matching food on a Glufloat plate), kidney disease (the meals are
 * not yet planned for kidney patients), and mango/dates/banana, tiger nut milk
 * and "why is my sugar high after eating" (keep their own link).
 *
 * Every food here must sit on at least one blue-card plate
 * (platesWithFood), or the reader lands on a card with no meals under it.
 * scripts/blog-meals-test.ts checks that.
 */
export type BlogMealsTarget =
  | { foodId: string; label: string }
  /** A post about the whole day, not one food: its own words, and /app opens on Today. */
  | { title: string; text: string };

export const BLOG_MEALS: Record<string, BlogMealsTarget> = {
  "is-okra-good-for-diabetes-high-blood-pressure-and-kidney-problems": { foodId: "okra-soup", label: "okra soup" },
  "food-for-diabetes-and-high-blood-pressure": { foodId: "fish", label: "fish" },
  "what-is-the-best-food-for-diabetics-in-nigeria": { foodId: "cooked-beans", label: "beans" },
  "food-for-diabetes-and-high-cholesterol": { foodId: "oats", label: "oats" },
  "is-garri-good-for-diabetes": { foodId: "garri-eba", label: "eba" },
  "is-fufu-good-for-diabetes": { foodId: "fufu-akpu", label: "fufu" },
  "is-bread-good-for-diabetes": { foodId: "whole-wheat-bread", label: "wheat bread" },
  "best-soup-for-diabetic-patient-in-nigeria": { foodId: "efo-riro", label: "efo riro" },
  "is-rice-good-for-diabetes": { foodId: "ofada-rice", label: "ofada rice" },
  "can-a-diabetic-eat-yam": { foodId: "boiled-yam", label: "boiled yam" },
  "what-can-a-diabetic-eat-at-night-and-for-breakfast": { foodId: "moi-moi", label: "moi moi" },
  "is-eba-good-for-diabetes": { foodId: "garri-eba", label: "eba" },
  "is-ofada-rice-good-for-diabetes": { foodId: "ofada-rice", label: "ofada rice" },
  "is-plantain-good-for-diabetes": { foodId: "boiled-plantain-unripe", label: "boiled unripe plantain" },
  "can-a-diabetic-eat-beans-every-day": { foodId: "cooked-beans", label: "beans" },
  "best-swallow-for-diabetics-in-nigeria": { foodId: "amala-plantain", label: "plantain amala" },
  "is-moi-moi-good-for-diabetes": { foodId: "moi-moi", label: "moi moi" },
  "diabetic-meal-plan-in-nigeria-chatgpt": {
    title: "See what to eat today, made for your body",
    text: "Breakfast, lunch and dinner, with the right portion size. Free for 7 days. No card needed.",
  },
};

/** Where the food waits between the post and /app (one device, read once). */
export const BLOG_FOOD_KEY = "gf_blog_food";

/**
 * A post may say exactly where the box goes: a line with only this on it, in
 * the post's text (/admin/blog). Put it right after the section the box
 * echoes (what to eat it with, how much). Without it, the box goes at the
 * middle h2. It never shows as text: the page always takes it out.
 */
export const BLOG_MEALS_MARKER = "[[glufloat-meals]]";
const MARKER_P = /<p[^>]*>\[\[glufloat-meals\]\]<\/p>\n?/;

/** The post HTML with any marker paragraph taken out (a post with no box). */
export function stripMealsMarker(html: string): string {
  return html.replace(new RegExp(MARKER_P.source, "g"), "");
}

/** Where the box goes: at the marker if the post has one, else the middle. */
export function splitForMealsBox(html: string): [string, string] | null {
  const m = MARKER_P.exec(html);
  if (m) return [html.slice(0, m.index), stripMealsMarker(html.slice(m.index + m[0].length))];
  return splitAtMiddle(html);
}

/**
 * Split rendered post HTML at the h2 nearest the middle, so the box sits
 * between two sections, never inside one. Fewer than 2 headings: no split.
 */
export function splitAtMiddle(html: string): [string, string] | null {
  const at: number[] = [];
  const re = /<h2[\s>]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) at.push(m.index);
  if (at.length < 2) return null;
  const cut = at[Math.floor(at.length / 2)];
  return [html.slice(0, cut), html.slice(cut)];
}
