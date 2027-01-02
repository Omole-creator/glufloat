/** Nobody opens an account with one of our addresses. npx tsx scripts/own-email-test.ts */
import { isInternalEmail, isOurAddress } from "../lib/internalAccounts";
import { cleanDoctor } from "../lib/doctorSignup";
let bad = 0;
const ok = (n: string, v: boolean) => { console.log(`${v ? "ok  " : "FAIL"}  ${n}`); if (!v) bad++; };
ok("ours is refused", isOurAddress("abc@glufloat.com"));
ok("capitals and spaces do not get past", isOurAddress("  ABC@GluFloat.com "));
ok("gmail passes", !isOurAddress("ada@gmail.com"));
ok("a lookalike is not ours", !isOurAddress("ada@notglufloat.com") && !isOurAddress("ada@glufloat.com.ng"));
ok("phone-only patients are not caught", !isOurAddress("08132097317@phone.glufloat.com"));
ok("empty passes", !isOurAddress("") && !isOurAddress(null));
ok("a team member's own address is internal but may sign up", isInternalEmail("fchiamaka91@gmail.com") && !isOurAddress("fchiamaka91@gmail.com"));
const d = { name: "Ada", phone: "08132097317", email: "x@glufloat.com" };
ok("a doctor cannot use ours", "error" in cleanDoctor(d, "self"));
ok("a doctor with their own email can", !("error" in cleanDoctor({ ...d, email: "x@gmail.com" }, "self")));
if (bad) process.exit(1);
