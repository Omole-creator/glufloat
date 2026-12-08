"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

type KeyRow = { id: string; name: string; key_hint: string; created_at: string; revoked_at: string | null; last_used_at: string | null };
type LogRow = { resource: string; status: number; at: string };

const nice = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" }) : "Never";

/**
 * The hospital's records-system (EMR) connection, from Glufloat's side
 * (emr-schema.sql, #46): make a key for their IT, switch it off or on, rename,
 * delete, and see the last reads. A new key is shown ONCE.
 */
export default function EmrKeysCard({ hospitalId, hospitalName }: { hospitalId: string; hospitalName: string }) {
  const [ready, setReady] = useState<boolean | null>(null);
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [log, setLog] = useState<LogRow[]>([]);
  const [name, setName] = useState(`${hospitalName} records system`);
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/hospitals/emr?hospital=${hospitalId}`, { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? await r.json() : null;
    setReady(d ? !!d.ready : false);
    setKeys(d?.keys ?? []);
    setLog(d?.log ?? []);
  }, [hospitalId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function call(method: string, body: object) {
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/admin/hospitals/emr", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) {
      setMsg((d.error as string) || "That did not work. Try again.");
      return null;
    }
    await load();
    return d;
  }

  return (
    <section className="rounded-2xl border border-[#e3e9f1] bg-white p-5 sm:p-6">
      <h2 className="font-display text-base font-bold text-ink sm:text-lg">Hospital records system (EMR)</h2>
      <p className="mt-0.5 text-xs text-ink-soft">
        Door: <code>https://www.glufloat.com/api/fhir</code> · guide: <a className="text-brand underline" href="/hospitals/emr" target="_blank">/hospitals/emr</a>
      </p>

      {ready === false && (
        <p className="mt-3 text-sm text-ink-soft">Waiting for the database update (emr-schema.sql, #46).</p>
      )}

      {ready && (
        <>
          {fresh && (
            <div className="mt-4 rounded-xl bg-leaf/10 p-4 ring-1 ring-inset ring-leaf/30">
              <p className="text-sm font-bold text-ink">Copy this key now. It will not be shown again.</p>
              <p className="mt-2 break-all font-mono text-sm text-ink">{fresh}</p>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(fresh).catch(() => {});
                  setCopied(true);
                }}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-leaf px-3 py-1.5 text-xs font-bold text-white"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy key"}
              </button>
              <button type="button" onClick={() => setFresh(null)} className="ml-3 text-xs font-semibold text-ink-soft">
                I have saved it
              </button>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              aria-label="Key name"
              className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const d = await call("POST", { hospitalId, name });
                if (d?.key) {
                  setFresh(d.key as string);
                  setCopied(false);
                }
              }}
              className="rounded-full bg-leaf px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              Make a key
            </button>
          </div>
          {msg && <p className="mt-2 text-sm text-verdict-red">{msg}</p>}

          {keys.length > 0 && (
            <ul className="mt-4 divide-y divide-[#e3e9f1] text-sm">
              {keys.map((k) => (
                <li key={k.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-ink">
                      {k.name} <span className="font-normal text-ink-soft">· ends {k.key_hint}</span>
                    </span>
                    <span className={k.revoked_at ? "text-verdict-red" : "text-leaf-deep"}>{k.revoked_at ? "Switched off" : "On"}</span>
                  </div>
                  <p className="text-xs text-ink-soft">
                    Made {nice(k.created_at)} · last used {nice(k.last_used_at)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold">
                    <button type="button" disabled={busy} className="text-brand" onClick={() => call("PATCH", { id: k.id, action: k.revoked_at ? "on" : "off" })}>
                      {k.revoked_at ? "Switch on" : "Switch off"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="text-brand"
                      onClick={() => {
                        const n = window.prompt("New name for this key", k.name);
                        if (n && n.trim()) void call("PATCH", { id: k.id, action: "rename", name: n });
                      }}
                    >
                      Edit name
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="text-verdict-red"
                      onClick={() => {
                        if (window.confirm(`Delete "${k.name}"? Their system stops reading at once.`)) void call("DELETE", { id: k.id });
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {log.length > 0 && (
            <>
              <h3 className="mt-5 text-xs font-bold uppercase tracking-[0.08em] text-ink/50">Last reads</h3>
              <ul className="mt-2 space-y-1 text-xs text-ink-soft">
                {log.map((l, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="truncate font-mono">{l.resource}</span>
                    <span className={l.status < 300 ? "" : "text-verdict-red"}>
                      {l.status} · {nice(l.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
