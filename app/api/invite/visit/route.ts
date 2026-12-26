import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { rememberInvite } from "@/lib/inviteLink";

export const dynamic = "force-dynamic";

/** POST { code }: the invite page was opened in a real browser (WhatsApp's preview reader never runs this). */
export async function POST(request: NextRequest) {
  const res = new NextResponse(null, { status: 204 });
  try {
    const { code } = (await request.json()) as { code?: unknown };
    await rememberInvite(createAdminClient(), request, res, String(code ?? ""), true);
  } catch {
    /* counting must never break the page */
  }
  return res;
}
