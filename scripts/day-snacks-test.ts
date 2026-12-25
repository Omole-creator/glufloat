// The day's snacks (the Snack row, 2026-12-25). Walks 10 days in a row for real
// profiles, exactly as the app does: plates first, then planDaySnacks for
// whatever the day still needs. Run after any edit to planDaySnacks, the snack
// list, planForDay or the calorie shares:
//   npx tsx scripts/day-snacks-test.ts
import {
  MAX_DAY_SNACKS, MIN_SNACK_GAP_KCAL, NUT_DAILY_MAX_G, NUT_GROUP, OAT_HIGH_NEED_TARGET, OAT_SWALLOW,
  gramsEatenToday, isExtraFood, isSnackRow, mealIdeaCalories, mealShareFor, planDaySnacks, planForDay, snackTip,
  type ExtraOption,
} from "../lib/nextMeal";
import type { NamedMeal } from "../lib/mealtime";
import { clinicalTarget } from "../lib/tdee";
import { biasVector, type Condition, type Goal } from "../lib/personalization";

const VERBOSE = process.argv.includes("-v");
let failed = 0;
const check = (name: string, ok: boolean, detail?: unknown) => { if (!ok) { failed++; console.log("FAIL", name, detail ?? ""); } };
const MEALS: NamedMeal[] = ["breakfast", "lunch", "dinner"];
const FRUIT = new Set(["apple", "guava", "green-pear", "agbalumo"]);
const days = Array.from({ length: 10 }, (_, d) => `2026-12-${String(d + 10).padStart(2, "0")}`);

const bands: Record<string, { n: number; near: number; short: number[]; counts: number[] }> = {};
const foodsSeen = new Map<string, number>();
for (const conditions of [[], ["kidney_disease"]] as Condition[][])
  for (const sex of ["male", "female"] as const)
    for (const a of [30, 55, 75])
      for (const h of [155, 170, 185])
        for (const bmiV of [19, 24, 29, 36])
          for (const act of ["sedentary", "moderate", "very_active", "extra_active"] as const)
            for (const g of [["maintain"], ["lose_weight"]] as Goal[][]) {
              if (conditions.length && (h !== 170 || a === 30)) continue;
              const w = Math.round(bmiV * (h / 100) ** 2);
              const target = clinicalTarget(sex, w, h, a, act, g).target;
              const pk = [sex, a, w, h, act, g.join("+"), conditions.join("+")].join("|");
              const bias = biasVector({ goals: g, activityLevel: act, conditions });
              const past: string[][] = [];
              for (const day of days) {
                const week = new Map<string, number>();
                for (const x of past.slice(-6)) for (const id of new Set(x)) week.set(id, (week.get(id) ?? 0) + 1);
                let eaten = 0;
                const today: string[] = [];
                const plates: { kcal: number; ids: string[]; nut: [string, number] | null }[] = [];
                for (const meal of MEALS) {
                  const share = mealShareFor(target, eaten, MEALS, meal, conditions);
                  const idea = planForDay(meal, day, new Map(), 0, [], new Map(), bias, share, conditions, pk, week, [], null, { skip: today.includes(OAT_SWALLOW), highNeed: target >= OAT_HIGH_NEED_TARGET });
                  const ids = idea.foods.map((f) => f.id);
                  today.push(...ids);
                  const nut = idea.foods.find((f) => NUT_GROUP.has(f.id));
                  plates.push({ kcal: mealIdeaCalories(idea), ids, nut: nut ? [nut.id, idea.scaledSide?.food.id === nut.id ? idea.scaledSide.grams : 30] : null });
                  eaten += share;
                }
                const plateKcal = plates.reduce((s, p) => s + p.kcal, 0);
                const used = new Map<string, number>();
                for (const p of plates) if (p.nut) used.set(p.nut[0], (used.get(p.nut[0]) ?? 0) + p.nut[1]);
                const gap = target - plateKcal;
                const input = { gap, dayKey: day, meal: "breakfast" as const, conditions, personalKey: pk, weekCounts: week, usedToday: used, plateIds: new Set(today) };
                const list = planDaySnacks(input);
                const sum = (l: ExtraOption[]) => l.reduce((s, o) => s + o.calories, 0);
                const total = plateKcal + sum(list);
                const ids = list.map((o) => o.food.id);
                check("no food twice", new Set(ids).size === ids.length, ids);
                check("never more than the day holds", list.length <= MAX_DAY_SNACKS.breakfast, ids);
                check("never on today's plates", !ids.some((id) => today.includes(id)), ids);
                check("at most 2 fruits", ids.filter((id) => FRUIT.has(id)).length <= 2, ids);
                let nuts = 0;
                for (const [id, x] of used) if (NUT_GROUP.has(id)) nuts += x;
                for (const o of list) if (NUT_GROUP.has(o.food.id)) nuts += o.grams;
                check("nuts within the day's cap", nuts <= NUT_DAILY_MAX_G + 0.5, nuts);
                for (const o of list) {
                  check("every snack is green", o.food.baseVerdict === "green" && o.food.gi === "low", o.food.id);
                  check("whole amounts, with words", Number.isInteger(o.units) && o.units > 0 && !!o.instruction && !!snackTip(o.food.id), o);
                  foodsSeen.set(o.food.id, (foodsSeen.get(o.food.id) ?? 0) + 1);
                }
                // Asking again with the list already on screen changes nothing.
                const again = planDaySnacks({ ...input, keep: list.map((o) => ({ id: o.food.id, units: o.units })) });
                check("the list stays put", again.map((o) => o.food.id + o.units).join() === list.map((o) => o.food.id + o.units).join(), [ids, again.map((o) => o.food.id)]);
                past.push([...today, ...ids]);
                const band = (conditions.length ? "kidney " : "") + (target < 1600 ? "<1600" : target < 2000 ? "1600-1999" : target < 2400 ? "2000-2399" : target < 2800 ? "2400-2799" : target < 3200 ? "2800-3199" : "3200+");
                const B = (bands[band] ??= { n: 0, near: 0, short: [], counts: [0, 0, 0, 0, 0, 0] });
                B.n++; B.counts[list.length]++; B.short.push(target - total);
                if (Math.abs(target - total) <= target * 0.1) B.near++;
                check("snacks never push the day past its target", total <= Math.max(target, plateKcal) + 75, [target, total]);
              }
            }
for (const [k, b] of Object.entries(bands)) {
  b.short.sort((x, y) => x - y);
  if (VERBOSE) console.log(k.padEnd(18), "days", b.n, "within10%", ((100 * b.near) / b.n).toFixed(1), "median short", Math.round(b.short[b.n >> 1]), "p99", Math.round(b.short[Math.floor(b.n * 0.99)]), "snacks/day 0-5:", b.counts.map((c) => Math.round((100 * c) / b.n)).join("/"));
}
if (VERBOSE) console.log([...foodsSeen].sort((a, b) => b[1] - a[1]).map(([i, c]) => i + ":" + c).join(" "));
// How often a day lands within 10% of its target, by size of target. These are
// the measured levels (2026-12-25) less a little: a drop is a regression. Very
// high targets fall short on some days because safe food runs out, on purpose.
const FLOOR: Record<string, number> = {
  "<1600": 0.99, "1600-1999": 0.985, "2000-2399": 0.985, "2400-2799": 0.97, "2800-3199": 0.78, "3200+": 0.42,
  "kidney <1600": 0.98, "kidney 1600-1999": 0.98, "kidney 2000-2399": 0.86, "kidney 2400-2799": 0.55, "kidney 2800-3199": 0.35, "kidney 3200+": 0,
};
for (const [k, b] of Object.entries(bands)) check(`${k}: days within 10% of target`, b.near / b.n >= FLOOR[k], b.near / b.n);
for (const id of ["guava", "cucumber", "green-pear", "agbalumo", "apple", "garden-egg", "walnut", "plain-yogurt"]) check(`${id} is really offered`, (foodsSeen.get(id) ?? 0) > 0);
check("orange (yellow) is never a snack", !isExtraFood("orange") && !foodsSeen.has("orange"));

const ids = (l: ExtraOption[]) => l.map((o) => o.food.id);
const day = "2026-12-25";
const base = { gap: 400, dayKey: day, meal: "breakfast" as const };
// Nothing to add: no snack.
check("no snack under the minimum", planDaySnacks({ ...base, gap: MIN_SNACK_GAP_KCAL - 1 }).length === 0);
check("no snack past the target", planDaySnacks({ ...base, gap: -300 }).length === 0);
// Fewer as the day runs out.
for (const meal of MEALS) check(`${meal}: at most ${MAX_DAY_SNACKS[meal]}`, planDaySnacks({ ...base, gap: 5000, meal }).length <= MAX_DAY_SNACKS[meal]);
for (let d = 1; d <= 28; d++) {
  const dayKey = `2026-11-${String(d).padStart(2, "0")}`;
  const list = planDaySnacks({ ...base, dayKey });
  // A fruit or vegetable past its weekly count, a food left out, one eaten today.
  const full = new Map([["apple", 3], ["guava", 3], ["green-pear", 3], ["agbalumo", 2], ["avocado", 3], ["plain-yogurt", 4]]);
  check("weekly counts hold", !ids(planDaySnacks({ ...base, dayKey, gap: 900, weekCounts: full })).some((id) => full.has(id)));
  const out = new Set(ids(list));
  check("left-out foods never appear", !ids(planDaySnacks({ ...base, dayKey, leftOut: out })).some((id) => out.has(id)));
  // "Change": that food goes, the other stays, the day still closes.
  const [gone, stays] = list;
  if (stays) {
    const next = planDaySnacks({ ...base, dayKey, keep: [{ id: stays.food.id, units: stays.units }], changed: new Set([gone.food.id]) });
    check("Change takes the food away", !ids(next).includes(gone.food.id), ids(next));
    check("Change keeps the other snack", ids(next).includes(stays.food.id), [ids(list), ids(next)]);
    check("Change still closes the day", Math.abs(next.reduce((s, o) => s + o.calories, 0) - 400) <= 90, next.map((o) => o.calories));
  }
  // Even on a day that needs everything, the food just changed never stays, and
  // eating one never brings a new one in.
  const big = planDaySnacks({ ...base, dayKey, gap: 1500 });
  const kb = big.map((o) => ({ id: o.food.id, units: o.units }));
  const lastId = kb.at(-1)!.id, prior = kb[0].id;
  check("Change always does something", !ids(planDaySnacks({ ...base, dayKey, gap: 1500, keep: kb.slice(0, -1), changed: new Set([prior, lastId]) })).includes(lastId), ids(big));
  const after = planDaySnacks({ ...base, dayKey, gap: 1500 - big[0].calories, keep: kb.slice(1), eatenCount: 1, usedToday: new Map([[big[0].food.id, big[0].grams]]) });
  check("eating one on a big day adds no new one", ids(after).join() === kb.slice(1).map((k) => k.id).join(), [ids(big), ids(after)]);
  check("no more snacks once the day's most are eaten", planDaySnacks({ ...base, dayKey, gap: 1500, eatenCount: 5 }).length === 0);
  // Eating one leaves the other exactly as it was.
  if (stays) {
    const rest = planDaySnacks({ ...base, dayKey, gap: 400 - gone.calories, usedToday: new Map([[gone.food.id, gone.grams]]), keep: [{ id: stays.food.id, units: stays.units }] });
    check("saving one leaves the other alone", rest.length === 1 && rest[0].food.id === stays.food.id && rest[0].units === stays.units, ids(rest));
  }
  // Kidney disease: body-building nuts never past their usual serving.
  const max: Record<string, number> = { walnut: 30, "cashew-nut": 30, "peanut-butter": 15, groundnut: 30, cucumber: 150, "garden-egg": 90, "plain-yogurt": 150 };
  for (const o of planDaySnacks({ ...base, dayKey, gap: 1500, conditions: ["kidney_disease"] })) check("kidney: usual serving only", !(o.food.id in max) || o.grams <= max[o.food.id], [o.food.id, o.grams]);
}
// "Change this option", tapped 8 times in a row as the app does it: always a new
// food in the same place, the same number of snacks, inside every safe amount.
{
  let grew = 0, taps = 0, off = 0, worst = 0;
  const seen: number[] = [];
  const by: Record<string, { n: number; off: number; sum: number }> = {};
  for (const conditions of [[], ["kidney_disease"]] as Condition[][])
    for (const gap of [120, 200, 300, 400, 600, 800, 1100, 1500])
      for (let d = 1; d <= 14; d++) {
        const inp = { ...base, gap, conditions, dayKey: `2026-10-${String(d).padStart(2, "0")}` };
        let list = planDaySnacks(inp);
        const startDiff = Math.abs(list.reduce((s, o) => s + o.calories, 0) - gap);
        let changed: string[] = [];
        const foods = new Set(ids(list));
        for (let t = 0; t < 8 && list.length; t++) {
          const at = t % list.length, gone = list[at].food.id;
          const next = planDaySnacks({ ...inp, keep: list.map((o) => ({ id: o.food.id, units: o.units })), changed: new Set(changed), replace: gone });
          check("change: never fewer snacks", next.length === list.length || (next.length === list.length + 1 && ++grew > 0), [gap, ids(list), ids(next)]);
          check("change: a new food in the same place", next[at]?.food.id !== gone && !ids(next).includes(gone), [gone, ids(next)]);
          check("change: the others stay where they are", next.every((o, i) => i === at || i >= list.length || o.food.id === list[i].food.id), [ids(list), ids(next)]);
          check("change: no food twice", new Set(ids(next)).size === next.length, ids(next));
          check("change: nuts and fruit within limits", next.reduce((s, o) => s + (NUT_GROUP.has(o.food.id) ? o.grams : 0), 0) <= NUT_DAILY_MAX_G + 0.5 && ids(next).filter((x) => FRUIT.has(x)).length <= 2, ids(next));
          changed = [...changed.filter((c) => c !== gone && !ids(next).includes(c)), gone];
          const diff = Math.abs(next.reduce((s, o) => s + o.calories, 0) - gap);
          const stay = planDaySnacks({ ...inp, keep: next.map((o) => ({ id: o.food.id, units: o.units })), changed: new Set(changed), keepSlack: diff });
          check("change: it is still there a minute later", ids(stay).join() === ids(next).join(), [ids(next), ids(stay)]);
          taps++;
          const k = `${conditions.length ? "kidney " : ""}${gap}`;
          const B = (by[k] ??= { n: 0, off: 0, sum: 0 });
          B.n++;
          B.sum += diff;
          if (diff > Math.max(90, startDiff + 30)) { B.off++; off++; }
          worst = Math.max(worst, diff - startDiff);
          list = next;
          for (const x of ids(next)) foods.add(x);
        }
        seen.push(foods.size);
      }
  if (VERBOSE) for (const [k, b] of Object.entries(by)) console.log("change, day needs", k, "kcal: off", ((100 * b.off) / b.n).toFixed(0) + "%", "average kcal from target", Math.round(b.sum / b.n));
  if (VERBOSE) console.log("taps", taps, "further off the target than before:", off, "one more joined:", grew, "worst extra kcal off:", worst, "different foods in 8 taps, least:", Math.min(...seen));
  // Past about 800kcal of snacks the safe food runs out, so a change can only fall short.
  for (const [k, b] of Object.entries(by)) if (Number(k.replace("kidney ", "")) <= 600 || k === "800") check(`change: ${k}kcal days stay on target`, b.off === 0, b);
  const only = new Set(["walnut", "cashew-nut", "tiger-nut", "coconut", "groundnut", "peanut-butter", "avocado", "plain-yogurt", "garden-egg", "cucumber", "apple", "guava", "green-pear", "agbalumo"]);
  const one = planDaySnacks({ ...base, gap: 48 + MIN_SNACK_GAP_KCAL, leftOut: only });
  if (one.length) check("change: nothing else left, the snack stays", ids(planDaySnacks({ ...base, gap: 48 + MIN_SNACK_GAP_KCAL, leftOut: only, keep: one.map((o) => ({ id: o.food.id, units: o.units })), replace: one[0].food.id })).join() === ids(one).join());
}
check("snack-only rows are not meals", isSnackRow(["walnut", "guava"]) && !isSnackRow(["oats", "groundnut"]) && !isSnackRow([]));
check("grams eaten today are read from saved sizes", gramsEatenToday([{ foodIds: ["walnut"], sizes: ["45g"] }]).get("walnut") === 45);
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
