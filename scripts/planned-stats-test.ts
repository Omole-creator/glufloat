// The /admin counts for chosen meals (lib/plannedStats.ts).
//   npx tsx scripts/planned-stats-test.ts
import { plannedStats } from "../lib/plannedStats";

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    failed++;
    console.log("FAIL", name, "got", got, "want", want);
  }
};

const planned = [
  { user_id: "a", day: "2027-01-05", meal: "breakfast", food_ids: ["oats", "plain-yogurt"] },
  { user_id: "a", day: "2027-01-05", meal: "lunch", food_ids: ["garri-eba", "egusi-soup", "fish"] },
  { user_id: "a", day: "2027-01-05", meal: "dinner", food_ids: ["oat-swallow", "okra-soup", "chicken"] },
  { user_id: "b", day: "2027-01-05", meal: "lunch", food_ids: ["ofada-rice", "ayamase", "fish"] },
  { user_id: "b", day: "2027-01-06", meal: "dinner", food_ids: ["beans", "fish"] },
];
const checks = [
  // a's breakfast, saved with its slot.
  { user_id: "a", checked_at: "2027-01-05T07:30:00Z", meal: "breakfast", food_ids: ["oats", "plain-yogurt"] },
  // a's lunch eaten but saved with no slot: matched on 2 of 3 foods.
  { user_id: "a", checked_at: "2027-01-05T13:00:00Z", meal: null, food_ids: ["garri-eba", "egusi-soup"] },
  // b only had a snack (extras do not count) on the 5th.
  { user_id: "b", checked_at: "2027-01-05T10:00:00Z", meal: "lunch", food_ids: ["walnut"] },
  // b's dinner on the 6th, but at 23:30 UTC = 00:30 the 7th in Lagos: a different day.
  { user_id: "b", checked_at: "2027-01-06T23:30:00Z", meal: "dinner", food_ids: ["beans", "fish"] },
];
const s = plannedStats(planned, checks, (id) => id === "walnut");
eq("people", s.people, 2);
eq("chosen", s.chosen, 5);
eq("by meal", s.byMeal, { breakfast: 1, lunch: 2, dinner: 2 });
eq("eaten", s.eaten, 2);
eq("whole days", s.wholeDays, 1);
eq("empty", plannedStats([], []), { people: 0, chosen: 0, byMeal: { breakfast: 0, lunch: 0, dinner: 0 }, eaten: 0, wholeDays: 0 });

console.log(failed === 0 ? "planned-stats-test: all passed" : `planned-stats-test: ${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
