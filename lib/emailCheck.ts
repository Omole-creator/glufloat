/**
 * Is this an email somebody can really use? (founder, 2027-01-02). Pure: the
 * server adds the list and the mail lookup (lib/emailCheckServer.ts), and
 * scripts/email-check-test.ts runs all of it.
 */
export const domainOf = (email: string): string => email.trim().toLowerCase().split("@").pop() ?? "";

const COMMON = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com"];
/** Real services that are one letter away from a common one. */
const REAL = new Set(["ymail.com", "mail.com", "email.com", "gmx.com", "hotmail.co", "outlook.co", "yahoo.co", "aol.com", "live.com"]);
const KNOWN_SLIPS: Record<string, string> = {
  "gmail.com.ng": "gmail.com",
  "gmail.ng": "gmail.com",
  "gmai.co": "gmail.com",
  "gmial.co": "gmail.com",
  "gmaill.co": "gmail.com",
  "googlemail.co": "gmail.com",
  "yahoomail.com": "yahoo.com",
};

/** One letter missing, extra, wrong, or two swapped. */
function oneSlip(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

/** "ada@gmial.com" gives "ada@gmail.com"; an ordinary address gives null. */
export function suggestEmail(email: string): string | null {
  const t = email.trim();
  const at = t.lastIndexOf("@");
  if (at < 1) return null;
  const d = t.slice(at + 1).toLowerCase();
  if (!d.includes(".") || COMMON.includes(d) || REAL.has(d)) return null;
  const fix = KNOWN_SLIPS[d] ?? COMMON.find((c) => oneSlip(d, c));
  return fix ? `${t.slice(0, at)}@${fix}` : null;
}

/** On the list itself, or a part of a listed site (x.mailinator.com). */
export function isThrowaway(domain: string, list: ReadonlySet<string>): boolean {
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) if (list.has(parts.slice(i).join("."))) return true;
  return false;
}

export type MailLookup = { mx: (d: string) => Promise<{ exchange: string }[]>; a: (d: string) => Promise<string[]> };

const gone = (e: unknown) => ["ENOTFOUND", "ENODATA"].includes((e as { code?: string })?.code ?? "");

/**
 * False only when the internet clearly says this domain takes no email. Any
 * other trouble (slow or broken lookup) is a yes: a real person must never be
 * turned away because a lookup failed.
 */
export async function canReceiveMail(domain: string, look: MailLookup): Promise<boolean> {
  try {
    const mx = await look.mx(domain);
    // One empty record is how a domain says "I take no email".
    if (mx.length) return mx.some((m) => m.exchange && m.exchange !== ".");
  } catch (e) {
    if (!gone(e)) return true;
  }
  // No mail record: email then goes to the site's own address, if it has one.
  try {
    return (await look.a(domain)).length > 0;
  } catch (e) {
    return !gone(e);
  }
}
