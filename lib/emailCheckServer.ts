import { Resolver } from "node:dns/promises";
import throwaway from "./data/throwawayEmails.json";
import { canReceiveMail, domainOf, isThrowaway } from "./emailCheck";

/** The free public list (CC0), github.com/disposable-email-domains. Server only. */
const LIST: ReadonlySet<string> = new Set(throwaway as string[]);

/** What to tell somebody whose email cannot be used, or null when it is fine. */
export async function badEmail(email: string): Promise<string | null> {
  const d = domainOf(email);
  if (!d) return null;
  if (isThrowaway(d, LIST)) return "Please use your own email address, not a temporary one.";
  const r = new Resolver({ timeout: 1500, tries: 2 });
  const ok = await canReceiveMail(d, { mx: (x) => r.resolveMx(x), a: (x) => r.resolve4(x) });
  return ok ? null : `Emails cannot be sent to "${d}". Please check the spelling after the @.`;
}
