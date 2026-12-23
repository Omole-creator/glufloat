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

/** This phone was asked once and answered or tapped "Not now". */
const ASKED_KEY = "gf_sugar_targets_asked";

export function targetsAsked(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === "1";
  } catch {
    return false;
  }
}

/** Remember it, and tell the page (the goal card moves to the top). */
export function markTargetsAsked(): void {
  try {
    localStorage.setItem(ASKED_KEY, "1");
  } catch {
    /* it is offered once more on Today */
  }
  window.dispatchEvent(new Event(TARGETS_CHANGED));
}

type TargetState = { targets: SugarTargets | null; ready: boolean; asked: boolean };

/** The targets, kept fresh. `asked` is true once skipped too. `ready` is false until the first answer. */
export function useSugarTargets(): TargetState {
  const [state, setState] = useState<TargetState>({ targets: null, ready: false, asked: false });
  useEffect(() => {
    let live = true;
    const load = () => void readTargets().then((targets) => live && setState({ targets, ready: true, asked: targetsAsked() }));
    load();
    window.addEventListener(TARGETS_CHANGED, load);
    return () => {
      live = false;
      window.removeEventListener(TARGETS_CHANGED, load);
    };
  }, []);
  return state;
}
