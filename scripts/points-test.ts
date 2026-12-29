// Points, levels, streaks and the leaderboard (lib/points.ts). npx tsx scripts/points-test.ts
import { addDays, boardFor, boardName, firstPlaces, friendQualifiedAt, pointsState, reviewFlags, endsTonight, streakDays, streakLine, streakRun, type PointsInput } from "../lib/points";

let bad = 0;
const ok = (n: string, c: boolean, got?: unknown) => {
  console.log(`${c ? "ok  " : "FAIL"} ${n}`, c ? "" : JSON.stringify(got));
  if (!c) bad++;
};
const D0 = "2027-01-05";
const at = (d: number, h: number, m = 0) => `${addDays(D0, d)}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+01:00`;
const empty = (): PointsInput => ({ meals: [], tests: [], taps: [], friends: [] });
const meal = (d: number, h: number, slot: "breakfast" | "lunch" | "dinner" | null = null, hasMeal = true) => ({ at: at(d, h), meal: slot, hasMeal });
const run = (i: PointsInput, d: number, h = 23) => pointsState(i, new Date(at(d, h)));

// One day
let i = empty();
i.meals = [meal(0, 8), meal(0, 9), meal(0, 13), meal(0, 15, null, false), meal(0, 19), meal(0, 21)];
let s = run(i, 0);
ok("3 meals a day at most, extras earn nothing", s.round!.points === 24 && s.mealsToday === 3, s.round);
i.meals = [meal(0, 20, "breakfast"), meal(0, 20, "lunch"), meal(0, 20, "dinner")];
ok("a meal counts for the meal it was", run(i, 0).round!.points === 24);

// Tests: 3 a week, none in the last 2 days
i = empty();
i.tests = Array.from({ length: 30 }, (_, d) => ({ at: at(d, 7) }));
s = run(i, 29);
ok("12 tests at most in 30 days", s.round!.by.test === 120, s.round);
ok("4 active weeks at most", s.round!.by.week === 100, s.round);
ok("no week on the last 2 days", s.week === null);

// Everything, every day
i = empty();
for (let d = 0; d < 30; d++) { for (const h of [8, 13, 19]) i.meals.push(meal(d, h)); i.tests.push({ at: at(d, 7) }, { at: at(d, 21) }); i.taps.push({ at: at(d, 9) }); }
s = run(i, 29);
ok("940 without friends", s.round!.points === 940 && !s.round!.reachedAt, s.round);
i.friends = Array.from({ length: 3 }, (_, k) => ({ at: at(k + 1, 12) }));
s = run(i, 29);
ok("3 friends make exactly 1,000", s.round!.points === 1000 && !!s.round!.reachedAt, s.round);
i.friends.push({ at: at(20, 12) });
ok("the 4th friend still counts", run(i, 29).round!.points === 1020);
ok("level is total / 300", run(i, 29).level === 3 && run(i, 29).levelPoints === 120);

// Active week: taps alone, once a day, 5 of 7
i = empty();
i.taps = [0, 0, 0, 1, 2, 4].map((d) => ({ at: at(d, 10) }));
ok("4 days is not a week", run(i, 4).round!.points === 0 && run(i, 4).week!.active === 4);
i.taps.push({ at: at(6, 10) });
s = run(i, 6);
ok("5 of 7 days gives 25 at once", s.round!.points === 25 && s.week!.done, s);
i.taps.push({ at: at(5, 10) });
ok("a 6th day adds nothing", run(i, 6).round!.points === 25);
ok("a new week starts empty", run(i, 7).week!.active === 0 && run(i, 7).week!.days[0].day === addDays(D0, 7));

// The 30 days
i = empty();
i.meals = [meal(0, 8), meal(29, 8), meal(30, 8)];
s = run(i, 29);
ok("day 30 is still the same round", s.rounds.length === 1 && s.round!.points === 16);
s = run(i, 30);
ok("then it restarts from 0", s.rounds.length === 2 && s.round!.points === 8 && s.total === 24, s);
i.meals = [meal(0, 8)];
s = run(i, 120);
ok("somebody who stopped has no round, keeps the total", s.round === null && s.total === 8 && s.streak === 0);
i.meals.push(meal(120, 8));
ok("and starts again the day they come back", run(i, 120).round!.startDay === addDays(D0, 120) && run(i, 120).round!.points === 8);
ok("nobody new has points", pointsState(empty()).total === 0 && pointsState(empty()).week!.days.length === 7);
ok("a day is a Nigerian day", run({ ...empty(), meals: [{ at: "2027-01-05T23:30:00Z", meal: null, hasMeal: true }] }, 3).round!.startDay === "2027-01-06");
ok("a future row is ignored", run({ ...empty(), meals: [meal(5, 8)] }, 1).total === 0);

// Months
i = empty();
i.meals = [meal(26, 8), meal(27, 8)]; // 31 Jan, 1 Feb
ok("months split by the calendar", JSON.stringify(run(i, 28).months) === '{"2027-01":8,"2027-02":8}', run(i, 28).months);

// Streak
const set = (...d: number[]) => new Set(d.map((n) => addDays(D0, n)));
ok("streak counts days", streakDays(set(0, 1, 2), addDays(D0, 2)) === 3);
ok("today not done yet does not break it", streakDays(set(0, 1, 2), addDays(D0, 3)) === 3);
ok("2 missed in a week is forgiven", streakDays(set(0, 1, 4, 5), addDays(D0, 5)) === 4);
ok("3 missed puts it out", streakDays(set(0, 1, 5), addDays(D0, 5)) === 1);
ok("3 missed over two weeks does not", streakDays(set(0, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13), addDays(D0, 14)) === 12, streakDays(set(0, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13), addDays(D0, 14)));

// The reminder: only on the evening the flame would really go out
ok("no reminder on the 1st or 2nd missed day", !endsTonight(set(0, 1, 2), addDays(D0, 3)) && !endsTonight(set(0, 1, 2), addDays(D0, 4)));
ok("reminder on the 3rd missed day", endsTonight(set(0, 1, 2), addDays(D0, 5)));
ok("none once today is done", !endsTonight(set(0, 1, 2, 5), addDays(D0, 5)));
ok("none after it has gone out, or with no streak", !endsTonight(set(0, 1, 2), addDays(D0, 6)) && !endsTonight(set(), D0));
ok("missed days need not be in a row", endsTonight(set(0, 1, 3, 5), addDays(D0, 6)));

// It must agree with what really happens at midnight, for every pattern of 9 days.
let agree = true;
for (let bits = 0; bits < 512; bits++) {
  const days = set(...Array.from({ length: 9 }, (_, k) => k).filter((k) => bits & (1 << k)));
  const today = addDays(D0, 8);
  const lost = !days.has(today) && streakDays(days, today) > 0 && streakDays(days, addDays(today, 1)) === 0;
  if (endsTonight(days, today) !== lost) agree = false;
}
ok("the last-chance rule matches the flame in all 512 patterns", agree);

const line = (days: Set<string>, d: number) => {
  const { count, missed } = streakRun(days, addDays(D0, d));
  return streakLine({ streak: count, activeToday: days.has(addDays(D0, d)), streakMissed: missed });
};
ok("line: done today", line(set(0, 1, 2), 2) === "Today is counted. Well done!");
ok("line: nothing missed", line(set(0, 1, 2), 3) === "Open a meal today to make it 4 days.", line(set(0, 1, 2), 3));
ok("line: one missed is safe", line(set(0, 1, 2), 4).startsWith("Missed a day? Your streak is safe."), line(set(0, 1, 2), 4));
ok("line: last chance", line(set(0, 1, 2), 5) === "Open a meal today to keep your streak.", line(set(0, 1, 2), 5));
ok("line: gone out, or new", line(set(0, 1, 2), 6) === "Open a meal to start your streak." && line(set(), 0) === "Open a meal to start your streak.");
ok("line: a missed day over a week ago is forgotten", line(set(0, 2, 3, 4, 5, 6, 7, 8), 9) === "Open a meal today to make it 9 days.", line(set(0, 2, 3, 4, 5, 6, 7, 8), 9));

// Friends
ok("saved a meal inside 72 hours", friendQualifiedAt(at(0, 8), [at(3, 7), at(5, 7)]) === new Date(at(3, 7)).toISOString());
ok("too late", friendQualifiedAt(at(0, 8), [at(3, 9)]) === null);
ok("never saved", friendQualifiedAt(at(0, 8), []) === null);

// Leaderboard
const people = Array.from({ length: 12 }, (_, k) => ({ userId: `u${String(k).padStart(2, "0")}`, name: k ? `Fatima ${k}` : "chidi Obi", hidden: k === 1, points: 120 - k * 10 }));
const b = boardFor(people, "u05")!;
ok("top 3 and me", b.length === 4 && b[3].me && b[3].name === "You" && b[3].place === 6, b);
ok("names are two letters, hidden is Someone", b[0].name === "Ch..." && b[1].name === "Someone" && b[2].name === "Fa...", b);
ok("me in the top 3 once", boardFor(people, "u01")!.filter((r) => r.me).length === 1 && boardFor(people, "u01")!.length === 3);
ok("hidden below 10 people", boardFor(people.slice(0, 9), "u01") === null);
ok("people on 0 do not count", boardFor([...people.slice(0, 9), { ...people[9], points: 0 }], "u01") === null);
ok("a tie shares a place", boardFor(people.map((p) => ({ ...p, points: 50 })), "u05")!.every((r) => r.place === 1));
ok("odd names", boardName("", false) === "Someone" && boardName("A", false) === "Someone" && boardName("Émeka", false) === "Ém...");
ok("first place needs 1,000", firstPlaces([{ userId: "a", points: 990 }]).length === 0);
ok("everyone tied wins", firstPlaces([{ userId: "a", points: 1000 }, { userId: "b", points: 1000 }, { userId: "c", points: 994 }]).join() === "a,b");

// Review
ok("a normal month has nothing to look at", reviewFlags({ meals: [meal(0, 8), meal(0, 13)], tests: [{ at: at(0, 7), mgdl: 120 }, { at: at(2, 7), mgdl: 131 }], friendDays: [4] }).length === 0);
ok("strange entries are named", reviewFlags({ meals: [0, 1, 2, 3, 4, 5].map((m) => ({ at: at(0, 8, m) })), tests: [0, 1, 2, 3].map((m) => ({ at: at(0, 7, m), mgdl: 100 })), friendDays: [1, 1, 5] }).length === 4);

console.log(bad ? `\n${bad} failed` : "\nall ok");
process.exit(bad ? 1 : 0);
