"use client";

import { useState } from "react";
import { Check, Copy, Link2 } from "lucide-react";

/**
 * Linking this patient to the hospital's own records system (EMR).
 *  - "Copy link for your hospital system": the address of this page, to paste
 *    on the same patient's page in their own system. It opens only for this
 *    hospital's staff who are signed in to Glufloat.
 *  - The hospital number: what their own system calls this patient, so the
 *    FHIR door (/api/fhir) can match the two. Any doctor, dietitian or admin
 *    here may set it.
 *  - Whether the patient said yes to sharing with the hospital's system.
 *    Nothing goes through the door until they do.
 */
export default function EmrCard({
  patientId,
  hid,
  firstName,
  link,
  hospitalNumber,
  share,
  shareAt,
  ready,
}: {
  patientId: string;
  hid: string | null;
  firstName: string;
  link: string;
  hospitalNumber: string | null;
  share: "yes" | "no" | null;
  shareAt: string | null;
  ready: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [num, setNum] = useState(hospitalNumber ?? "");
  const [saved, setSaved] = useState(hospitalNumber ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Older browsers: select a hidden box and copy it.
      const ta = document.createElement("textarea");
      ta.value = link;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  async function save() {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/hospital/patients", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: patientId, hid, action: "hospital_number", hospitalNumber: num }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (res?.ok) {
      const v = (data.hospital_number as string | null) ?? "";
      setNum(v);
      setSaved(v);
      setMsg({ ok: true, text: v ? "Saved." : "Hospital number removed." });
    } else {
      setMsg({ ok: false, text: (data.error as string) || "This did not save. Check your connection and try again." });
    }
  }

  const when = shareAt
    ? new Date(shareAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" })
    : null;

  return (
    <section className="mt-6 rounded-2xl border border-[#e3e9f1] bg-white p-5">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand/10 text-brand" aria-hidden>
          <Link2 className="h-4.5 w-4.5" />
        </span>
        <h2 className="font-display text-base font-bold text-ink">Your hospital records system</h2>
      </div>

      <p className="mt-3 text-sm text-ink-soft">
        Paste this link on {firstName}&apos;s page in your own hospital system. It opens this page for your staff who are signed in to Glufloat.
      </p>
      <button
        type="button"
        onClick={copy}
        className="mt-3 inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand/90"
      >
        {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
        {copied ? "Link copied" : "Copy link for your hospital system"}
      </button>
      <p className="mt-2 break-all text-xs text-ink/50">{link}</p>

      {ready && (
        <>
          <div className="mt-5 border-t border-[#e3e9f1] pt-4">
            <label htmlFor="hospital-number" className="text-sm font-semibold text-ink">
              Hospital number
            </label>
            <p className="text-xs text-ink-soft">The number your own system gives {firstName}, so both systems match the right person.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                id="hospital-number"
                value={num}
                maxLength={40}
                onChange={(e) => setNum(e.target.value)}
                placeholder="e.g. EKO-004512"
                className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand"
              />
              <button
                type="button"
                onClick={save}
                disabled={busy || num.trim() === saved}
                className="rounded-full bg-leaf px-4 py-2 text-sm font-semibold text-white transition hover:bg-leaf/90 disabled:opacity-50"
              >
                {busy ? "Saving..." : "Save number"}
              </button>
            </div>
            {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-leaf-deep" : "text-verdict-red"}`}>{msg.text}</p>}
          </div>

          <p className="mt-4 text-sm text-ink">
            <span className="font-semibold">Sharing with your hospital system: </span>
            {share === "yes"
              ? `${firstName} said yes${when ? ` on ${when}` : ""}.`
              : share === "no"
                ? `${firstName} said no${when ? ` on ${when}` : ""}. Nothing is shared.`
                : `${firstName} has not answered yet. Nothing is shared until they say yes in their Glufloat app.`}
          </p>
        </>
      )}
    </section>
  );
}
