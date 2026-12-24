"use client";

import { useEffect, useState } from "react";
import { Bell, Check } from "lucide-react";
import { enablePush, ensurePush, pushConfigured, pushPermission, pushSupported } from "@/lib/push";
import { checkBackMessage } from "@/lib/mealtime";

type State = "loading" | "on" | "off" | "blocked" | "unsupported";

/**
 * Meal reminders, from "More" (2026-12-02). The same opt-in the Today card
 * used to offer (components/PushOptIn.tsx), but here the person comes to it,
 * so it always shows where they stand: on, off, blocked in the phone's
 * settings, or not possible on this phone.
 */
export default function MealReminders() {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!pushSupported() || !pushConfigured()) return setState("unsupported");
    const p = pushPermission();
    if (p !== "granted") return setState(p === "denied" ? "blocked" : "off");
    // Allowed on the phone is not enough: "on" only once this phone is saved.
    let live = true;
    void ensurePush().then((r) => live && setState(r.ok ? "on" : "off"));
    return () => {
      live = false;
    };
  }, []);

  const turnOn = async () => {
    setBusy(true);
    setMsg("");
    const res = await enablePush();
    setBusy(false);
    if (res.ok) return setState("on");
    if (res.reason === "denied") {
      setState("blocked");
      return;
    }
    setMsg(
      res.reason === "dismissed"
        ? "Your phone asks if Glufloat can send you notifications. Tap Allow."
        : "Reminders did not turn on. Check your internet and try again.",
    );
  };

  return (
    <section aria-label="Meal reminders" className="rounded-[28px] bg-white p-5 ring-1 ring-line sm:p-6">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <Bell className="h-5 w-5" />
        </span>
        <h2 className="font-display text-lg font-bold text-ink">Meal reminders</h2>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-ink-soft">{checkBackMessage()}</p>

      {state === "on" && (
        <p className="mt-4 flex items-center gap-2 rounded-2xl bg-verdict-green/10 px-4 py-3 text-sm font-semibold text-ink">
          <Check className="h-5 w-5 shrink-0 text-leaf-deep" strokeWidth={3} />
          Reminders are on for this phone.
        </p>
      )}
      {state === "off" && (
        <button
          onClick={() => void turnOn()}
          disabled={busy}
          className="mt-4 w-full rounded-full bg-leaf px-5 py-3.5 text-sm font-bold text-white hover:bg-leaf-deep disabled:opacity-50"
        >
          {busy ? "Turning it on..." : "Turn on meal reminders"}
        </button>
      )}
      {state === "blocked" && (
        <p className="mt-4 rounded-2xl bg-mist px-4 py-3 text-sm text-ink">
          Reminders are turned off for Glufloat in your phone settings. To get them, allow notifications for
          this website in your browser&apos;s settings.
        </p>
      )}
      {state === "unsupported" && (
        <p className="mt-4 rounded-2xl bg-mist px-4 py-3 text-sm text-ink">
          This phone cannot get reminders from Glufloat. On an iPhone, add Glufloat to your home screen first,
          then open it from there.
        </p>
      )}
      {msg && <p className="mt-2 text-sm font-semibold text-ink-soft">{msg}</p>}
    </section>
  );
}
