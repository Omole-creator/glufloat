/**
 * The sales record: every sale Glufloat made in a window of whole calendar
 * months (the current month counted up to today), with the totals a bank, an
 * accountant or a grant panel asks for. Pure: no database and no clock of its
 * own, so scripts/sales-record-test.ts proves every number.
 *
 * Rules, the same as /admin/finance:
 * - A sale is money a CUSTOMER paid: Glufloat plan payments (`payments`) and
 *   "other sales" (`finance_income` kind other_revenue: hospital invoices,
 *   dietitian plans, dietitian patients' monthly payments). Grants,
 *   investments and founders' money are never sales.
 * - Our own test and demo accounts are left out (the caller filters them).
 * - A person is a customer NUMBER, never a name or an email: a list of who pays
 *   a diabetes app is a list of who has diabetes. A hospital or a dietitian's
 *   practice is a business and keeps its name.
 * - Paystack's fee is the published-rate estimate (lib/finance.ts). A bank
 *   transfer against an invoice has no Paystack fee.
 *
 * Dates are Nigerian (WAT, GMT+1) calendar days.
 */

import { paystackFee } from "./finance";
import { isYearlyAmount, TIER_AMOUNTS, TIER_YEARLY_AMOUNTS, TIERS, type Tier } from "./pricing";

export const SALES_MONTH_CHOICES = [1, 3, 6, 12] as const;
export type SalesMonths = (typeof SALES_MONTH_CHOICES)[number];

/** Glufloat's first month of sales. A window never starts before it. */
export const FIRST_SALES_MONTH = { y: 2026, m: 6 }; // July 2026 (m is 0-based)

const WAT_MS = 60 * 60 * 1000;

/** "2026-12-17": the WAT calendar day of a moment. */
export function watDayOf(t: number): string {
  return new Date(t + WAT_MS).toISOString().slice(0, 10);
}

export type SalesWindow = {
  months: SalesMonths;
  /** First day, "2026-10-01". */
  fromDay: string;
  /** Last day counted (today), "2026-12-17". */
  toDay: string;
  /** The months in the window, oldest first, "2026-10". */
  monthKeys: string[];
  /** True when the window was cut to start at Glufloat's first month. */
  clamped: boolean;
};

export function salesWindow(months: SalesMonths, now: number): SalesWindow {
  const today = watDayOf(now);
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  let sy = y;
  let sm = m - (months - 1);
  while (sm < 0) {
    sm += 12;
    sy -= 1;
  }
  let clamped = false;
  if (sy < FIRST_SALES_MONTH.y || (sy === FIRST_SALES_MONTH.y && sm < FIRST_SALES_MONTH.m)) {
    sy = FIRST_SALES_MONTH.y;
    sm = FIRST_SALES_MONTH.m;
    clamped = true;
  }
  const monthKeys: string[] = [];
  let cy = sy;
  let cm = sm;
  while (cy < y || (cy === y && cm <= m)) {
    monthKeys.push(`${cy}-${String(cm + 1).padStart(2, "0")}`);
    cm += 1;
    if (cm > 11) {
      cm = 0;
      cy += 1;
    }
  }
  return { months, fromDay: `${monthKeys[0]}-01`, toDay: today, monthKeys, clamped };
}

// ---- Input ----------------------------------------------------------------------

export type PlanPaymentIn = {
  /** user id, else the lowercased email: who paid, for the customer number. */
  payer: string;
  reference: string | null;
  amount: number; // kobo
  paidAt: number; // ms
};

export type OtherSaleIn = {
  receivedOn: string; // yyyy-mm-dd, WAT
  amount: number; // kobo
  source: string;
  note: string | null;
  /** When this is a dietitian patient's payment we could match: the patient's user id. */
  patientUser?: string | null;
};

export type SalesInput = {
  payments: PlanPaymentIn[];
  other: OtherSaleIn[];
  now: number;
};

// ---- Output ---------------------------------------------------------------------

export type CustomerType = "Individual" | "Dietitian's patient" | "Hospital" | "Dietitian practice" | "Other";
export type Method = "Paystack" | "Bank transfer (invoice)" | "Recorded by hand";

export type SaleLine = {
  no: number;
  day: string; // yyyy-mm-dd
  reference: string;
  customer: string;
  customerType: CustomerType;
  product: string;
  billing: string;
  listPrice: number; // kobo
  discount: number; // kobo
  amount: number; // kobo, what the customer paid
  method: Method;
  fee: number; // kobo, Paystack estimate
  net: number; // kobo
};

export type Bucket = { label: string; count: number; gross: number; fee: number; net: number };

export type SalesRecord = {
  window: SalesWindow;
  lines: SaleLine[];
  totals: {
    count: number;
    gross: number;
    discounts: number;
    listTotal: number;
    fee: number;
    net: number;
    customers: number;
    newCustomers: number;
    average: number | null;
    largest: number | null;
  };
  byMonth: (Bucket & { key: string })[];
  byProduct: Bucket[];
  byMethod: Bucket[];
  byCustomerType: Bucket[];
};

const PLAN_NAME: Record<Tier, string> = {
  basic: "Glufloat Basic",
  plus: "Glufloat Plus",
  dietitian: "Glufloat Premium",
};

/** What a Glufloat plan payment bought, and the price before any discount. */
export function describePlanAmount(amount: number): { product: string; billing: string; listPrice: number } {
  for (const t of TIERS) {
    if (amount === TIER_AMOUNTS[t]) return { product: PLAN_NAME[t], billing: "Monthly", listPrice: amount };
    if (amount === TIER_YEARLY_AMOUNTS[t]) return { product: PLAN_NAME[t], billing: "Yearly (20% off)", listPrice: TIER_AMOUNTS[t] * 12 };
    if (amount === Math.round(TIER_AMOUNTS[t] * 0.8))
      return { product: PLAN_NAME[t], billing: "Monthly (20% partner code)", listPrice: TIER_AMOUNTS[t] };
  }
  return { product: "Glufloat plan", billing: isYearlyAmount(amount) ? "Yearly" : "Other amount", listPrice: amount };
}

const PAYSTACK_REF = /Paystack\s+(\S+)/i;

/** What a hand-recorded sale was, from the words the app wrote on it. */
export function describeOtherSale(s: OtherSaleIn): {
  customerType: CustomerType;
  customer: string;
  product: string;
  billing: string;
  method: Method;
  reference: string;
} {
  const note = s.note ?? "";
  const paystack = note.match(PAYSTACK_REF);
  const parts = note.split(",").map((x) => x.trim()).filter(Boolean);
  const billingFrom = (txt: string) => (/12 months/.test(txt) ? "Yearly" : /1 month/.test(txt) ? "Monthly" : "");
  const after = (prefix: string) => s.source.slice(prefix.length).trim();

  if (s.source.startsWith("Dietitian patient:")) {
    return {
      customerType: "Dietitian's patient",
      customer: `Patient of ${after("Dietitian patient:")}`,
      product: "Dietitian care programme",
      billing: "Monthly",
      method: "Paystack",
      reference: paystack ? paystack[1] : "",
    };
  }
  if (s.source.startsWith("Dietitian:") || s.source.startsWith("Hospital:")) {
    const isDiet = s.source.startsWith("Dietitian:");
    // Invoices: "INV-0004, Care 50, 1 month". Paystack plans: "5 Patients, 1 month, Paystack ref".
    const planPart = paystack ? parts[0] : parts[1];
    return {
      customerType: isDiet ? "Dietitian practice" : "Hospital",
      customer: after(isDiet ? "Dietitian:" : "Hospital:"),
      product: `${isDiet ? "Dietitian practice plan" : "Hospital plan"}${planPart ? `: ${planPart}` : ""}`,
      billing: billingFrom(note) || "Monthly",
      method: paystack ? "Paystack" : "Bank transfer (invoice)",
      reference: paystack ? paystack[1] : (parts[0] ?? ""),
    };
  }
  return {
    customerType: "Other",
    customer: s.source,
    product: note ? `Other sale: ${note}` : "Other sale",
    billing: "One-off",
    method: paystack ? "Paystack" : "Recorded by hand",
    reference: paystack ? paystack[1] : "",
  };
}

/** "C-0007": a person's customer number, by the order they first ever paid. */
export function customerNumbers(input: SalesInput): Map<string, string> {
  const first = new Map<string, number>();
  const see = (who: string, at: number) => {
    const cur = first.get(who);
    if (cur === undefined || at < cur) first.set(who, at);
  };
  for (const p of input.payments) see(p.payer, p.paidAt);
  for (const o of input.other) if (o.patientUser) see(o.patientUser, Date.parse(`${o.receivedOn}T12:00:00Z`));
  const ordered = [...first].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
  return new Map(ordered.map(([who], i) => [who, `C-${String(i + 1).padStart(4, "0")}`]));
}

export function buildSalesRecord(input: SalesInput, months: SalesMonths): SalesRecord {
  const window = salesWindow(months, input.now);
  const inWin = (day: string) => day >= window.fromDay && day <= window.toDay;
  const numbers = customerNumbers(input);
  type Draft = Omit<SaleLine, "no"> & { at: number; who: string };
  const drafts: Draft[] = [];

  for (const p of input.payments) {
    const day = watDayOf(p.paidAt);
    if (!inWin(day)) continue;
    const d = describePlanAmount(p.amount);
    const fee = paystackFee(p.amount);
    drafts.push({
      at: p.paidAt,
      who: p.payer,
      day,
      reference: p.reference ?? "",
      customer: numbers.get(p.payer) ?? "C-?",
      customerType: "Individual",
      product: d.product,
      billing: d.billing,
      listPrice: d.listPrice,
      discount: Math.max(0, d.listPrice - p.amount),
      amount: p.amount,
      method: "Paystack",
      fee,
      net: p.amount - fee,
    });
  }

  for (const o of input.other) {
    if (!inWin(o.receivedOn)) continue;
    const d = describeOtherSale(o);
    const fee = d.method === "Paystack" ? paystackFee(o.amount) : 0;
    const num = o.patientUser ? numbers.get(o.patientUser) : undefined;
    drafts.push({
      at: Date.parse(`${o.receivedOn}T12:00:00Z`),
      who: o.patientUser ?? `org:${d.customer}`,
      day: o.receivedOn,
      reference: d.reference,
      customer: num ? `${num} (${d.customer.replace(/^Patient of /, "patient of ")})` : d.customer,
      customerType: d.customerType,
      product: d.product,
      billing: d.billing,
      listPrice: o.amount,
      discount: 0,
      amount: o.amount,
      method: d.method,
      fee,
      net: o.amount - fee,
    });
  }

  drafts.sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at || a.reference.localeCompare(b.reference));
  const lines: SaleLine[] = drafts.map(({ at: _at, who: _who, ...l }, i) => ({ no: i + 1, ...l }));

  // A customer is "new" when their first ever payment falls inside the window.
  const firstDay = new Map<string, string>();
  const seeDay = (who: string, day: string) => {
    const cur = firstDay.get(who);
    if (!cur || day < cur) firstDay.set(who, day);
  };
  for (const p of input.payments) seeDay(p.payer, watDayOf(p.paidAt));
  for (const o of input.other) seeDay(o.patientUser ?? `org:${describeOtherSale(o).customer}`, o.receivedOn);
  const who = new Set(drafts.map((d) => d.who));
  const newCustomers = [...who].filter((w) => inWin(firstDay.get(w) ?? "")).length;

  const bucket = (label: string, ls: SaleLine[]): Bucket => ({
    label,
    count: ls.length,
    gross: sum(ls.map((l) => l.amount)),
    fee: sum(ls.map((l) => l.fee)),
    net: sum(ls.map((l) => l.net)),
  });
  const groupBy = (key: (l: SaleLine) => string) => {
    const m = new Map<string, SaleLine[]>();
    for (const l of lines) m.set(key(l), [...(m.get(key(l)) ?? []), l]);
    return [...m].map(([label, ls]) => bucket(label, ls)).sort((a, b) => b.gross - a.gross || a.label.localeCompare(b.label));
  };

  const gross = sum(lines.map((l) => l.amount));
  return {
    window,
    lines,
    totals: {
      count: lines.length,
      gross,
      discounts: sum(lines.map((l) => l.discount)),
      listTotal: sum(lines.map((l) => l.listPrice)),
      fee: sum(lines.map((l) => l.fee)),
      net: sum(lines.map((l) => l.net)),
      customers: who.size,
      newCustomers,
      average: lines.length ? Math.round(gross / lines.length) : null,
      largest: lines.length ? Math.max(...lines.map((l) => l.amount)) : null,
    },
    byMonth: window.monthKeys.map((key) => ({
      key,
      ...bucket(monthLabel(key), lines.filter((l) => l.day.startsWith(key))),
    })),
    byProduct: groupBy((l) => (l.customerType === "Individual" ? `${l.product}, ${l.billing.split(" ")[0].toLowerCase()}` : l.product.split(":")[0])),
    byMethod: groupBy((l) => l.method),
    byCustomerType: groupBy((l) => l.customerType),
  };
}

/** "2026-10" -> "October 2026". */
export function monthLabel(key: string): string {
  return new Date(`${key}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** "2026-10-01" -> "1 October 2026". */
export function longDay(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** "2026-10-01" -> "01 Oct 2026". */
export function shortDay(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

/** "1,500.00" from kobo, for a table whose header already says NGN. */
export function money(kobo: number): string {
  return (kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function sum(ns: number[]): number {
  return ns.reduce((n, x) => n + x, 0);
}

export const WINDOW_TITLE: Record<SalesMonths, string> = {
  1: "This month",
  3: "Last 3 months",
  6: "Last 6 months",
  12: "Last 12 months",
};
