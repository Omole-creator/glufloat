import { NextResponse } from "next/server";
import { badEmail } from "@/lib/emailCheckServer";

export const dynamic = "force-dynamic";

/** Used by /signup before it makes the account. Says nothing about who has one. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().slice(0, 200);
  return NextResponse.json({ error: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? await badEmail(email).catch(() => null) : null });
}
