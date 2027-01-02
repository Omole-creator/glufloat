"use client";

import SignupCode from "@/components/creator/SignupCode";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, ChevronDown, Hospital, Lock, Mail, Stethoscope, UserRound } from "lucide-react";
import AuthShell from "@/components/auth/AuthShell";
import EmailHint from "@/components/auth/EmailHint";
import { Field, FormError, SubmitButton } from "@/components/auth/Field";
import { createClient } from "@/lib/supabase/client";
import { clearAccessCache } from "@/lib/useAccess";
import { partnerCode, sourcePost } from "@/lib/attribution";
import { SIGNUP_CHOICES, type UserType } from "@/lib/userType";
import { normalizePhone } from "@/lib/phone";
import { isOurAddress } from "@/lib/internalAccounts";
import { suggestEmail } from "@/lib/emailCheck";
import { isPhoneLoginEmail } from "@/lib/phoneLogin";
import { signupErrorOf, trackSite, type SignupError } from "@/lib/siteEvents";

/**
 * Redesigned 2026-10-12 (founder: the old page "looks archaic"). The look
 * changed; what it asks and what it saves did NOT: name, email, phone,
 * password, then the "What are you?" drop-down LAST (founder's call, twice),
 * carried into the account exactly as before so the sign-up trigger
 * (handle_new_user) gets the same six things.
 */
export default function SignUpPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [userType, setUserType] = useState<UserType | "">("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [warned, setWarned] = useState("");
  // The two doors (founder, 2026-10-12): a person, or a hospital. "Personal
  // account" covers someone with diabetes, a family member AND a health worker
  // signing up alone (founder caught that "me or my family" left them out). The hospital
  // door is a choice at the very top, not a small link under the form.
  const [path, setPath] = useState<"me" | "hospital" | "dietitian">("me");

  // How far people get, never what they type (lib/siteEvents.ts).
  useEffect(() => trackSite("signup_open"), []);
  const stop = (why: SignupError, message: string) => {
    trackSite("signup_error", why);
    setErr(message);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    trackSite("signup_try");
    // A health worker looking at the app and a person living with diabetes are
    // two different numbers. Mixed together they tell you nothing, so this one
    // is not optional.
    if (!userType) {
      stop("type", "Please tap which one you are.");
      return;
    }
    // We ring or WhatsApp people to help them, so the number has to be real.
    // Count only the digits, so spaces, +234 and 0 all pass.
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) {
      stop("phone", "Please put a phone number we can reach you on.");
      return;
    }
    // The stand-in addresses for phone-only hospital patients are made on the
    // server only (lib/phoneLogin.ts). Nobody may claim one from here.
    if (isPhoneLoginEmail(email) || isOurAddress(email)) {
      stop("email", "Please use your own email address.");
      return;
    }
    // A slip like gmial.com: stop once and show the fix. Tapping "Create
    // account" again means it really is their address.
    const fix = suggestEmail(email);
    if (fix && warned !== email) {
      setWarned(email);
      stop("email", `Please check your email. Did you mean ${fix}?`);
      return;
    }
    setBusy(true);
    setErr("");
    // A temporary address, or one that cannot receive email. If the check
    // itself is slow or fails, they carry on.
    const bad = await fetch("/api/email/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      signal: AbortSignal.timeout(6000),
    })
      .then((r) => r.json())
      .then((j) => (typeof j?.error === "string" ? (j.error as string) : ""))
      .catch(() => "");
    if (bad) {
      stop("email", bad);
      setBusy(false);
      return;
    }
    const supabase = createClient();
    // Carry whatever brought them here into the account: a blog post, a partner's
    // referral link, or neither. The database trigger copies both onto their
    // profile. Both are empty for someone who arrived any other way, and that
    // person signs up exactly as they always did.
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          name: name.trim(),
          // Stored in one shape (08132097317), never as typed. Four ways of
          // writing one number are four different strings, and then the same
          // handset can hold any number of accounts without it ever showing.
          phone: normalizePhone(phone),
          source_post: sourcePost(),
          partner_code: partnerCode(),
          user_type: userType,
        },
      },
    });
    if (error) {
      stop(signupErrorOf(error.message), error.message);
      setBusy(false);
      return;
    }
    // Email confirmation is off, so we are signed in now. Go start the trial.
    trackSite("signup_done");
    clearAccessCache();
    router.push("/trial");
    router.refresh();
  };

  return (
    <AuthShell
      photo
      title={path === "me" ? "Start your free trial" : path === "hospital" ? "Glufloat for your hospital" : "Glufloat for dietitians"}
      subtitle={
        path === "me"
          ? undefined
          : path === "hospital"
            ? "Give your diabetes patients Glufloat, and see their meals and sugar tests from one place."
            : "Support your patients between visits, and see their meals and sugar tests from your own dashboard."
      }
    >
      <div role="tablist" aria-label="Who is this account for?" className="mb-1.5 grid grid-cols-3 gap-1 rounded-2xl bg-white p-1 shadow-[0_6px_16px_-10px_rgba(12,42,71,0.55)] lg:mb-3">
        {[
          { id: "me" as const, label: "Personal account", icon: UserRound },
          { id: "hospital" as const, label: "Hospital or clinic", icon: Hospital },
          { id: "dietitian" as const, label: "Dietitian", icon: Stethoscope },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={path === t.id}
            onClick={() => {
              setPath(t.id);
              if (t.id !== "me") trackSite("signup_tab", t.id);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-1 py-1.5 text-[13px] font-bold leading-tight transition-all sm:text-sm ${
              path === t.id ? "bg-brand text-white" : "text-ink-soft hover:text-ink"
            }`}
          >
            <t.icon className="h-4 w-4 shrink-0" />
            {t.label}
          </button>
        ))}
      </div>

      {path === "dietitian" ? (
        <div className="space-y-4 rounded-2xl bg-white p-4">
          <ul className="space-y-2.5 text-[15px] text-ink">
            {[
              "Your patients get everything in Glufloat Premium",
              "You see their meals and sugar tests",
              "Set your price. Your patients pay you in the app",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-leaf text-white">
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
                {t}
              </li>
            ))}
          </ul>
          <Link
            href="/dietitians/start"
            className="flex h-14 w-full items-center justify-center rounded-full bg-leaf text-base font-bold text-white shadow-[0_14px_30px_-14px_rgba(62,155,79,0.9)] transition-transform hover:-translate-y-0.5"
          >
            Start free
          </Link>
          <Link href="/dietitians" className="block text-center text-sm font-semibold text-brand hover:underline">
            See what you earn
          </Link>
        </div>
      ) : path === "hospital" ? (
        <div className="space-y-4 rounded-2xl bg-white p-4">
          <ul className="space-y-2.5 text-[15px] text-ink">
            {[
              "Your patients get everything in Glufloat Premium",
              "Your doctors and dietitians see their meals and sugar tests",
              "Free for 30 days, for 20 patients",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-leaf text-white">
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
                {t}
              </li>
            ))}
          </ul>
          <Link
            href="/hospitals?pilot=1"
            className="flex h-14 w-full items-center justify-center rounded-full bg-leaf text-base font-bold text-white shadow-[0_14px_30px_-14px_rgba(62,155,79,0.9)] transition-transform hover:-translate-y-0.5"
          >
            Start my free pilot
          </Link>
          <Link href="/hospitals" className="block text-center text-sm font-semibold text-brand hover:underline">
            See plans and prices
          </Link>
        </div>
      ) : (
      <>
      {/* One page, no "Next" (founder, 2026-12-24). Name and phone share a row
          so the whole form fits a phone screen without scrolling. */}
      <form onSubmit={submit} onChange={() => trackSite("signup_start")} className="space-y-1.5 lg:space-y-3">
        <div className="grid grid-cols-2 gap-1.5 lg:gap-3">
          <Field compact label="Full name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          <Field
            compact
            label="Phone number"
            ariaLabel="Your phone number"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            autoComplete="tel"
          />
        </div>
        <Field
          compact
          label="Email"
          ariaLabel="Your email"
          icon={Mail}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
        />
        <EmailHint email={email} onFix={setEmail} />
        <Field
          compact
          label="Choose a password"
          icon={Lock}
          password
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
          autoComplete="new-password"
          hint="6 or more"
        />
        <label className="relative block">
          <span className="pointer-events-none absolute left-12 top-1 z-10 text-[13px] font-semibold text-ink">What are you?</span>
          <UserRound aria-hidden className="pointer-events-none absolute left-4 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-ink-soft/55" />
          <select
            value={userType}
            onChange={(e) => setUserType(e.target.value as UserType | "")}
            required
            aria-label="What are you?"
            className={`h-[50px] w-full appearance-none rounded-2xl border-2 border-[#c3d3e4] bg-white pl-11 pr-12 pt-[18px] text-base shadow-[0_6px_16px_-10px_rgba(12,42,71,0.55)] outline-none transition-colors focus:border-brand ${
              userType ? "text-ink" : "text-ink-soft"
            }`}
          >
            <option value="">Tap to choose</option>
            {SIGNUP_CHOICES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-soft/60" />
        </label>

        <FormError>{err}</FormError>
        <SubmitButton compact busy={busy} busyText="Creating your account..." tone="leaf">
          Create account
        </SubmitButton>

        {/* A creator's code: a green line after their link, else a folded
            "Have a code?" (components/creator/SignupCode.tsx). */}
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-ink">
          <span>
            Have an account?{" "}
            <Link href="/signin" className="font-bold text-brand-deep underline underline-offset-2">
              Sign in
            </Link>
          </span>
          <SignupCode />
        </div>
      </form>
      </>
      )}
    </AuthShell>
  );
}
