/**
 * The FHIR shapes for a hospital's records system (lib/fhir.ts).
 * Run: npx tsx scripts/fhir-test.ts
 */
import {
  bundle,
  capabilityStatement,
  dateWindow,
  glucoseResource,
  hospitalNumberSystem,
  mealResource,
  patientResource,
  recordResources,
  sizeWords,
} from "../lib/fhir";
import type { CheckedMeal } from "../lib/history";
import type { Reading } from "../lib/glucose";
import type { PatientProfile } from "../lib/patientRecord";

let fails = 0;
function ok(cond: unknown, label: string) {
  if (cond) console.log(`  ok   ${label}`);
  else {
    fails++;
    console.log(`  FAIL ${label}`);
  }
}

const profile: PatientProfile = {
  name: "Ada Okafor",
  phone: "08012345678",
  sex: "female",
  ageYears: 58,
  weightKg: 82,
  heightCm: 160,
  activityLevel: "light",
  goals: [],
  conditions: ["hypertension", "made_up"],
  medDosesPerDay: 2,
  medTimes: ["morning", "evening"],
  medRelation: "after",
  medTypes: ["metformin"],
  nutAllergies: null, heightEstimated: false, weightEstimated: false,
};

const reading = (id: number, mgdl: number, at: string, context: Reading["context"], mealCheckId: number | null): Reading => ({
  id,
  mealCheckId,
  valueRaw: mgdl,
  unit: "mgdl",
  mgdl,
  takenAt: at,
  context,
});

const meal: CheckedMeal = {
  id: 77,
  kind: "meal",
  label: "Eba, Egusi Soup, Fish",
  verdict: "green",
  checkedAt: "2026-11-20T12:05:00Z",
  startedAt: "2026-11-20T12:00:00Z",
  foodIds: ["eba", "egusi-soup", "fish"],
  sizes: ["normal", "less:0.5", "163g"],
  beforeReadings: [reading(1, 120, "2026-11-20T11:55:00Z", "before_meal", 77)],
  readings: [reading(2, 175, "2026-11-20T14:00:00Z", "after_meal", 77)],
} as CheckedMeal;

console.log("Patient");
const pat = patientResource({ id: "p-1", hospitalId: "h-1", hospitalNumber: "EKO-1", name: "Ada O", phone: null, profile, joinedAt: null });
const ids = pat.identifier as { system: string; value: string }[];
ok(pat.resourceType === "Patient" && pat.id === "p-1", "id is the hospital_patients id");
ok(ids[0].system === hospitalNumberSystem("h-1") && ids[0].value === "EKO-1", "hospital number first");
ok(pat.gender === "female", "sex -> gender");
ok((pat.telecom as { value: string }[])[0].value === "08012345678", "phone from profile");
const noNum = patientResource({ id: "p-2", hospitalId: "h-1", hospitalNumber: null, name: "Bola", phone: null, profile: null, joinedAt: null });
ok((noNum.identifier as unknown[]).length === 1 && !noNum.gender && !noNum.telecom, "no number, no profile: still valid");

console.log("Meal");
const m = mealResource("p-1", meal);
const comps = m.component as { code: { coding: { code: string }[] }; valueString?: string; valueQuantity?: { value: number }; valueBoolean?: boolean }[];
const comp = (c: string) => comps.find((x) => x.code.coding[0].code === c);
ok(m.id === "meal-77" && m.effectiveDateTime === meal.startedAt, "meal id and start time");
ok(comp("food:eba")?.valueString === "The size Glufloat shows", "normal size words");
ok(comp("food:egusi-soup")?.valueString === "About half the size Glufloat shows", "half size words");
ok(comp("food:fish")?.valueString === "163 g", "grams kept");
ok(comp("sugar-before")?.valueQuantity?.value === 120, "before test");
ok(comp("sugar-after")?.valueQuantity?.value === 175, "after test");
ok(comp("sugar-change")?.valueQuantity?.value === 55, "change");
ok(comp("meal-test-complete")?.valueBoolean === true, "complete at 120 minutes");
ok(!JSON.stringify(m).match(/interpretation|"high"|"normal range"/i), "no grading");

console.log("Sugar test");
const g = glucoseResource("p-1", meal.readings[0], 77);
ok((g.code as { coding: { code: string }[] }).coding[0].code === "2339-0", "LOINC glucose");
ok((g.valueQuantity as { unit: string }).unit === "mg/dL", "mg/dL");
ok((g.derivedFrom as { reference: string }[])[0].reference === "Observation/meal-77", "points to its meal");
const loose = glucoseResource("p-1", reading(9, 6.5 * 18.0156, "2026-11-21T07:00:00Z", null, null), null);
ok(!loose.derivedFrom && String((loose.code as { text: string }).text).includes("Not tied"), "loose test");
ok(!("interpretation" in g), "no interpretation field");

console.log("Whole record");
const all = recordResources("p-1", profile, {
  meals: [meal],
  loose: [reading(9, 110, "2026-11-21T07:00:00Z", "other", null)],
  weights: [{ kg: 82, at: "2026-11-01T09:00:00Z" }],
  hba1cs: [{ id: 3, percent: 7.4, testedOn: "2026-10-30" }],
});
const count = (t: string, prefix: string) => all.filter((r) => r.resourceType === t && r.id.startsWith(prefix)).length;
ok(count("Observation", "meal-") === 1, "1 meal");
ok(count("Observation", "glucose-") === 3, "3 sugar tests (before, after, loose)");
ok(count("Observation", "weight-") === 1 && count("Observation", "hba1c-") === 1, "weight and HbA1c");
ok(count("Condition", "") === 1, "only known conditions (made_up dropped)");
ok(count("MedicationStatement", "") === 1, "medicine");
ok(new Set(all.map((r) => `${r.resourceType}/${r.id}`)).size === all.length, "every id unique");
ok(!JSON.stringify(all).toLowerCase().includes("chat"), "no chat");
const b = bundle(all, "x");
ok(b.total === all.length && b.entry.length === all.length, "bundle total");

console.log("Sugar tests, last 90 days");
const sum = recordResources("p-1", null, {
  meals: [],
  loose: [],
  weights: [],
  hba1cs: [],
  last90: [reading(1, 100, "2026-11-01T07:00:00Z", null, null), reading(2, 181, "2026-11-02T07:00:00Z", null, null), reading(3, 140, "2026-11-03T07:00:00Z", null, null)],
  now: new Date("2026-12-08T12:00:00Z"),
}).find((r) => r.id.startsWith("sugar-90d-"));
const sc = (sum?.component ?? []) as { code: { coding: { code: string }[] }; valueInteger?: number; valueQuantity?: { value: number } }[];
const sv = (c: string) => sc.find((x) => x.code.coding[0].code === c);
ok(sv("tests")?.valueInteger === 3, "tests 3");
ok(sv("average")?.valueQuantity?.value === 140, "average 140 (rounded like the dashboard)");
ok(sv("lowest")?.valueQuantity?.value === 100 && sv("highest")?.valueQuantity?.value === 181, "lowest 100, highest 181");
ok((sum?.effectivePeriod as { start: string }).start === "2026-09-09T12:00:00.000Z", "90 days back");
const empty = recordResources("p-1", null, { meals: [], loose: [], weights: [], hba1cs: [], last90: [] }).find((r) => r.id.startsWith("sugar-90d-"));
ok((empty?.component as unknown[]).length === 1, "no tests: count 0 only");

console.log("Dates");
const now = new Date("2026-12-08T12:00:00Z");
const d0 = dateWindow([], now);
ok(!("error" in d0) && Math.round((d0.to.getTime() - d0.from.getTime()) / 86400000) === 90, "default 90 days");
const d1 = dateWindow(["ge2026-11-01", "le2026-11-30"], now);
ok(!("error" in d1) && d1.from.toISOString() === "2026-11-01T00:00:00.000Z" && d1.to.toISOString() === "2026-12-01T00:00:00.000Z", "le includes the whole last day");
ok("error" in dateWindow(["ge2025-01-01"], now), "more than 366 days refused");
ok("error" in dateWindow(["soon"], now), "nonsense refused");
ok("error" in dateWindow(["ge2026-12-01", "le2026-11-01"], now), "backwards refused");

console.log("Words");
ok(sizeWords("more:2") === "About double the size Glufloat shows", "double");
ok(sizeWords(null) === "The size Glufloat shows", "no size");
ok(capabilityStatement().fhirVersion === "4.0.1", "capability statement");

if (fails) {
  console.log(`\n${fails} FAILED`);
  process.exit(1);
}
console.log("\nAll passed.");
