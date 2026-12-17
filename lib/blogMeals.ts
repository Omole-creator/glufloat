/**
 * The "See Glufloat meals with X" box in the middle of a blog post (founder,
 * 2026-12-17). It gives a reader who came for one food a free next step on that
 * same food: tapping it remembers the food, and /app opens Search on it after
 * sign-up, where the card and "Glufloat meals with X" show.
 *
 * Only on posts with NO sign-up link already in the body: the house rule is one
 * call to action in the body at most (plus the box at the foot). Posts left out
 * on purpose: pap, zobo, malt, Indomie, "foods that raise sugar the most" (no
 * matching food on a Glufloat plate), and kidney disease (the meals are not yet
 * planned for kidney patients). If a post gains an in-body link, remove it here.
 *
 * Every food here must sit on at least one blue-card plate
 * (platesWithFood), or the reader lands on a card with no meals under it.
 * scripts/blog-meals-test.ts checks that.
 */
export type BlogMealsTarget = { foodId: string; label: string };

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
};

/** Where the food waits between the post and /app (one device, read once). */
export const BLOG_FOOD_KEY = "gf_blog_food";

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
