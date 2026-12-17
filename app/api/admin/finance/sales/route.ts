import { isAdmin } from "@/lib/adminSession";
import { createAdminClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/adminFetch";
import { isInternalEmail } from "@/lib/internalAccounts";
import {
  buildSalesRecord,
  money,
  SALES_MONTH_CHOICES,
  type SalesInput,
  type SalesMonths,
} from "@/lib/salesRecord";

export const dynamic = "force-dynamic";

/**
 * The sales record for /admin/finance: `?months=1|3|6|12`, JSON for the PDF
 * (built in the browser, like every other admin PDF), or `&format=csv` for
 * Excel. Admin only. People are customer numbers, never names or emails
 * (lib/salesRecord.ts).
 */
export async function GET(request: Request) {
  if (!(await isAdmin())) return new Response("Not allowed", { status: 401 });
  const url = new URL(request.url);
  const asked = Number(url.searchParams.get("months"));
  const months = (SALES_MONTH_CHOICES as readonly number[]).includes(asked) ? (asked as SalesMonths) : 3;

  const admin = createAdminClient();
  const [profiles, payments, income, patientPays] = await Promise.all([
    fetchAll<{ id: string; email: string }>(() => admin.from("profiles").select("id,email")),
    fetchAll<{ user_id: string | null; email: string | null; reference: string | null; amount: number; status: string; paid_at: string | null }>(
      () => admin.from("payments").select("user_id,email,reference,amount,status,paid_at"),
    ),
    fetchAll<{ received_on: string; amount: number; kind: string; source: string; note: string | null }>(() =>
      admin.from("finance_income").select("received_on,amount,kind,source,note").eq("kind", "other_revenue"),
    ),
    fetchAll<{ reference: string; user_id: string | null }>(() => admin.from("patient_payments").select("reference,user_id")),
  ]);
  if (!payments.ok) return Response.json({ error: "Could not read payments. Try again." }, { status: 500 });

  const internal = new Set(profiles.rows.filter((p) => isInternalEmail(p.email)).map((p) => p.id));
  const patientByRef = new Map(patientPays.rows.map((p) => [p.reference, p.user_id]));

  const input: SalesInput = {
    payments: payments.rows
      .filter((p) => p.status === "success" && p.paid_at && !(p.user_id && internal.has(p.user_id)) && !isInternalEmail(p.email))
      .map((p) => ({
        payer: p.user_id ?? (p.email ?? "").toLowerCase(),
        reference: p.reference,
        amount: Number(p.amount) || 0,
        paidAt: new Date(p.paid_at as string).getTime(),
      })),
    other: income.rows
      .map((i) => {
        const ref = (i.note ?? "").match(/Paystack\s+(\S+)/i)?.[1];
        const patientUser = ref ? (patientByRef.get(ref) ?? null) : null;
        return { receivedOn: i.received_on, amount: Number(i.amount) || 0, source: i.source, note: i.note, patientUser };
      })
      .filter((o) => !(o.patientUser && internal.has(o.patientUser))),
    now: Date.now(),
  };
  const record = buildSalesRecord(input, months);

  if (url.searchParams.get("format") === "csv") {
    const esc = (v: string | number) => {
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const head = [
      "No",
      "Date",
      "Reference",
      "Customer",
      "Customer type",
      "Product",
      "Billing",
      "List price (NGN)",
      "Discount (NGN)",
      "Amount paid (NGN)",
      "Payment method",
      "Paystack fee, estimated (NGN)",
      "Net received (NGN)",
    ];
    const rows = record.lines.map((l) =>
      [l.no, l.day, l.reference, l.customer, l.customerType, l.product, l.billing, money(l.listPrice), money(l.discount), money(l.amount), l.method, money(l.fee), money(l.net)]
        .map(esc)
        .join(","),
    );
    const t = record.totals;
    rows.push(["", "", "", "", "", "", "Total", money(t.listTotal), money(t.discounts), money(t.gross), "", money(t.fee), money(t.net)].map(esc).join(","));
    const body = "\uFEFF" + [head.map(esc).join(","), ...rows].join("\r\n");
    return new Response(body, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="glufloat-sales-record-${record.window.fromDay}-to-${record.window.toDay}.csv"`,
        "cache-control": "no-store",
      },
    });
  }

  return Response.json(record, { headers: { "cache-control": "no-store" } });
}
