"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { showToast } from "../Toast";

/**
 * Change password, from "More" (2026-12-02). Asks for the current password
 * first: many phones here are shared, and nobody else holding the phone should
 * be able to lock the owner out. A forgotten password still goes through
 * /forgot-password.
 */
export default function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErr("");
    setDone(false);
    if (next.length < 6) return setErr("Your new password must be at least 6 letters.");
    if (next !== again) return setErr("Those two new passwords do not match.");
    setBusy(true);
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    const email = data.session?.user.email;
    if (!email) {
      setBusy(false);
      return setErr("Please sign in again, then try once more.");
    }
    const check = await supabase.auth.signInWithPassword({ email, password: current });
    if (check.error) {
      setBusy(false);
      return setErr("Your current password is not right.");
    }
    const { error } = await supabase.auth.updateUser({ password: next });
    setBusy(false);
    if (error) return setErr("That did not work. Check your connection and try again.");
    setCurrent("");
    setNext("");
    setAgain("");
    setDone(true);
    showToast("Password changed");
  };

  const field = (value: string, set: (v: string) => void, label: string, auto: string) => (
    <label className="block text-sm font-semibold text-ink">
      {label}
      <input
        value={value}
        onChange={(e) => set(e.target.value)}
        type={show ? "text" : "password"}
        autoComplete={auto}
        required
        className="mt-1.5 h-12 w-full rounded-xl border-2 border-line px-4 text-base text-ink outline-none focus:border-brand"
      />
    </label>
  );

  return (
    <section aria-label="Change password" className="rounded-[28px] bg-white p-5 ring-1 ring-line sm:p-6">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <KeyRound className="h-5 w-5" />
        </span>
        <h2 className="font-display text-lg font-bold text-ink">Change password</h2>
      </div>
      <form onSubmit={submit} className="mt-4 space-y-3">
        {field(current, setCurrent, "Your current password", "current-password")}
        {field(next, setNext, "New password (6 letters or more)", "new-password")}
        {field(again, setAgain, "Type the new password again", "new-password")}
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink"
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          {show ? "Hide the passwords" : "Show the passwords"}
        </button>
        {err && <p className="text-sm font-semibold text-verdict-red">{err}</p>}
        {done && <p className="text-sm font-semibold text-leaf-deep">Done. Use your new password next time you sign in.</p>}
        <button
          disabled={busy}
          className="w-full rounded-full bg-leaf px-5 py-3.5 text-sm font-bold text-white hover:bg-leaf-deep disabled:opacity-50"
        >
          {busy ? "Saving..." : "Save new password"}
        </button>
        <p className="text-xs text-ink-soft">
          Forgot your current password? Sign out, then tap &quot;Forgot your password?&quot; on the sign-in page.
        </p>
      </form>
    </section>
  );
}
