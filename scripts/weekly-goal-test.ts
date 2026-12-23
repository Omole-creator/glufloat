import { goalWeeks, mondayOf, percentDone, weeklyGoal, type SavedMeal } from "../lib/weeklyGoal";
let bad = 0;
const ok = (n: string, c: boolean, got?: unknown) => { if (!c) bad++; console.log(`${c ? "ok  " : "FAIL"} ${n}${c ? "" : ` got ${JSON.stringify(got)}`}`); };
const M = ["breakfast", "lunch", "dinner"];
const week = (monday: string, n: number): SavedMeal[] => Array.from({ length: n }, (_, i) => { const d = new Date(`${monday}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + Math.floor(i / 3)); return { day: d.toISOString().slice(0, 10), meal: M[i % 3] }; });
ok("monday", mondayOf("2026-12-27") === "2026-12-21" && mondayOf("2026-12-21") === "2026-12-21");
let g = weeklyGoal([], "2026-12-23"); ok("new person: 3", g.goal === 3 && g.count === 0 && !g.reached && g.next === 5, g);
g = weeklyGoal(week("2026-12-21", 3), "2026-12-23"); ok("reached this week, goal holds till Monday", g.goal === 3 && g.reached && g.next === 5, g);
g = weeklyGoal(week("2026-12-14", 3), "2026-12-23"); ok("then 5", g.goal === 5 && g.count === 0, g);
g = weeklyGoal([...week("2026-12-07", 3), ...week("2026-12-14", 4)], "2026-12-23"); ok("missed stays 5", g.goal === 5, g);
g = weeklyGoal([...week("2026-11-16", 3), ...week("2026-11-23", 5), ...week("2026-11-30", 7), ...week("2026-12-07", 10), ...week("2026-12-14", 21)], "2026-12-23"); ok("tops out at 10", g.goal === 10 && g.next === 10, g);
g = weeklyGoal([{ day: "2026-12-21", meal: "lunch" }, { day: "2026-12-21", meal: "lunch" }], "2026-12-23"); ok("a snack beside lunch is one meal", g.count === 1 && g.daysThisMonth === 1, g);
g = weeklyGoal([...week("2026-11-23", 6), ...week("2026-12-21", 4)], "2026-12-23"); ok("report days are this month's", g.daysThisMonth === 2, g);
{ const h = goalWeeks([...week("2026-12-07", 3), ...week("2026-12-14", 4), ...week("2026-12-21", 5)]); ok("history: met, missed, met", h.map((w) => `${w.goal}${w.reached ? "y" : "n"}`).join() === "3y,5n,5y", h); }
ok("percent", [[0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [1, 5], [2, 5], [1, 7], [3, 10]].map(([a, b]) => percentDone(a, b)).join() === "0%,33.3%,66.7%,100%,100%,20%,40%,14.3%,30%");
console.log(bad ? `${bad} FAILED` : "all passed"); process.exit(bad ? 1 : 0);
