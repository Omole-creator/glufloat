"use client";

import { useEffect } from "react";
import { useAccess } from "@/lib/useAccess";
import { trackSite } from "@/lib/siteEvents";

/** Counts a visitor with no account who opens the home page. Renders nothing. */
export default function SiteOpen() {
  const { access, ready } = useAccess();
  useEffect(() => {
    if (ready && access.status === "anon") trackSite("home_open");
  }, [ready, access.status]);
  return null;
}
