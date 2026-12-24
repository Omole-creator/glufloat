"use client";

import { createClient } from "@/lib/supabase/client";

/**
 * Turning on a meal-time reminder for THIS device. The subscription (an address
 * the browser gives us, plus two keys) is written straight to Supabase under the
 * person's own row, exactly like a meal check. The send route later reads them
 * with the service-role key and posts the reminder.
 *
 * Everything here is best-effort and guarded: a phone that cannot do push (older
 * Android, an iPhone not added to the home screen) just gets `false` back, and
 * the in-app greeting still carries the ritual.
 */

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

/** True only when a VAPID public key is set, so the opt-in can hide otherwise. */
export function pushConfigured(): boolean {
  return !!PUBLIC_KEY;
}

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** Where this device stands: has it already said yes, no, or not been asked. */
export function pushPermission(): NotificationPermission | "unsupported" {
  if (!pushSupported()) return "unsupported";
  return Notification.permission;
}

/** VAPID public key (base64url) to the byte array the Push API wants. */
function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export type EnableResult =
  | { ok: true }
  | { ok: false; reason: "unsupported" | "not-configured" | "denied" | "dismissed" | "error" };

/** The key a phone was registered with, so an old one can be told apart. */
function sameKey(sub: PushSubscription): boolean {
  const have = sub.options?.applicationServerKey;
  if (!have) return true;
  const a = new Uint8Array(have);
  const b = urlBase64ToUint8Array(PUBLIC_KEY);
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** Save this phone, then read it back: only a row that is really there counts. */
async function saveSubscription(sub: PushSubscription): Promise<"saved" | "not-ours" | "error"> {
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return "error";
  const supabase = createClient();
  // ignoreDuplicates so a device that re-subscribes does not need an update
  // policy: the same endpoint simply stays as it is.
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert(
      { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth },
      { onConflict: "endpoint", ignoreDuplicates: true },
    );
  if (error) return "error";
  const { data, error: readError } = await supabase
    .from("push_subscriptions")
    .select("id")
    .eq("endpoint", json.endpoint)
    .limit(1);
  if (readError) return "error";
  // Not visible to us: this phone is still saved under another account.
  return data?.length ? "saved" : "not-ours";
}

/**
 * Make sure THIS phone is really registered, once permission is given
 * (2026-12-24). The phone's permission alone used to count as "on", so a phone
 * whose save failed, or whose registration had died, said "on" for ever and
 * never got a reminder. Never asks for permission, so it is safe to run
 * quietly each time the app opens.
 */
export async function ensurePush(): Promise<EnableResult> {
  try {
    if (!pushSupported()) return { ok: false, reason: "unsupported" };
    if (!PUBLIC_KEY) return { ok: false, reason: "not-configured" };
    if (Notification.permission !== "granted") return { ok: false, reason: "denied" };

    await navigator.serviceWorker.register("/sw.js");
    const reg = await navigator.serviceWorker.ready;
    const subscribe = () =>
      reg.pushManager.subscribe({
        userVisibleOnly: true,
        // Cast: the Push API wants a BufferSource; TS types our typed array as a
        // generic Uint8Array<ArrayBufferLike> which it will not narrow on its own.
        applicationServerKey: urlBase64ToUint8Array(PUBLIC_KEY) as BufferSource,
      });

    let sub = await reg.pushManager.getSubscription();
    if (sub && !sameKey(sub)) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await subscribe();
    let saved = await saveSubscription(sub);
    if (saved === "not-ours") {
      // A fresh address for the person signed in now; the old one dies.
      await sub.unsubscribe();
      saved = await saveSubscription(await subscribe());
    }
    return saved === "saved" ? { ok: true } : { ok: false, reason: "error" };
  } catch {
    return { ok: false, reason: "error" };
  }
}

/** Ask for permission, then register and save this phone. */
export async function enablePush(): Promise<EnableResult> {
  try {
    if (!pushSupported()) return { ok: false, reason: "unsupported" };
    if (!PUBLIC_KEY) return { ok: false, reason: "not-configured" };
    const permission = await Notification.requestPermission();
    // Closing the phone's question without answering leaves it "default": not a no.
    if (permission === "default") return { ok: false, reason: "dismissed" };
    if (permission !== "granted") return { ok: false, reason: "denied" };
    return await ensurePush();
  } catch {
    return { ok: false, reason: "error" };
  }
}
