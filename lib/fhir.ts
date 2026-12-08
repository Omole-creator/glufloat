import type { CheckedMeal } from "@/lib/history";
import type { Reading } from "@/lib/glucose";
import type { Hba1c } from "@/lib/hba1c";
import type { PatientProfile } from "@/lib/patientRecord";
import { mealTestFor } from "@/lib/mealResponse";
import { getFood } from "@/lib/search";
import { cleanFoodName, displayLabel } from "@/lib/foodName";

/**
 * Glufloat's half of a hospital records-system (EMR) link: turns one patient's
 * Glufloat record into FHIR R4 resources, the world standard most hospital
 * systems read. PURE (no database, no request), so `scripts/fhir-test.ts`
 * checks every shape with no server. The route that serves them is
 * app/api/fhir/[...path]/route.ts.
 *
 * What goes out: the patient (name, phone, hospital number, sex), every sugar
 * test (marked before or after a meal), every meal logged with the foods and
 * how much, the meal test result on that meal, weight, HbA1c, the health
 * conditions and diabetes medicine they told us. Chat messages and clinicians'
 * notes do NOT go out: they stay inside Glufloat.
 *
 * A number is never graded here either: no "high", no "normal", no
 * interpretation field. Same rule as the app.
 */

export const FHIR_VERSION = "4.0.1";
const BASE = "https://www.glufloat.com";
/** Glufloat's own codes, for things no standard code covers (a meal, a food). */
export const GF_SYSTEM = `${BASE}/fhir/CodeSystem/glufloat`;
/** The patient's id in Glufloat (hospital_patients.id). */
export const GF_PATIENT_SYSTEM = `${BASE}/fhir/patient-id`;
const LOINC = "http://loinc.org";
const SNOMED = "http://snomed.info/sct";
const UCUM = "http://unitsofmeasure.org";
const OBS_CATEGORY = "http://terminology.hl7.org/CodeSystem/observation-category";

/** The hospital's own patient numbers, one system per hospital. */
export function hospitalNumberSystem(hospitalId: string): string {
  return `${BASE}/fhir/hospital-number/${hospitalId}`;
}

type Resource = Record<string, unknown> & { resourceType: string; id: string };

export type FhirPatientInput = {
  /** hospital_patients.id: the FHIR Patient id. */
  id: string;
  hospitalId: string;
  hospitalNumber: string | null;
  name: string;
  phone: string | null;
  profile: PatientProfile | null;
  joinedAt: string | null;
};

function category(code: string, display: string) {
  return [{ coding: [{ system: OBS_CATEGORY, code, display }] }];
}

function subject(pid: string) {
  return { reference: `Patient/${pid}` };
}

export function patientResource(p: FhirPatientInput): Resource {
  const identifier: Record<string, unknown>[] = [
    { use: "secondary", system: GF_PATIENT_SYSTEM, value: p.id, type: { text: "Glufloat patient id" } },
  ];
  if (p.hospitalNumber) {
    identifier.unshift({
      use: "usual",
      system: hospitalNumberSystem(p.hospitalId),
      value: p.hospitalNumber,
      type: { text: "Hospital number" },
    });
  }
  const name = (p.profile?.name || p.name).trim();
  const parts = name.split(/\s+/);
  const out: Resource = {
    resourceType: "Patient",
    id: p.id,
    identifier,
    active: true,
    name: [{ text: name, ...(parts.length > 1 ? { family: parts[parts.length - 1], given: parts.slice(0, -1) } : { given: parts }) }],
  };
  const phone = p.profile?.phone || p.phone;
  if (phone) out.telecom = [{ system: "phone", value: phone, use: "mobile" }];
  const sex = p.profile?.sex;
  if (sex === "male" || sex === "female") out.gender = sex;
  if (p.profile?.ageYears) {
    out.extension = [{ url: `${BASE}/fhir/StructureDefinition/age-years`, valueInteger: p.profile.ageYears }];
  }
  return out;
}

const CONTEXT_WORDS: Record<string, string> = {
  before_meal: "Before a meal",
  after_meal: "After a meal",
  other: "Not tied to a meal",
};

/** One sugar test. `mealId` links an after-meal or before-meal test to its meal. */
export function glucoseResource(pid: string, r: Reading, mealId: number | null): Resource {
  const ctx = r.context ?? (mealId !== null ? "after_meal" : "other");
  const out: Resource = {
    resourceType: "Observation",
    id: `glucose-${r.id}`,
    status: "final",
    category: category("laboratory", "Laboratory"),
    code: {
      coding: [{ system: LOINC, code: "2339-0", display: "Glucose [Mass/volume] in Blood" }],
      text: `Blood sugar (${CONTEXT_WORDS[ctx] ?? "Not tied to a meal"})`,
    },
    subject: subject(pid),
    effectiveDateTime: r.takenAt,
    valueQuantity: { value: Math.round(r.mgdl), unit: "mg/dL", system: UCUM, code: "mg/dL" },
    component: [
      {
        code: { coding: [{ system: GF_SYSTEM, code: "timing", display: "When the test was taken" }] },
        valueCodeableConcept: { coding: [{ system: GF_SYSTEM, code: ctx, display: CONTEXT_WORDS[ctx] ?? ctx }] },
      },
      {
        code: { coding: [{ system: GF_SYSTEM, code: "as-typed", display: "Number the patient typed from their meter" }] },
        valueQuantity: {
          value: r.valueRaw,
          unit: r.unit === "mmol" ? "mmol/L" : "mg/dL",
          system: UCUM,
          code: r.unit === "mmol" ? "mmol/L" : "mg/dL",
        },
      },
    ],
    note: [{ text: "Home blood sugar test, typed in by the patient." }],
  };
  if (mealId !== null) out.derivedFrom = [{ reference: `Observation/meal-${mealId}` }];
  return out;
}

/** How much of a food, in words a clerk can read. Stored sizes: lib/mealResponse.ts. */
export function sizeWords(size: string | null | undefined): string {
  if (!size || size === "normal") return "The size Glufloat shows";
  if (size === "half" || size === "less:0.5") return "About half the size Glufloat shows";
  if (size === "less:0.75") return "A little less than the size Glufloat shows";
  if (size === "large" || size === "more:1.5") return "A little more than the size Glufloat shows";
  if (size === "more:2") return "About double the size Glufloat shows";
  if (size === "more:3") return "More than double the size Glufloat shows";
  if (/^\d+(\.\d+)?g$/.test(size)) return size.replace("g", " g");
  return size;
}

const VERDICT_WORDS: Record<string, string> = {
  green: "Green: good to eat",
  yellow: "Yellow: eat with care",
  red: "Red: better to skip",
};

/** One meal logged as eaten, with its foods and, if there is one, its meal test. */
export function mealResource(pid: string, m: CheckedMeal): Resource {
  const components: Record<string, unknown>[] = [];
  const ids = m.foodIds ?? [];
  ids.forEach((fid, i) => {
    const f = getFood(fid);
    components.push({
      code: { coding: [{ system: GF_SYSTEM, code: `food:${fid}`, display: f ? cleanFoodName(f.name) : fid }] },
      valueString: sizeWords(m.sizes?.[i]),
    });
  });
  if (m.verdict && VERDICT_WORDS[m.verdict]) {
    components.push({
      code: { coding: [{ system: GF_SYSTEM, code: "colour", display: "Glufloat colour for this meal" }] },
      valueCodeableConcept: { coding: [{ system: GF_SYSTEM, code: m.verdict, display: VERDICT_WORDS[m.verdict] }] },
    });
  }
  const t = mealTestFor({
    id: m.id,
    kind: m.kind,
    label: m.label,
    checkedAt: m.checkedAt,
    startedAt: m.startedAt,
    before: m.beforeReadings,
    after: m.readings,
  });
  const mg = (v: number) => ({ value: Math.round(v), unit: "mg/dL", system: UCUM, code: "mg/dL" });
  if (t.before) {
    components.push({
      code: { coding: [{ system: GF_SYSTEM, code: "sugar-before", display: "Sugar before eating" }] },
      valueQuantity: mg(t.before.mgdl),
    });
  }
  if (t.after) {
    components.push({
      code: {
        coding: [{ system: GF_SYSTEM, code: "sugar-after", display: "Sugar after eating" }],
        text: t.minutesAfter !== null ? `Sugar ${t.minutesAfter} minutes after eating` : "Sugar after eating",
      },
      valueQuantity: mg(t.after.mgdl),
    });
  }
  if (t.change !== null) {
    components.push({
      code: { coding: [{ system: GF_SYSTEM, code: "sugar-change", display: "Change in sugar (after minus before)" }] },
      valueQuantity: mg(t.change),
    });
  }
  if (t.before || t.after) {
    components.push({
      code: { coding: [{ system: GF_SYSTEM, code: "meal-test-complete", display: "Full meal test (before, and 90 to 180 minutes after)" }] },
      valueBoolean: t.complete,
    });
  }
  return {
    resourceType: "Observation",
    id: `meal-${m.id}`,
    status: "final",
    category: [{ coding: [{ system: GF_SYSTEM, code: "food", display: "Food eaten" }], text: "Food eaten" }],
    code: { coding: [{ system: GF_SYSTEM, code: "meal", display: "Meal eaten" }], text: "Meal eaten" },
    subject: subject(pid),
    effectiveDateTime: m.startedAt ?? m.checkedAt,
    issued: m.checkedAt,
    valueString: displayLabel(m.label),
    ...(components.length ? { component: components } : {}),
    note: [{ text: "Logged by the patient in Glufloat." }],
  };
}

export function weightResource(pid: string, w: { kg: number; at: string }, i: number): Resource {
  return {
    resourceType: "Observation",
    id: `weight-${new Date(w.at).getTime()}-${i}`,
    status: "final",
    category: category("vital-signs", "Vital Signs"),
    code: { coding: [{ system: LOINC, code: "29463-7", display: "Body weight" }], text: "Body weight" },
    subject: subject(pid),
    effectiveDateTime: w.at,
    valueQuantity: { value: w.kg, unit: "kg", system: UCUM, code: "kg" },
    note: [{ text: "Typed in by the patient." }],
  };
}

export function hba1cResource(pid: string, h: Hba1c): Resource {
  return {
    resourceType: "Observation",
    id: `hba1c-${h.id}`,
    status: "final",
    category: category("laboratory", "Laboratory"),
    code: {
      coding: [{ system: LOINC, code: "4548-4", display: "Hemoglobin A1c/Hemoglobin.total in Blood" }],
      text: "HbA1c",
    },
    subject: subject(pid),
    effectiveDate: h.testedOn,
    valueQuantity: { value: h.percent, unit: "%", system: UCUM, code: "%" },
    note: [{ text: "Result typed in by the patient." }],
  };
}

const CONDITIONS: Record<string, { code: string; display: string }> = {
  hypertension: { code: "38341003", display: "Hypertensive disorder" },
  high_cholesterol: { code: "55822004", display: "Hyperlipidemia" },
  kidney_disease: { code: "709044004", display: "Chronic kidney disease" },
};

/** What the patient told Glufloat. Marked "unconfirmed": nobody diagnosed it here. */
export function conditionResources(pid: string, profile: PatientProfile | null): Resource[] {
  return (profile?.conditions ?? [])
    .filter((c) => CONDITIONS[c])
    .map((c) => ({
      resourceType: "Condition",
      id: `condition-${pid.slice(0, 8)}-${c}`,
      clinicalStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-clinical", code: "active" }] },
      verificationStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-ver-status", code: "unconfirmed" }] },
      code: { coding: [{ system: SNOMED, ...CONDITIONS[c] }], text: CONDITIONS[c].display },
      subject: subject(pid),
      note: [{ text: "Told to Glufloat by the patient." }],
    }));
}

const MED_WORDS: Record<string, string> = {
  metformin: "Metformin",
  sulfonylurea: "Glimepiride, gliclazide or glibenclamide",
  insulin: "Insulin injection",
  other: "Another diabetes medicine",
  unknown: "Diabetes medicine (patient does not know the name)",
};

export function medicationResources(pid: string, profile: PatientProfile | null): Resource[] {
  if (!profile || !profile.medDosesPerDay) return [];
  const types = profile.medTypes.length ? profile.medTypes : ["unknown"];
  const when = [
    `${profile.medDosesPerDay} time${profile.medDosesPerDay === 1 ? "" : "s"} a day`,
    profile.medTimes.length ? profile.medTimes.join(", ") : null,
    profile.medRelation ? `${profile.medRelation} food` : null,
  ]
    .filter(Boolean)
    .join("; ");
  return types.map((t) => ({
    resourceType: "MedicationStatement",
    id: `med-${pid.slice(0, 8)}-${t}`,
    status: "active",
    medicationCodeableConcept: { text: MED_WORDS[t] ?? t },
    subject: subject(pid),
    dosage: [{ text: when }],
    note: [{ text: "Told to Glufloat by the patient." }],
  }));
}

/**
 * "Sugar tests, last 90 days", exactly as the patient's page on the Glufloat
 * dashboard shows it (PatientDetail.tsx): how many tests, the average, the
 * lowest and the highest, over every test in the 90 days up to `end`.
 * Plain numbers, never graded.
 */
export function sugarSummaryResource(pid: string, readings: Reading[], end: Date): Resource {
  const v = readings.map((r) => r.mgdl);
  const mg = (x: number) => ({ value: Math.round(x), unit: "mg/dL", system: UCUM, code: "mg/dL" });
  const comp = (code: string, display: string, value: Record<string, unknown>) => ({
    code: { coding: [{ system: GF_SYSTEM, code, display }], text: display },
    ...value,
  });
  const components = [comp("tests", "Tests", { valueInteger: v.length })];
  if (v.length) {
    components.push(
      comp("average", "Average", { valueQuantity: mg(v.reduce((a, x) => a + x, 0) / v.length) }),
      comp("lowest", "Lowest", { valueQuantity: mg(Math.min(...v)) }),
      comp("highest", "Highest", { valueQuantity: mg(Math.max(...v)) }),
    );
  }
  return {
    resourceType: "Observation",
    id: `sugar-90d-${pid.slice(0, 8)}`,
    status: "final",
    category: category("laboratory", "Laboratory"),
    code: {
      coding: [{ system: GF_SYSTEM, code: "sugar-summary-90d", display: "Sugar tests, last 90 days" }],
      text: "Sugar tests, last 90 days",
    },
    subject: subject(pid),
    effectivePeriod: { start: new Date(end.getTime() - 90 * 86400000).toISOString(), end: end.toISOString() },
    issued: end.toISOString(),
    component: components,
    note: [{ text: "Worked out by Glufloat from the patient's home sugar tests." }],
  };
}

export type PatientRecordInput = {
  meals: CheckedMeal[];
  loose: Reading[];
  weights: { kg: number; at: string }[];
  hba1cs: Hba1c[];
  /** Every sugar test in the 90 days up to now, for the summary. */
  last90?: Reading[];
  /** When the 90 days end (now). */
  now?: Date;
};

/** Everything about one patient, as resources. Sugar tests on a meal point back to it. */
export function recordResources(pid: string, profile: PatientProfile | null, rec: PatientRecordInput): Resource[] {
  const out: Resource[] = [];
  for (const m of rec.meals) {
    out.push(mealResource(pid, m));
    for (const r of [...m.beforeReadings, ...m.readings]) out.push(glucoseResource(pid, r, m.id));
  }
  for (const r of rec.loose) out.push(glucoseResource(pid, r, null));
  rec.weights.forEach((w, i) => out.push(weightResource(pid, w, i)));
  for (const h of rec.hba1cs) out.push(hba1cResource(pid, h));
  if (rec.last90) out.push(sugarSummaryResource(pid, rec.last90, rec.now ?? new Date()));
  out.push(...conditionResources(pid, profile), ...medicationResources(pid, profile));
  return out;
}

/** The one date a resource is "about", for sorting and date filters. */
export function resourceDate(r: Resource): string | null {
  return (
    (r.effectiveDateTime as string) ??
    (r.effectiveDate as string) ??
    ((r.effectivePeriod as { end?: string } | undefined)?.end ?? null)
  );
}

export function bundle(resources: Resource[], selfUrl: string, type: "searchset" | "collection" = "searchset") {
  return {
    resourceType: "Bundle",
    type,
    total: resources.length,
    timestamp: new Date().toISOString(),
    link: [{ relation: "self", url: selfUrl }],
    entry: resources.map((r) => ({
      fullUrl: `${BASE}/api/fhir/${r.resourceType}/${r.id}`,
      resource: r,
      ...(type === "searchset" ? { search: { mode: "match" } } : {}),
    })),
  };
}

export function outcome(code: string, text: string) {
  return {
    resourceType: "OperationOutcome",
    issue: [{ severity: "error", code, diagnostics: text }],
  };
}

/** What this door can do, for GET /api/fhir/metadata. */
export function capabilityStatement() {
  const read = (type: string, params: { name: string; type: string; documentation: string }[]) => ({
    type,
    interaction: [{ code: "read" }, { code: "search-type" }],
    searchParam: params,
  });
  const patientParam = { name: "patient", type: "reference", documentation: "The Patient id (required)." };
  const dateParam = { name: "date", type: "date", documentation: "ge/le/gt/lt a date. Default: the last 90 days. At most 366 days per request." };
  return {
    resourceType: "CapabilityStatement",
    status: "active",
    date: "2026-12-08",
    publisher: "Glufloat",
    kind: "instance",
    software: { name: "Glufloat FHIR door" },
    implementation: { description: "Glufloat patient records for a hospital's own records system", url: `${BASE}/api/fhir` },
    fhirVersion: FHIR_VERSION,
    format: ["application/fhir+json"],
    rest: [
      {
        mode: "server",
        security: {
          description:
            "Send 'Authorization: Bearer <key>'. Each hospital gets its own key from Glufloat. A key only sees that hospital's patients who said yes to sharing.",
        },
        resource: [
          read("Patient", [
            { name: "identifier", type: "token", documentation: "The hospital number, or system|value." },
            { name: "_id", type: "token", documentation: "The Glufloat Patient id." },
          ]),
          read("Observation", [
            patientParam,
            dateParam,
            { name: "code", type: "token", documentation: "glucose, meal, weight, hba1c or summary (or the LOINC code)." },
          ]),
          read("Condition", [patientParam]),
          read("MedicationStatement", [patientParam]),
        ],
        operation: [{ name: "everything", definition: "http://hl7.org/fhir/OperationDefinition/Patient-everything" }],
      },
    ],
  };
}

/** `?code=` words a hospital's IT may send, and the resource id prefixes they match. */
export const CODE_FILTER: Record<string, string> = {
  glucose: "glucose-",
  "2339-0": "glucose-",
  meal: "meal-",
  weight: "weight-",
  "29463-7": "weight-",
  hba1c: "hba1c-",
  "4548-4": "hba1c-",
  summary: "sugar-90d-",
};

/** Read FHIR date params (date=ge2026-11-01&date=le2026-11-30) into a window. */
export function dateWindow(
  values: string[],
  now = new Date(),
): { from: Date; to: Date } | { error: string } {
  let from: Date | null = null;
  let to: Date | null = null;
  for (const v of values) {
    const m = /^(ge|gt|le|lt|eq)?(\d{4}-\d{2}-\d{2}(?:T[\d:.]+(?:Z|[+-]\d{2}:\d{2})?)?)$/.exec(v);
    if (!m) return { error: `Could not read date "${v}". Use e.g. date=ge2026-11-01.` };
    const d = new Date(m[2].length === 10 ? `${m[2]}T00:00:00Z` : m[2]);
    if (Number.isNaN(d.getTime())) return { error: `Could not read date "${v}".` };
    const op = m[1] ?? "eq";
    if (op === "ge" || op === "gt") from = d;
    else if (op === "le" || op === "lt") to = m[2].length === 10 && op === "le" ? new Date(d.getTime() + 86400000) : d;
    else {
      from = d;
      to = new Date(d.getTime() + 86400000);
    }
  }
  const end = to ?? now;
  const start = from ?? new Date(end.getTime() - 90 * 86400000);
  if (start >= end) return { error: "The start date must be before the end date." };
  if (end.getTime() - start.getTime() > 366 * 86400000) return { error: "Ask for at most 366 days at a time." };
  return { from: start, to: end };
}
