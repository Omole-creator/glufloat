import type { UsageEvent } from "@/lib/usage";

/**
 * Who has Glufloat installed on their phone, from the installed_* rows in
 * usage_events (lib/usage.ts trackInstalledOpen). Pure, so
 * scripts/install-stats-test.ts can check it. Everything counts PEOPLE, never
 * opens. Somebody on two kinds of phone is one person, but is in both kinds.
 */
const KIND: Partial<Record<UsageEvent, "android" | "iphone" | "computer">> = {
  installed_android: "android",
  installed_iphone: "iphone",
  installed_computer: "computer",
};

export type InstallRow = { event: string; user_id: string | null; created_at: string };

export function installStats(rows: InstallRow[], inPeriod: (at: string) => boolean) {
  const first = new Map<string, string>();
  const kinds = { android: new Set<string>(), iphone: new Set<string>(), computer: new Set<string>() };
  const used = new Set<string>();
  const opened = new Set<string>();
  for (const r of rows) {
    // A deleted account keeps its row with no person on it.
    if (!r.user_id) continue;
    const kind = KIND[r.event as UsageEvent];
    if (kind) {
      kinds[kind].add(r.user_id);
      const f = first.get(r.user_id);
      if (!f || Date.parse(r.created_at) < Date.parse(f)) first.set(r.user_id, r.created_at);
    }
    if (inPeriod(r.created_at)) {
      if (kind) used.add(r.user_id);
      if (kind || r.event === "app_open") opened.add(r.user_id);
    }
  }
  return {
    people: first.size,
    android: kinds.android.size,
    iphone: kinds.iphone.size,
    computer: kinds.computer.size,
    /** Opened the installed app for the first time in the period. */
    fresh: [...first.values()].filter(inPeriod).length,
    /** Opened the installed app in the period. */
    used: used.size,
    /** Opened Glufloat in any way in the period. */
    opened: opened.size,
  };
}
