// Height typed as cm or feet, and the close guesses. npx tsx scripts/height-test.ts
import { GUESS_CM, GUESS_FEET, HEIGHT_GUESSES, askHeightAgain, guessOf, parseHeight } from "../lib/height";

let bad = 0;
const ok = (n: string, c: boolean, got?: unknown) => {
  console.log(`${c ? "ok  " : "FAIL"} ${n}`, c ? "" : JSON.stringify(got));
  if (!c) bad++;
};
const reads: [string, number | null][] = [
  ["165", 165], ["165cm", 165], [" 165 cm ", 165], ["170.4", 170],
  ["5'7", 170], ["5’7", 170], ["5'7\"", 170], ["5′7″", 170], ["5'7''", 170], ["5 7", 170], ["5-7", 170],
  ["5ft 7", 170], ["5ft7", 170], ["5 ft 7 in", 170], ["5 feet 7 inches", 170], ["5 foot 7", 170], ["5.7", 170], ["5,7", 170],
  ["5'5", 165], ["5.10", 178], ["5'10", 178], ["5.1", 155], ["5'11", 180], ["6ft", 183], ["6'", 183], ["6'0", 183], ["4'11", 150],
  ["1.65", 165], ["1.7m", 170], ["1,58", 158],
  ["", null], ["5", null], ["16", null], ["57", null], ["5'12", null], ["5.75", null], ["99", null], ["300", null], ["tall", null], ["5'7 or so", null], ["-165", null], ["8'11", null],
];
for (const [t, want] of reads) ok(`"${t}" is ${want}`, parseHeight(t) === want, parseHeight(t));

for (const sex of ["female", "male"] as const)
  for (const g of HEIGHT_GUESSES) {
    const cm = GUESS_CM[sex][g.value];
    ok(`${sex} ${g.value}: the feet shown match the cm`, Math.abs(parseHeight(GUESS_FEET[sex][g.value])! - cm) <= 1, parseHeight(GUESS_FEET[sex][g.value]));
    ok(`${sex} ${g.value}: found again from its cm`, guessOf(sex, cm) === g.value);
  }

const D = 86_400_000;
const now = Date.parse("2027-02-01T09:00:00Z");
const ago = (d: number) => new Date(now - d * D).toISOString();
ok("a real height is never asked again", !askHeightAgain(null, { count: 0, last: 0 }, now));
ok("not before two weeks", !askHeightAgain(ago(13), { count: 0, last: 0 }, now));
ok("after two weeks", askHeightAgain(ago(14), { count: 0, last: 0 }, now));
ok("two weeks after Not yet", !askHeightAgain(ago(40), { count: 1, last: now - 13 * D }, now) && askHeightAgain(ago(40), { count: 1, last: now - 14 * D }, now));
ok("three times at most", !askHeightAgain(ago(90), { count: 3, last: now - 30 * D }, now));

console.log(bad ? `\n${bad} failed` : "\nall ok");
process.exit(bad ? 1 : 0);
