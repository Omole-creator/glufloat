/**
 * Remembering who invited this phone (server only). Used by the invite page
 * when it opens (POST /api/invite/visit) and by its button (/i/<code>/claim),
 * so the friend keeps the gift whichever way they go on to sign up.
 */
import type { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { VIA_COOKIE, VIA_COOKIE_OPTS } from "@/lib/install";
import { INVITE_COOKIE, INVITE_COOKIE_DAYS, inviterFor } from "@/lib/referral";
import { INVITE_NAME_COOKIE, firstNameOf } from "@/lib/friendGift";

/** httpOnly list of the inviters this phone has already been counted for. */
const SEEN_COOKIE = "gf_inv_seen";
const CODE = /^[a-z0-9-]{1,40}$/;

export async function inviteFrom(admin: SupabaseClient, raw: string): Promise<{ inviter: string; name: string | null } | null> {
  const code = String(raw ?? "").toLowerCase();
  if (!CODE.test(code)) return null;
  const inviter = await inviterFor(admin, code);
  if (!inviter) return null;
  const { data } = await admin.from("profiles").select("name").eq("id", inviter).maybeSingle();
  return { inviter, name: firstNameOf(data?.name as string | null) };
}

/** First invite wins: an existing one is never replaced. `count` also counts this phone, once per inviter for good. */
export async function rememberInvite(admin: SupabaseClient, req: NextRequest, res: NextResponse, code: string, count: boolean): Promise<void> {
  res.cookies.set(VIA_COOKIE, "1", VIA_COOKIE_OPTS);
  const inv = await inviteFrom(admin, code);
  if (!inv) return;
  if (!req.cookies.get(INVITE_COOKIE)) {
    const opts = { path: "/", maxAge: INVITE_COOKIE_DAYS * 86400, sameSite: "lax" as const };
    res.cookies.set(INVITE_COOKIE, inv.inviter, { ...opts, httpOnly: true }); // only the server reads it
    res.cookies.set(INVITE_NAME_COOKIE, inv.name ?? "-", opts); // display only, never trusted
  }
  if (!count) return;
  const seen = (req.cookies.get(SEEN_COOKIE)?.value ?? "").split(".").filter(Boolean);
  if (seen.includes(inv.inviter)) return;
  const { error } = await admin.from("invite_link_visits").insert({ referrer_user_id: inv.inviter });
  if (!error)
    res.cookies.set(SEEN_COOKIE, [...seen, inv.inviter].slice(-20).join("."), { path: "/", maxAge: 400 * 86400, sameSite: "lax", httpOnly: true });
}
