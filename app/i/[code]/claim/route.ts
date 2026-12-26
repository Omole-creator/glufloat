import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { sessionUser } from "@/lib/hospitalServer";
import { rememberInvite } from "@/lib/inviteLink";

export const dynamic = "force-dynamic";

/** "Claim my gift": keep the inviter on this phone, then sign up (or the app, for somebody already signed in). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const res = NextResponse.redirect(new URL((await sessionUser()) ? "/app" : "/signup", request.url));
  try {
    await rememberInvite(createAdminClient(), request, res, code, false);
  } catch {
    /* an invite failure must never stop somebody signing up */
  }
  return res;
}
