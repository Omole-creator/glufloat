"use client";

/** The code we emailed, asked before a reward is sent (lib/emailProof.ts). */
export default function EmailCodeBox({
  email,
  code,
  onCode,
  onResend,
  busy,
}: {
  email: string;
  code: string;
  onCode: (v: string) => void;
  onResend: () => void;
  busy: boolean;
}) {
  return (
    <div className="rounded-2xl bg-mist p-4">
      <label className="block text-sm font-semibold text-ink">
        We sent a 6-number code to <span className="text-brand [overflow-wrap:anywhere]">{email}</span>. Type it here.
        <input
          value={code}
          onChange={(e) => onCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="The code from your email"
          className="mt-2 h-14 w-full rounded-xl border-2 border-line bg-white px-3 text-center font-display text-2xl font-bold tracking-[0.3em] text-ink outline-none focus:border-brand"
        />
      </label>
      <p className="mt-2 text-sm text-ink-soft">Look in Spam if you do not see it.</p>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-brand">
        <button type="button" onClick={onResend} disabled={busy} className="py-1 underline underline-offset-2 disabled:opacity-50">
          Send a new code
        </button>
        <a href="https://wa.me/2348132097317?text=Hello%20Glufloat%2C%20the%20email%20on%20my%20account%20is%20wrong." target="_blank" rel="noopener noreferrer" className="py-1 underline underline-offset-2">
          This is not my email
        </a>
      </div>
    </div>
  );
}
