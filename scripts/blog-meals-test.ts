// npx tsx scripts/blog-meals-test.ts
import { BLOG_MEALS, splitAtMiddle, splitForMealsBox, stripMealsMarker } from "../lib/blogMeals";
import { renderMarkdown } from "../lib/markdown";
import { getFood } from "../lib/search";
import { platesWithFood } from "../lib/nextMeal";
let fail = 0;
const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log("FAIL", m); } else console.log("ok  ", m); };
for (const [slug, t] of Object.entries(BLOG_MEALS)) {
  if ("title" in t) {
    ok(!!t.title && !!t.text && !/[—–;]/.test(t.title + t.text), `${slug}: own words, no dash or semicolon`);
    continue;
  }
  const f = getFood(t.foodId);
  const n = f ? Object.values(platesWithFood(t.foodId)).reduce((a, x) => a + x.length, 0) : 0;
  ok(!!f && n > 0, `${slug}: ${t.foodId} is a real food on ${n} Glufloat plates`);
  ok(!/[—–;]/.test(t.label), `${slug}: label has no dash or semicolon`);
}
const html = "<p>a</p><h2 id=x>1</h2><p>b</p><h2 id=y>2</h2><p>c</p><h2 id=z>3</h2><p>d</p><h3>e</h3>";
const s = splitAtMiddle(html);
ok(!!s && s[0] + s[1] === html, "split keeps every character");
ok(!!s && s[1].startsWith("<h2 id=y>"), "split lands on the middle h2, between sections");
ok(splitAtMiddle("<p>a</p><h2>1</h2>") === null, "fewer than 2 headings: no box");
ok(splitAtMiddle("<h2a></h2a><h3></h3>") === null, "only real h2 tags count");
const md = renderMarkdown("Intro.\n\n## A\n\nOne.\n\n[[glufloat-meals]]\n\n## B\n\nTwo.\n\n## C\n\nThree.\n\n## D\n\nFour.");
const sp = splitForMealsBox(md);
ok(!!sp && sp[0].includes("One.") && sp[1].startsWith("<h2") && sp[1].includes(">B</h2>"), "marker sets the spot, right before section B");
ok(!!sp && !(sp[0] + sp[1]).includes("glufloat-meals"), "marker never shows as text (split)");
ok(!stripMealsMarker(md).includes("glufloat-meals"), "marker never shows as text (post with no box)");
ok(!!splitForMealsBox(renderMarkdown("x\n\n## A\n\ny\n\n## B\n\nz")), "no marker: falls back to the middle");
if (fail) { console.log(fail, "failed"); process.exit(1); } else console.log("all passed");
