/**
 * A demo hospital with made-up patients, to show a hospital's IT team the
 * records-system (EMR) connection working (emr-schema.sql, #46 must be run).
 *
 *   node scripts/emr-demo.mjs           make it (or refresh it): prints a staff
 *                                       login, the patient links and a NEW key
 *   node scripts/emr-demo.mjs --delete  remove everything it made
 *
 * Every account is @glufloat.com, so admin numbers, Mailyte and the creator
 * counts already leave them out (lib/internalAccounts.ts). The patients' data
 * is invented: no real person.
 *
 * Needs SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_URL in .env.local.
 */
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
    }),
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const HOSPITAL_CODE = "EMRDEMO";
const HOSPITAL_NAME = "Glufloat Demo Hospital";
const STAFF_EMAIL = "emr-demo-doctor@glufloat.com";
const PATIENTS = [
  { email: "emr-demo-ada@glufloat.com", name: "Ada Demo", phone: "08000000101", number: "DEMO-0001", sex: "female", age: 58, kg: 84, cm: 160, base: 150, conditions: ["hypertension"], med: ["metformin"] },
  { email: "emr-demo-bola@glufloat.com", name: "Bola Demo", phone: "08000000102", number: "DEMO-0002", sex: "male", age: 63, kg: 77, cm: 172, base: 175, conditions: [], med: ["sulfonylurea"] },
];

async function userByEmail(email) {
  for (let page = 1; page < 20; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = data.users.find((x) => x.email === email);
    if (u) return u;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function remove() {
  const { data: h } = await db.from("hospitals").select("id").eq("code", HOSPITAL_CODE).maybeSingle();
  if (h) {
    const { error } = await db.from("hospitals").delete().eq("id", h.id);
    if (error) throw error;
    console.log("Deleted the demo hospital (its keys, log, staff and patient list go with it).");
  }
  for (const email of [STAFF_EMAIL, ...PATIENTS.map((p) => p.email)]) {
    const u = await userByEmail(email);
    if (u) {
      const { error } = await db.auth.admin.deleteUser(u.id);
      if (error) throw error;
      console.log(`Deleted ${email} and everything it saved.`);
    }
  }
}

async function ensureUser(email, name, phone, password) {
  let u = await userByEmail(email);
  if (!u) {
    // The database refuses new @glufloat.com accounts; open it for 2 minutes (own-email-block-schema.sql).
    await db.from("app_settings").upsert({ key: "own_accounts_open", value: { until: new Date(Date.now() + 120000).toISOString() } });
    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name, phone },
    });
    if (error) throw error;
    u = data.user;
  } else if (password) {
    await db.auth.admin.updateUserById(u.id, { password });
  }
  return u;
}

const day = 86400000;
const iso = (t) => new Date(t).toISOString();
const MEALS = [
  { label: "Oat Swallow, Efo Riro Soup, Fish", ids: ["oat-swallow", "efo-riro", "fish"], verdict: "green", rise: 25 },
  { label: "Eba, Egusi Soup, Chicken", ids: ["garri-eba", "egusi-soup", "chicken"], verdict: "green", rise: 60 },
  { label: "Beans Porridge, Fish", ids: ["beans-porridge", "fish"], verdict: "green", rise: 30 },
  { label: "Jollof Rice, Fish, Salad", ids: ["jollof-rice", "fish", "coleslaw"], verdict: "green", rise: 55 },
  { label: "Boiled Eggs, Oats", ids: ["eggs", "oats"], verdict: "green", rise: 20 },
];

async function seedPatient(p, uid) {
  // Start clean each run, so the demo always looks the same.
  for (const t of ["glucose_readings", "meal_checks", "weight_history", "hba1c_results"]) await db.from(t).delete().eq("user_id", uid);
  await db
    .from("profiles")
    .update({
      name: p.name,
      phone: p.phone,
      sex: p.sex,
      age_years: p.age,
      weight_kg: p.kg,
      height_cm: p.cm,
      activity_level: "light",
      conditions: p.conditions,
      med_doses_per_day: 2,
      med_times: ["morning", "evening"],
      med_relation_to_food: "after",
      med_types: p.med,
      trial_start: iso(Date.now() - 2 * day),
    })
    .eq("id", uid);

  const now = Date.now();
  let n = 0;
  for (let d = 60; d >= 1; d -= 2) {
    const m = MEALS[(d / 2 + p.base) % MEALS.length];
    const start = now - d * day - ((d % 3) * 5 + 1) * 3600000;
    const { data: row, error } = await db
      .from("meal_checks")
      .insert({ user_id: uid, kind: "meal", label: m.label, verdict: m.verdict, checked_at: iso(start + 5 * 60000), started_at: iso(start), food_ids: m.ids, sizes: m.ids.map(() => "normal") })
      .select("id")
      .single();
    if (error) throw error;
    const before = p.base - 20 + ((d * 7) % 30);
    const readings = [{ user_id: uid, meal_check_id: row.id, value_raw: before, unit: "mgdl", mgdl: before, taken_at: iso(start - 5 * 60000), context: "before_meal" }];
    if (d % 4 === 0) {
      const after = before + m.rise + ((d * 3) % 15);
      readings.push({ user_id: uid, meal_check_id: row.id, value_raw: after, unit: "mgdl", mgdl: after, taken_at: iso(start + 120 * 60000), context: "after_meal" });
    }
    const { error: rErr } = await db.from("glucose_readings").insert(readings);
    if (rErr) throw rErr;
    n++;
  }
  // A few fasting tests with no meal, typed in mmol/L like many meters show.
  const loose = [10, 25, 40].map((d) => {
    const mmol = Math.round(((p.base - 30) / 18.0156) * 10) / 10;
    return { user_id: uid, value_raw: mmol, unit: "mmol", mgdl: Math.round(mmol * 18.0156 * 10) / 10, taken_at: iso(now - d * day - 6 * 3600000), context: "other" };
  });
  await db.from("glucose_readings").insert(loose);
  await db.from("weight_history").insert([
    { user_id: uid, weight_kg: p.kg + 2, recorded_at: iso(now - 70 * day) },
    { user_id: uid, weight_kg: p.kg + 1, recorded_at: iso(now - 40 * day) },
    { user_id: uid, weight_kg: p.kg, recorded_at: iso(now - 8 * day) },
  ]);
  await db.from("hba1c_results").insert([{ user_id: uid, percent: p.base > 160 ? 8.1 : 7.2, tested_on: iso(now - 45 * day).slice(0, 10) }]);
  return n;
}

async function make() {
  const ready = await db.from("emr_keys").select("id").limit(1);
  if (ready.error) {
    console.log("Run supabase/emr-schema.sql (#46) in the Supabase SQL editor first.");
    process.exit(1);
  }
  let { data: h } = await db.from("hospitals").select("*").eq("code", HOSPITAL_CODE).maybeSingle();
  if (!h) {
    const ins = await db
      .from("hospitals")
      .insert({
        code: HOSPITAL_CODE,
        name: HOSPITAL_NAME,
        kind: "hospital",
        status: "pilot",
        plan: "pilot",
        seats: 20,
        access_until: "2999-01-01T00:00:00Z",
        contact_name: "Glufloat",
        contact_email: STAFF_EMAIL,
        approved_at: new Date().toISOString(),
      })
      .select("*")
      .single();
    if (ins.error) throw ins.error;
    h = ins.data;
  }

  const password = `Demo-${randomBytes(4).toString("hex")}`;
  const staff = await ensureUser(STAFF_EMAIL, "Dr Demo", "08000000100", password);
  await db.from("hospital_staff").upsert({ hospital_id: h.id, user_id: staff.id, role: "doctor", name: "Dr Demo", phone: "08000000100" });

  const links = [];
  for (const p of PATIENTS) {
    const u = await ensureUser(p.email, p.name, p.phone, `Demo-${randomBytes(6).toString("hex")}`);
    let { data: row } = await db.from("hospital_patients").select("id").eq("hospital_id", h.id).eq("user_id", u.id).neq("status", "removed").maybeSingle();
    if (!row) {
      const ins = await db
        .from("hospital_patients")
        .insert({ hospital_id: h.id, user_id: u.id, name: p.name, phone: p.phone, email: p.email, status: "active", confirmed: true, joined_at: new Date().toISOString() })
        .select("id")
        .single();
      if (ins.error) throw ins.error;
      row = ins.data;
    }
    const up = await db
      .from("hospital_patients")
      .update({ hospital_number: p.number, emr_share: "yes", emr_share_at: new Date().toISOString(), status: "active" })
      .eq("id", row.id);
    if (up.error) throw up.error;
    const meals = await seedPatient(p, u.id);
    links.push({ ...p, id: row.id, meals });
  }

  // A fresh key every run; older demo keys are switched off.
  await db.from("emr_keys").update({ revoked_at: new Date().toISOString() }).eq("hospital_id", h.id).is("revoked_at", null);
  const key = "gfemr_" + randomBytes(48).toString("base64url").replace(/[-_]/g, "").slice(0, 40);
  const k = await db
    .from("emr_keys")
    .insert({ hospital_id: h.id, name: "Demo key", key_hash: createHash("sha256").update(key).digest("hex"), key_hint: key.slice(-4) })
    .select("id")
    .single();
  if (k.error) throw k.error;

  console.log(`\n${HOSPITAL_NAME} is ready.\n`);
  console.log(`Staff login (doctor):  ${STAFF_EMAIL}  /  ${password}`);
  for (const p of links) {
    console.log(`\n${p.name}  hospital number ${p.number}  (${p.meals} meals)`);
    console.log(`  Glufloat link: https://www.glufloat.com/hospital/patients/${p.id}`);
    console.log(`  FHIR id:       ${p.id}`);
  }
  console.log(`\nDemo key (shown once): ${key}`);
  console.log(`\nTry: curl -H "Authorization: Bearer ${key}" "https://www.glufloat.com/api/fhir/Patient?identifier=DEMO-0001"`);
}

if (process.argv.includes("--delete")) await remove();
else await make();
