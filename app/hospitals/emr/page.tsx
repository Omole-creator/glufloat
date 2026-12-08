import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Connect Glufloat to your hospital records system",
  description: "How a hospital's own records system (EMR) reads its patients' Glufloat records through a standard FHIR connection.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/hospitals/emr" },
};

const H2 = "mt-10 font-display text-xl font-bold text-ink";
const P = "mt-3 text-[15px] leading-relaxed text-ink-soft";
const CODE = "mt-3 overflow-x-auto rounded-xl bg-[#0B2E5C] p-4 text-[13px] leading-relaxed text-white";

/**
 * The guide a hospital's IT team reads (2026-12-08). The door itself is
 * app/api/fhir/[...path]/route.ts; keep the two in step.
 */
export default function EmrGuide() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-28 sm:pt-32">
        <p className="text-xs font-bold uppercase tracking-[0.1em] text-brand">For hospital IT teams</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          Connect Glufloat To Your Hospital Records System
        </h1>
        <p className={P}>
          Your doctors can see each patient&apos;s Glufloat record inside your own records system (EMR). There are two ways, and you can use both.
        </p>

        <h2 className={H2}>1. A link on each patient&apos;s page</h2>
        <p className={P}>
          On each patient&apos;s page in your Glufloat dashboard, tap <b>Copy link for your hospital system</b>. Paste it on the same patient&apos;s page in your
          own system. A doctor taps it and the full Glufloat record opens: sugar tests, meals, graphs, flags, notes and chat. It needs nothing from your
          system except a place to put a link. It opens only for your staff who are signed in to Glufloat.
        </p>

        <h2 className={H2}>2. Read the data into your own system (FHIR)</h2>
        <p className={P}>
          Glufloat gives out each patient&apos;s record in FHIR R4 (JSON), the world standard for health records. Your system asks; Glufloat answers. It is
          read-only: your system cannot change anything in Glufloat.
        </p>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] text-ink-soft">
          <li>
            <b>Patient</b>: name, phone, sex, age, your hospital number.
          </li>
          <li>
            <b>Observation</b>: every sugar test (LOINC 2339-0, mg/dL, marked before or after a meal), every meal eaten with its foods and how much, the
            meal test (sugar before, 2 hours after, the change), weight (29463-7) and HbA1c (4548-4).
          </li>
          <li>
            <b>Sugar tests, last 90 days</b>: the number of tests, the average, the lowest and the highest, the same numbers your Glufloat dashboard shows.
          </li>
          <li>
            <b>Condition</b> and <b>MedicationStatement</b>: what the patient told Glufloat (marked unconfirmed).
          </li>
        </ul>
        <p className={P}>Chat messages and clinicians&apos; notes are not sent. They stay in Glufloat.</p>

        <h2 className={H2}>Who can be read</h2>
        <p className={P}>
          Only your hospital&apos;s patients who said <b>yes</b> in their own Glufloat app. Each patient is asked once, and can stop it any time. A patient
          who says no, or has not answered, cannot be read.
        </p>

        <h2 className={H2}>Your key</h2>
        <p className={P}>
          Glufloat gives your hospital a secret key. Send it with every request. Keep it on your server only, never in a browser or a phone app. If it
          leaks, tell us and we switch it off at once.
        </p>
        <pre className={CODE}>{`Authorization: Bearer gfemr_XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
Accept: application/fhir+json`}</pre>

        <h2 className={H2}>Requests</h2>
        <pre className={CODE}>{`Base: https://www.glufloat.com/api/fhir

GET /metadata                                  what this connection can do (no key)
GET /Patient                                   every patient who said yes
GET /Patient?identifier=EKO-004512             find one by your hospital number
GET /Patient/{id}
GET /Patient/{id}/$everything                  the whole record, last 90 days
GET /Patient/{id}/$everything?date=ge2026-11-01&date=le2026-11-30
GET /Observation?patient={id}&code=glucose     only sugar tests
GET /Observation?patient={id}&code=meal        only meals
GET /Observation?patient={id}&code=weight,hba1c
GET /Observation?patient={id}&code=summary     tests, average, lowest, highest (90 days)
GET /Condition?patient={id}
GET /MedicationStatement?patient={id}`}</pre>
        <p className={P}>
          Dates: <code>date=ge…</code> and <code>date=le…</code>. With no date you get the last 90 days. Ask for at most 366 days at a time. Errors come back
          as a FHIR OperationOutcome: 401 (no or wrong key), 403 (your Glufloat plan is closed), 404 (no such patient, or they have not said yes), 400 (a
          wrong request).
        </p>

        <h2 className={H2}>Try it</h2>
        <pre className={CODE}>{`curl -H "Authorization: Bearer <your key>" \\
     "https://www.glufloat.com/api/fhir/Patient?identifier=EKO-004512"`}</pre>
        <p className={P}>
          Every read is logged (which key, which patient, when). Before you go live we can give you a test key that only sees made-up patients.
        </p>

        <h2 className={H2}>Questions</h2>
        <p className={P}>
          Call or WhatsApp 0904 874 4395, or email <a className="text-brand underline" href="mailto:support@glufloat.com">support@glufloat.com</a>.
        </p>
      </main>
      <Footer />
    </>
  );
}
