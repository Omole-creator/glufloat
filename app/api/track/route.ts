import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { SITE_EVENTS } from "@/lib/siteEvents";

export const dynamic = "force-dynamic";

/**
 * Record a blog event, or a sign-up step (`site`, lib/siteEvents.ts). Public,
 * because it is called by somebody who is not signed in.
 *
 * That means anyone can POST here, so it is deliberately strict and deliberately
 * boring: a few allowed event names, a slug that must look like a slug, and a
 * visitor id that must look like the random one we generate. Nothing else is
 * read from the request. No IP address is stored, no header is logged, and there
 * is no personal data to leak.
 *
 * It always answers 204, even when it refuses. A tracker must never tell a
 * caller anything, and must never break the page it sits on.
 */
// cta_mid: the "See Glufloat meals with X" box in the middle of a post (2026-12-17).
const EVENTS = new Set(["view", "read", "cta", "cta_mid"]);
const SLUG = /^[a-z0-9-]{1,80}$/;
const SITE = new Set<string>(SITE_EVENTS);
const PLACE = /^[a-z-]{0,24}$/;
const VISITOR = /^[a-z0-9-]{8,40}$/;

const ok = () => new NextResponse(null, { status: 204 });

export async function POST(request: Request) {
  try {
    const { slug, event, visitor, site, place = "" } = await request.json();

    if (site !== undefined) {
      if (
        typeof site === "string" && SITE.has(site) &&
        typeof place === "string" && PLACE.test(place) &&
        typeof visitor === "string" && VISITOR.test(visitor)
      ) {
        await createAdminClient().from("site_events").insert({ event: site, place, visitor });
      }
      return ok();
    }

    if (
      typeof slug !== "string" || !SLUG.test(slug) ||
      typeof event !== "string" || !EVENTS.has(event) ||
      typeof visitor !== "string" || !VISITOR.test(visitor)
    ) {
      return ok();
    }

    const db = createAdminClient();
    const { error } = await db.from("post_events").insert({ slug, event, visitor });
    // Before weight-tracking-schema.sql (#52) the table refuses the box's own
    // name: keep the click as an ordinary one rather than lose it.
    if (error && event === "cta_mid") await db.from("post_events").insert({ slug, event: "cta", visitor });
  } catch {
    /* Analytics must never break the page. Swallow everything. */
  }
  return ok();
}
