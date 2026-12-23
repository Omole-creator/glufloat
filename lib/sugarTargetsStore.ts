"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { currentUser } from "@/lib/authUser";
import { forget, PROFILE, shared } from "@/lib/readCache";
import { cleanTargets, type SugarTargets } from "./sugarTargets";

/**
 * The sugar targets on the account (profiles.sugar_targets,
 * supabase/sugar-targets-emails-schema.sql #48). Until that has run, the
 * answer is kept on the phone, tied to the person, so nothing is lost.
 */
export const TARGETS_CHANGED = "glufloat:sugar-targets-changed";
const KEY = `${PROFILE}targets`;
const deviceKey = (uid: string) => `gf_sugar_targets:${uid}`;

export function readTargets(): Promise<SugarTargets | null> {
  return shared(KEY, async () => {
    try {
      const user = await currentUser();
      if (!user) return null;
      const { data, error } = await createClient().from("profiles").select("sugar_targets").eq("id", user.id).maybeSingle();
      const saved = error ? null : cleanTargets((data as { sugar_targets?: unknown } | null)?.sugar_targets);
      if (saved) return saved;
      try {
        return cleanTargets(JSON.parse(localStorage.getItem(deviceKey(user.id)) ?? "null"));
      } catch {
        return null;
      }
    } catch {
      return null;
    }
  });
}

/** False only when neither the account nor the phone could keep it. */
export async function saveTargets(t: SugarTargets): Promise<boolean> {
  try {
    const user = await currentUser();
    if (!user) return false;
    let onPhone = true;
    try {
      localStorage.setItem(deviceKey(user.id), JSON.stringify(t));
    } catch {
      onPhone = false;
    }
    const { error } = await createClient().from("profiles").update({ sugar_targets: t }).eq("id", user.id);
    // A missing column (the SQL has not run) is fine while the phone holds it;
    // a dropped connection is not, or another phone would never see it.
    const columnMissing = !!error && /sugar_targets/.test(error.message);
    if (error && !(columnMissing && onPhone)) return false;
    forget(KEY);
    window.dispatchEvent(new Event(TARGETS_CHANGED));
    return true;
  } catch {
    return false;
  }
}

/** The targets, kept fresh. `ready` is false until the first answer. */
export function useSugarTargets(): { targets: SugarTargets | null; ready: boolean } {
  const [state, setState] = useState<{ targets: SugarTargets | null; ready: boolean }>({ targets: null, ready: false });
  useEffect(() => {
    let live = true;
    const load = () => void readTargets().then((targets) => live && setState({ targets, ready: true }));
    load();
    window.addEventListener(TARGETS_CHANGED, load);
    return () => {
      live = false;
      window.removeEventListener(TARGETS_CHANGED, load);
    };
  }, []);
  return state;
}
