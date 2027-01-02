/** Fake emails and the code before a reward. npx tsx scripts/email-check-test.ts */
import list from "../lib/data/throwawayEmails.json";
import { canReceiveMail, isThrowaway, suggestEmail, type MailLookup } from "../lib/emailCheck";
import { proveEmail } from "../lib/emailProof";

let bad = 0;
const ok = (n: string, v: boolean) => { console.log(`${v ? "ok  " : "FAIL"}  ${n}`); if (!v) bad++; };
const set = new Set(list as string[]);

for (const d of ["gmial.com", "gmal.com", "gamil.com", "gmail.con", "gmail.co", "gmaill.com", "gnail.com", "gmail.com.ng"]) ok(`${d} suggests gmail.com`, suggestEmail(`Ada.B@${d}`) === "Ada.B@gmail.com");
for (const d of ["yaho.com", "yahooo.com", "yahoo.con"]) ok(`${d} suggests yahoo.com`, suggestEmail(`a@${d}`) === "a@yahoo.com");
for (const d of ["gmail.com", "GMAIL.COM", "ymail.com", "mail.com", "email.com", "yahoo.co.uk", "yahoo.fr", "lasuth.org.ng", "edpassare.com"]) ok(`${d} is left alone`, suggestEmail(`a@${d}`) === null);
ok("half-typed addresses are left alone", suggestEmail("a@gmail") === null && suggestEmail("") === null && suggestEmail("@gmial.com") === null);

ok("mailinator is refused", isThrowaway("mailinator.com", set) && isThrowaway("x.mailinator.com", set));
ok("real services are never on the list", !["gmail.com", "yahoo.com", "yahoo.co.uk", "ymail.com", "outlook.com", "hotmail.com", "icloud.com", "live.com", "aol.com", "proton.me"].some((d) => isThrowaway(d, set)));

const err = (code: string) => Promise.reject(Object.assign(new Error(code), { code }));
const look = (mx: () => Promise<{ exchange: string }[]>, a: () => Promise<string[]>): MailLookup => ({ mx, a });

/** One row of email_proofs, with the few calls proveEmail makes. */
function table(fail?: string) {
  const t: { row: Record<string, unknown> | null } = { row: null };
  const from = () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => (fail ? { data: null, error: { code: fail } } : { data: t.row ? { ...t.row } : null, error: null }) }) }),
    upsert: async (r: Record<string, unknown>) => ((t.row = { ...r }), { error: null }),
    update: (p: Record<string, unknown>) => {
      const where: [string, unknown][] = [];
      const run = () => {
        const hit = !!t.row && where.every(([k, v]) => t.row![k] === v);
        if (hit) Object.assign(t.row!, p);
        return { data: hit ? [{}] : [], error: null };
      };
      const q = { eq: (k: string, v: unknown) => (where.push([k, v]), q), select: async () => run(), then: (f: (v: unknown) => unknown) => Promise.resolve(run()).then(f) };
      return q;
    },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { t, db: { from } as any };
}

(async () => {
  ok("a domain with a mail server passes", await canReceiveMail("x", look(async () => [{ exchange: "mx.x" }], () => err("ENOTFOUND"))));
  ok("a domain that does not exist is refused", !(await canReceiveMail("x", look(() => err("ENOTFOUND"), () => err("ENOTFOUND")))));
  ok("a domain that says no email is refused", !(await canReceiveMail("x", look(async () => [{ exchange: "" }], async () => ["1.1.1.1"]))));
  ok("a site with no mail record but an address passes", await canReceiveMail("x", look(() => err("ENODATA"), async () => ["1.1.1.1"])));
  ok("a broken lookup never turns anyone away", (await canReceiveMail("x", look(() => err("ETIMEOUT"), () => err("ETIMEOUT")))) && (await canReceiveMail("x", look(() => err("ENODATA"), () => err("ESERVFAIL")))));

  const user = { id: "u1", email: "ada@gmail.com" };
  let code = "";
  let sent = 0;
  const send = async (_to: string, _s: string, _h: string, text: string) => ((code = text.match(/\d{6}/)![0]), sent++, { ok: true, status: 200, detail: "" });
  const T = Date.parse("2027-01-02T10:00:00Z");
  const min = 60000;
  const { t, db } = table();
  const go = (i: { code?: string; resend?: boolean }, at: number, u = user) => proveEmail(db, u, i, send, at);
  const first = await go({}, T);
  ok("the first save sends a code", !first.ok && !!first.body.needCode && first.body.email === "ada@gmail.com" && sent === 1);
  ok("the code itself is never kept", !JSON.stringify(t.row).includes(code));
  await go({}, T + 2 * min);
  ok("saving again does not send another", sent === 1);
  const early = await go({ resend: true }, T + 30000);
  ok("a new code needs a minute", !early.ok && early.status === 429 && sent === 1);
  const wrong = await go({ code: code === "000000" ? "111111" : "000000" }, T + min);
  ok("a wrong code is refused", !wrong.ok && wrong.status === 400);
  ok("the right code passes", (await go({ code }, T + min)).ok);
  ok("and is not asked again", (await go({}, T + 9e9)).ok && sent === 1);
  ok("a changed email is asked again", !(await go({}, T + 9e9, { id: "u1", email: "new@gmail.com" })).ok && sent === 2);
  for (let i = 0; i < 5; i++) await go({ code: code === "000000" ? "111111" : "000000" }, T + 9e9 + min, { id: "u1", email: "new@gmail.com" });
  ok("after 5 wrong tries even the right code is refused", !(await go({ code }, T + 9e9 + min, { id: "u1", email: "new@gmail.com" })).ok);

  const b = table();
  await proveEmail(b.db, user, {}, send, T);
  ok("an old code is refused", !(await proveEmail(b.db, user, { code }, send, T + 16 * min)).ok);
  let n = 1;
  for (let i = 1; i < 12; i++) { const s = sent; await proveEmail(b.db, user, { resend: true }, send, T + i * 20 * min); n += sent - s; }
  ok("at most 5 codes a day", n === 5);
  ok("a phone-only account has nothing to prove", (await proveEmail(table().db, { id: "p", email: "0813@phone.glufloat.com" }, {}, send, T)).ok);
  ok("before the SQL runs, nothing is asked", (await proveEmail(table("PGRST205").db, user, {}, send, T)).ok);
  ok("any other database trouble stops the save", !(await proveEmail(table("57014").db, user, {}, send, T)).ok);
  const f = await proveEmail(table().db, user, {}, async () => ({ ok: false, status: 500, detail: "" }), T);
  ok("a code that did not send says so", !f.ok && f.status === 503 && !f.body.needCode);
  if (bad) process.exit(1);
  console.log("\nAll email checks pass.");
})();
