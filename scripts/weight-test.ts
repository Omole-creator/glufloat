import { GUESS_CM } from "../lib/height";
import { WEIGHT_GUESSES, askWeightAgain, guessKg, weightGuessOf } from "../lib/weight";
import { clinicalTarget } from "../lib/tdee";
let bad = 0;
const ok = (n: string, c: boolean, got?: unknown) => { if (!c) bad++; console.log(`${c ? "ok  " : "FAIL"} ${n}${c ? "" : ` got ${JSON.stringify(got)}`}`); };
const at = (cm: number) => WEIGHT_GUESSES.map((g) => guessKg(cm, g.value));
ok("158cm: 52, 62, 75, 90", JSON.stringify(at(158)) === "[52,62,75,90]", at(158));
ok("168cm: 59, 71, 85, 102", JSON.stringify(at(168)) === "[59,71,85,102]", at(168));
for (let cm = 100; cm <= 250; cm++) {
  const kg = at(cm);
  if (new Set(kg).size !== 4 || kg.some((k, i) => i > 0 && k <= kg[i - 1])) ok(`${cm}cm: four different weights, going up`, false, kg);
  for (const g of WEIGHT_GUESSES) if (weightGuessOf(cm, guessKg(cm, g.value)) !== g.value) ok(`${cm}cm ${g.value} reads back`, false);
}
ok("no height, no guess", weightGuessOf(null, 62) === null);
ok("a typed weight is no guess", weightGuessOf(158, 70) === null);
const now = Date.parse("2027-01-20T10:00:00Z");
ok("asked after 14 days", askWeightAgain("2027-01-06T09:00:00Z", { count: 0, last: 0 }, now));
ok("not before", !askWeightAgain("2027-01-08T09:00:00Z", { count: 0, last: 0 }, now));
ok("three times at most", !askWeightAgain("2026-12-01T09:00:00Z", { count: 3, last: 0 }, now));
ok("never for a real weight", !askWeightAgain(null, { count: 0, last: 0 }, now));
// Picking the picture next to the right one must not move the day's food much.
let worst = 0;
for (const sex of ["female", "male"] as const) for (const cm of Object.values(GUESS_CM[sex])) for (const act of ["sedentary", "light", "moderate"] as const) {
  const t = at(cm).map((kg) => clinicalTarget(sex, kg, cm, 55, act, ["maintain"]).target);
  t.forEach((v, i) => i > 0 && (worst = Math.max(worst, Math.abs(v - t[i - 1]))));
}
ok(`one picture out moves the target by ${Math.round(worst)} kcal at most (limit 250)`, worst <= 250, worst);
console.log(bad ? `${bad} FAILED` : "all passed"); process.exit(bad ? 1 : 0);
