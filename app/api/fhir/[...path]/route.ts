import { createAdminClient } from "@/lib/supabase/server";
import {
  CODE_FILTER,
  bundle,
  capabilityStatement,
  dateWindow,
  hospitalNumberSystem,
  outcome,
  patientResource,
  recordResources,
  resourceDate,
} from "@/lib/fhir";
import { patientProfile } from "@/lib/patientRecord";
import { authEmrRequest, emrReady, logEmrAccess, readPatientRecord, sharedPatients, type EmrAuth, type SharedPatient } from "@/lib/emrServer";

export const dynamic = "force-dynamic";

/**
 * The FHIR door a hospital's own records system (EMR) reads from. Read-only.
 * Rules in lib/emrServer.ts (who may read) and lib/fhir.ts (the shapes).
 *
 *   GET /api/fhir/metadata                       what the door can do (no key)
 *   GET /api/fhir/Patient                        patients who said yes
 *   GET /api/fhir/Patient?identifier=EKO-123     find by hospital number
 *   GET /api/fhir/Patient/{id}
 *   GET /api/fhir/Patient/{id}/$everything       the whole record (date window)
 *   GET /api/fhir/Observation?patient={id}[&code=glucose|meal|weight|hba1c|summary][&date=ge..]
 *   GET /api/fhir/Condition?patient={id}
 *   GET /api/fhir/MedicationStatement?patient={id}
 */

const JSON_TYPE = "application/fhir+json; charset=utf-8";

function reply(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": JSON_TYPE, "Cache-Control": "no-store" },
  });
}

function fail(status: number, code: string, text: string): Response {
  return reply(outcome(code, text), status);
}

function patientRes(auth: EmrAuth, p: SharedPatient, profile: Awaited<ReturnType<typeof readPatientRecord>>["profile"] | null) {
  return patientResource({
    id: p.id,
    hospitalId: auth.hospital.id,
    hospitalNumber: p.hospital_number,
    name: p.name,
    phone: p.phone,
    profile,
    joinedAt: p.joined_at,
  });
}

export async function GET(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const url = new URL(request.url);
  const self = url.toString();
  const [type, id, op] = path;

  if (type === "metadata" && path.length === 1) return reply(capabilityStatement());

  const admin = createAdminClient();
  if (!(await emrReady(admin))) return fail(503, "transient", "This connection is not switched on yet.");
  const auth = await authEmrRequest(admin, request);
  if (auth === "closed") return fail(403, "forbidden", "This hospital's Glufloat plan is closed.");
  if (!auth) return fail(401, "login", "Send a valid key: 'Authorization: Bearer <key>'.");

  const resource = path.join("/");
  const done = async (res: Response, patientRowId: string | null = null) => {
    await logEmrAccess(admin, auth, resource + (url.search || ""), res.status, patientRowId);
    return res;
  };

  // Which patient a search asks about.
  const patientParam = (url.searchParams.get("patient") ?? url.searchParams.get("subject") ?? "").replace(/^Patient\//, "");
  const window = () => dateWindow(url.searchParams.getAll("date"));

  if (type === "Patient") {
    if (!id) {
      // identifier=EKO-123 or identifier=<system>|EKO-123
      const ident = url.searchParams.get("identifier");
      let hospitalNumber: string | undefined;
      if (ident) {
        const bar = ident.lastIndexOf("|");
        const system = bar >= 0 ? ident.slice(0, bar) : "";
        if (system && system !== hospitalNumberSystem(auth.hospital.id)) return done(reply(bundle([], self)));
        hospitalNumber = (bar >= 0 ? ident.slice(bar + 1) : ident).trim();
        if (!hospitalNumber) return done(fail(400, "invalid", "identifier is empty."));
      }
      const byId = url.searchParams.get("_id") ?? undefined;
      const rows = await sharedPatients(admin, auth.hospital.id, { id: byId, hospitalNumber });
      return done(reply(bundle(rows.map((p) => patientRes(auth, p, null)), self)));
    }
    const [p] = await sharedPatients(admin, auth.hospital.id, { id });
    if (!p) return done(fail(404, "not-found", "No patient with this id has agreed to share with your hospital."));
    if (!op) {
      return done(reply(patientRes(auth, p, await patientProfile(admin, p.user_id))), p.id);
    }
    if (op === "$everything" && path.length === 3) {
      const w = window();
      if ("error" in w) return done(fail(400, "invalid", w.error), p.id);
      const rec = await readPatientRecord(admin, p.user_id, w.from, w.to);
      const all = [patientRes(auth, p, rec.profile), ...recordResources(p.id, rec.profile, rec)];
      return done(reply(bundle(all, self, "collection")), p.id);
    }
    return done(fail(404, "not-supported", `Unknown path: ${resource}`));
  }

  if (type === "Observation" || type === "Condition" || type === "MedicationStatement") {
    if (id) return done(fail(400, "not-supported", `Read ${type} by searching with ?patient=<id>.`));
    if (!patientParam) return done(fail(400, "required", "Add ?patient=<Patient id>."));
    const [p] = await sharedPatients(admin, auth.hospital.id, { id: patientParam });
    if (!p) return done(fail(404, "not-found", "No patient with this id has agreed to share with your hospital."));
    const w = window();
    if ("error" in w) return done(fail(400, "invalid", w.error), p.id);
    const rec = await readPatientRecord(admin, p.user_id, w.from, w.to);
    let list = recordResources(p.id, rec.profile, rec).filter((r) => r.resourceType === type);
    const codes = (url.searchParams.get("code") ?? "")
      .split(",")
      .map((c) => c.trim().replace(/^http:\/\/loinc\.org\|/, ""))
      .filter(Boolean);
    if (type === "Observation" && codes.length) {
      const prefixes = codes.map((c) => CODE_FILTER[c]);
      if (prefixes.some((x) => !x)) return done(fail(400, "invalid", "code must be glucose, meal, weight, hba1c or summary."), p.id);
      list = list.filter((r) => prefixes.some((x) => r.id.startsWith(x)));
    }
    list.sort((a, b) => (resourceDate(b) ?? "").localeCompare(resourceDate(a) ?? ""));
    return done(reply(bundle(list, self)), p.id);
  }

  return done(fail(404, "not-supported", `Unknown path: ${resource}`));
}
