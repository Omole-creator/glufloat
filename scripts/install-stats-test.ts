// npx tsx scripts/install-stats-test.ts
import { installStats } from "../lib/installStats";
let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`}`);
};
const r = (event: string, user_id: string | null, d: string) => ({ event, user_id, created_at: `${d}T10:00:00+00:00` });
const january = (at: string) => at.startsWith("2027-01");
const s = installStats(
  [
    r("installed_android", "a", "2027-01-05"),
    r("installed_android", "a", "2026-12-22"), // out of order: a was first seen in December
    r("installed_iphone", "b", "2027-01-02"),
    r("installed_iphone", "b", "2027-01-03"),
    r("installed_android", "c", "2026-12-25"),
    r("installed_iphone", "c", "2027-01-09"), // two phones, one person
    r("installed_computer", "e", "2026-12-26"),
    r("app_open", "d", "2027-01-04"), // browser only
    r("app_open", "b", "2027-01-02"),
    r("meal_logged", "f", "2027-01-04"),
    r("installed_android", null, "2027-01-04"), // deleted account
  ],
  january,
);
eq("numbers", s, { people: 4, android: 2, iphone: 2, computer: 1, fresh: 1, used: 3, opened: 4 });
eq("nothing yet", installStats([], january), { people: 0, android: 0, iphone: 0, computer: 0, fresh: 0, used: 0, opened: 0 });
process.exit(failed ? 1 : 0);
