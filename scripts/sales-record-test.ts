/**
 * The sales record (lib/salesRecord.ts). Run: npx tsx scripts/sales-record-test.ts
 */
import { buildSalesRecord, describeOtherSale, describePlanAmount, salesWindow, type SalesInput } from "../lib/salesRecord";
import { paystackFee } from "../lib/finance";

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fails++;
    console.log("FAIL", msg);
  } else console.log("ok  ", msg);
};

// 17 Dec 2026, 10:00 Lagos.
const now = Date.parse("2026-12-17T09:00:00Z");

const w3 = salesWindow(3, now);
ok(w3.fromDay === "2026-10-01" && w3.toDay === "2026-12-17", "3 months = 1 Oct to today");
ok(w3.monthKeys.join() === "2026-10,2026-11,2026-12", "3 month keys");
ok(salesWindow(1, now).fromDay === "2026-12-01", "1 month = this month");
const w12 = salesWindow(12, now);
ok(w12.fromDay === "2026-07-01" && w12.clamped && w12.monthKeys.length === 6, "12 months clamped to July 2026 launch");
ok(!salesWindow(6, now).clamped && salesWindow(6, now).fromDay === "2026-07-01", "6 months reaches July exactly, not clamped");
// 23:30 UTC on 30 Sept is 00:30 WAT on 1 Oct: in the window.
ok(salesWindow(3, Date.parse("2026-12-31T23:30:00Z")).toDay === "2027-01-01", "today is the WAT day");

ok(describePlanAmount(150_000).product === "Glufloat Basic" && describePlanAmount(150_000).listPrice === 150_000, "basic monthly");
const y = describePlanAmount(4_320_000);
ok(y.product === "Glufloat Premium" && y.listPrice === 5_400_000 && y.billing.startsWith("Yearly"), "premium yearly lists 12 months");
const c = describePlanAmount(360_000);
ok(c.product === "Glufloat Premium" && c.listPrice === 450_000 && /partner code/.test(c.billing), "creator code 20% off");

const inv = describeOtherSale({ receivedOn: "2026-11-02", amount: 10_000_000, source: "Hospital: Lagoon", note: "INV-0004, Care 50, 1 month" });
ok(inv.method === "Bank transfer (invoice)" && inv.reference === "INV-0004" && inv.product === "Hospital plan: Care 50" && inv.customer === "Lagoon", "hospital invoice");
const pat = describeOtherSale({ receivedOn: "2026-11-02", amount: 450_000, source: "Dietitian patient: Ada Clinic", note: "1 month, Paystack T123" });
ok(pat.method === "Paystack" && pat.reference === "T123" && pat.customerType === "Dietitian's patient", "dietitian patient payment");

const input: SalesInput = {
  now,
  payments: [
    { payer: "u1", reference: "R1", amount: 150_000, paidAt: Date.parse("2026-08-05T10:00:00Z") }, // before window
    { payer: "u1", reference: "R2", amount: 150_000, paidAt: Date.parse("2026-10-05T10:00:00Z") },
    { payer: "u2", reference: "R3", amount: 450_000, paidAt: Date.parse("2026-09-30T23:30:00Z") }, // 00:30 WAT 1 Oct
    { payer: "u3", reference: "R4", amount: 4_320_000, paidAt: Date.parse("2026-12-10T10:00:00Z") },
  ],
  other: [
    { receivedOn: "2026-11-02", amount: 10_000_000, source: "Hospital: Lagoon", note: "INV-0004, Care 50, 1 month" },
    { receivedOn: "2026-11-20", amount: 450_000, source: "Dietitian patient: Ada Clinic", note: "1 month, Paystack T9", patientUser: "u9" },
    { receivedOn: "2026-09-29", amount: 99_900, source: "Old", note: null },
  ],
};
const r = buildSalesRecord(input, 3);
ok(r.lines.length === 5, `5 sales in window (got ${r.lines.length})`);
ok(r.lines[0].reference === "R3" && r.lines[0].day === "2026-10-01", "WAT midnight payment counted on 1 Oct and first");
ok(r.lines.every((l, i) => l.no === i + 1), "numbered in order");
const gross = 150_000 + 450_000 + 4_320_000 + 10_000_000 + 450_000;
ok(r.totals.gross === gross, "gross total");
const fee = paystackFee(150_000) + paystackFee(450_000) + paystackFee(4_320_000) + paystackFee(450_000);
ok(r.totals.fee === fee && r.totals.net === gross - fee, "no fee on bank transfer, fees on Paystack");
ok(r.totals.discounts === 5_400_000 - 4_320_000, "yearly discount counted");
ok(r.byMonth.map((m) => m.count).join() === "2,2,1", "by month counts");
ok(r.byMonth.reduce((s, m) => s + m.gross, 0) === gross, "months add up to the total");
ok(r.byMethod.reduce((s, m) => s + m.gross, 0) === gross && r.byProduct.reduce((s, m) => s + m.gross, 0) === gross, "methods and products add up");
ok(r.totals.customers === 5, "5 distinct customers");
ok(r.totals.newCustomers === 4, "u1 paid before, so 4 are new");
ok(r.lines.find((l) => l.reference === "R2")?.customer === "C-0001", "customer number by first ever payment");
ok(r.lines.every((l) => !/u\d/.test(l.customer)), "no user id leaks into the customer column");
ok(buildSalesRecord({ now, payments: [], other: [] }, 1).totals.average === null, "empty record has no average");

if (fails) {
  console.log(`\n${fails} failed`);
  process.exit(1);
}
console.log("\nAll sales record checks passed.");
