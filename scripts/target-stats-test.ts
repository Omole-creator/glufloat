import { targetStats, type TestRow } from "../lib/targetStats";
import { STANDARD } from "../lib/sugarTargets";
let bad = 0;
const ok = (n: string, c: boolean, got?: unknown) => { if (!c) bad++; console.log(`${c ? "ok  " : "FAIL"} ${n}${c ? "" : ` got ${JSON.stringify(got)}`}`); };
const now = new Date("2026-12-23T12:00:00Z");
const doc = { before: { low: 90, high: 150, doctor: true }, after: STANDARD.after };
const t = (user_id: string, mgdl: number, context: string | null, meal: number | null = null, mins = 120): TestRow => ({ user_id, mgdl, context, meal_check_id: meal, taken_at: "2026-12-23T10:00:00Z", meal_checks: meal ? { checked_at: new Date(Date.parse("2026-12-23T10:00:00Z") - mins * 60000).toISOString() } : null });
const m = (u: string, days: string[]) => days.flatMap((d) => ["breakfast", "lunch", "dinner"].map((meal) => ({ user_id: u, checked_at: `${d}T09:00:00Z`, meal })));
const r = targetStats(
  [{ id: "a", sugar_targets: STANDARD }, { id: "b", sugar_targets: doc }, { id: "c", sugar_targets: null }],
  [t("a", 100, "before_meal"), t("a", 160, "before_meal"), t("b", 145, "before_meal"), t("a", 60, "before_meal"), t("c", 100, "before_meal"), t("a", 150, "after_meal", 1), t("a", 150, "after_meal", 2, 400), t("a", 100, "other")],
  [...m("a", ["2026-12-21"]), ...m("b", ["2026-12-14"]), { user_id: "b", checked_at: "2026-12-22T09:00:00Z", meal: null }],
  ["a", "c", "c"], () => true, now);
ok("targets", r.withTargets === 2 && r.doctor === 1, r);
ok("skipped leaves out those who saved later", r.skipped === 1, r);
ok("tests: only comparable ones", r.compared === 4 && r.inside === 3 && r.insidePeople === 2, r);
ok("this week", r.savingThisWeek === 2 && r.metThisWeek === 1, r);
ok("goals met", r.goalsMet === 2 && r.metPeople === 2, r);
console.log(bad ? `${bad} FAILED` : "all passed"); process.exit(bad ? 1 : 0);
