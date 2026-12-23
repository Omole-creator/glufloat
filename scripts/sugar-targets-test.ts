import { STANDARD, cleanTargets, inTarget, outLine, parseTarget, rangeText, type SugarTargets } from "../lib/sugarTargets";
let bad = 0;
const ok = (n: string, c: boolean, got?: unknown) => { if (!c) bad++; console.log(`${c ? "ok  " : "FAIL"} ${n}${c ? "" : ` got ${JSON.stringify(got)}`}`); };
const p = (s: string, k: "before" | "after" = "before") => parseTarget(s, k);
ok("standard words", rangeText(STANDARD.before) === "80 to 130 mg/dL (4.4 to 7.2 mmol/L)" && rangeText(STANDARD.after) === "Below 180 mg/dL (10 mmol/L)", [rangeText(STANDARD.before), rangeText(STANDARD.after)]);
for (const s of ["80-130", "80 to 130", "80 – 130 mg/dl", " 80/130 "]) { const r = p(s); ok(`"${s}"`, r.ok && r.low === 80 && r.high === 130 && r.unit === "mgdl", r); }
for (const s of ["4.4-7.2", "4.4 to 7.2 mmol/l", "4,4-7,2"]) { const r = p(s); ok(`"${s}"`, r.ok && r.low === 80 && r.high === 130 && r.unit === "mmol" && r.echo === "4.4 to 7.2 mmol/L is the same as 80 to 130 mg/dL.", r); }
{ const r = p("5 to 8"); ok("echo", r.ok && r.echo === "5 to 8 mmol/L is the same as 90 to 144 mg/dL.", r); }
{ const r = p("180", "after"); ok("one number after", r.ok && r.low === null && r.high === 180 && r.echo === "Below 180 mg/dL is the same as below 10 mmol/L.", r); }
{ const r = p("below 10", "after"); ok("below 10 mmol", r.ok && r.low === null && r.high === 180, r); }
for (const s of ["", "abc", "130", "130-80", "4-130", "60-100", "80-900", "80-130-180", "0-5", "3-6"]) ok(`refuses "${s}"`, !p(s).ok, p(s));
const T = STANDARD;
ok("before in/out", inTarget(80, "before", T) === true && inTarget(130, "before", T) === true && inTarget(131, "before", T) === false && inTarget(75, "before", T) === false);
ok("under 70 never well done", inTarget(69, "before", T) === null && inTarget(55, "after", T, { minutesAfter: 120 }) === null);
ok("after: below means below", inTarget(179, "after", T, { minutesAfter: 120 }) === true && inTarget(180, "after", T, { minutesAfter: 120 }) === false);
ok("after: wrong time says nothing", inTarget(120, "after", T, { minutesAfter: 10 }) === null && inTarget(120, "after", T, { minutesAfter: 400 }) === null && inTarget(120, "after", T) === null);
ok("sharp fall says nothing", inTarget(85, "after", T, { minutesAfter: 120, beforeMgdl: 150 }) === null && inTarget(110, "after", T, { minutesAfter: 120, beforeMgdl: 150 }) === true);
ok("no target, no word", inTarget(100, "before", null) === null);
ok("out line grades nothing", !/high|low|bad|good|normal/i.test(outLine("before", T) + outLine("after", T).replace("below", "")), outLine("after", T));
const d: SugarTargets = { before: { low: 90, high: 150, doctor: true }, after: { low: 100, high: 200, doctor: true } };
ok("round trip", JSON.stringify(cleanTargets(JSON.parse(JSON.stringify(d)))) === JSON.stringify(d));
ok("junk is null", cleanTargets(null) === null && cleanTargets({ before: { low: 5 } }) === null && cleanTargets("x") === null);
console.log(bad ? `${bad} FAILED` : "all passed"); process.exit(bad ? 1 : 0);
