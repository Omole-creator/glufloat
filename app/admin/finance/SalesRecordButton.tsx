"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, FileSpreadsheet, Loader2, Receipt } from "lucide-react";
import { jsPDF } from "jspdf";
import {
  longDay,
  money,
  SALES_MONTH_CHOICES,
  shortDay,
  WINDOW_TITLE,
  type Bucket,
  type SalesMonths,
  type SalesRecord,
} from "@/lib/salesRecord";

type RGB = [number, number, number];
const BRAND: RGB = [27, 95, 170];
const BRAND_DEEP: RGB = [11, 46, 89];
const LEAF: RGB = [62, 155, 79];
const INK: RGB = [12, 42, 71];
const SOFT: RGB = [96, 112, 132];
const MIST: RGB = [238, 245, 252];
const LINE: RGB = [221, 230, 240];
const LEAF_MIST: RGB = [234, 246, 236];

const BUSINESS = {
  name: "Glufloat",
  tagline: "Daily meal guidance for people living with diabetes in Nigeria",
  address: "11 Idris Ogunlaja Drive, Majek, Lagos, Nigeria",
  phones: "0904 874 4395, 0904 244 5171",
  emails: "glufloat@gmail.com, support@glufloat.com",
  web: "www.glufloat.com",
};

/** The logo, shrunk first so the PDF stays small (same as lib/hospitalPdf.ts). */
async function logoDataUrl(): Promise<string | null> {
  try {
    const img = new Image();
    img.src = "/logo-mark.png";
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 160;
    c.getContext("2d")?.drawImage(img, 0, 0, 160, 160);
    return c.toDataURL("image/png");
  } catch {
    return null;
  }
}

const N = (kobo: number) => `NGN ${money(kobo)}`;

async function buildPdf(r: SalesRecord): Promise<jsPDF> {
  const logo = await logoDataUrl();
  const doc = new jsPDF({ compress: true });
  const periodText = `${longDay(r.window.fromDay)} to ${longDay(r.window.toDay)}`;
  const prepared = longDay(r.window.toDay);
  const recordNo = `SR-${r.window.toDay.replace(/-/g, "")}-${String(r.window.months).padStart(2, "0")}`;

  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
  const color = (c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
  const draw = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2]);
  const font = (style: "normal" | "bold" | "italic", size: number) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
  };

  // ---- Page 1: header band ---------------------------------------------------------
  const W = 210;
  const M = 14;
  fill(BRAND_DEEP);
  doc.rect(0, 0, W, 46, "F");
  fill(BRAND);
  doc.rect(0, 0, W * 0.62, 46, "F");
  fill(LEAF);
  doc.rect(0, 46, W, 2.2, "F");

  fill([255, 255, 255]);
  doc.roundedRect(M, 12, 18, 18, 3, 3, "F");
  if (logo) doc.addImage(logo, "PNG", M + 1.5, 13.5, 15, 15);

  color([255, 255, 255]);
  font("bold", 22);
  doc.text("Sales Record", M + 24, 21);
  font("normal", 9.5);
  doc.text(`${BUSINESS.name}  ·  ${BUSINESS.tagline}`, M + 24, 27.5, { maxWidth: 110 });
  font("bold", 9);
  doc.text(WINDOW_TITLE[r.window.months].toUpperCase(), M + 24, 38);

  const rx = W - M;
  font("normal", 7.5);
  color([200, 220, 245]);
  doc.text("RECORD NO.", rx, 14, { align: "right" });
  doc.text("PERIOD", rx, 24, { align: "right" });
  doc.text("PREPARED ON", rx, 36.5, { align: "right" });
  color([255, 255, 255]);
  font("bold", 9.5);
  doc.text(recordNo, rx, 18.5, { align: "right" });
  doc.text(`${shortDay(r.window.fromDay)} to`, rx, 28.3, { align: "right" });
  doc.text(shortDay(r.window.toDay), rx, 32.3, { align: "right" });
  doc.text(prepared, rx, 41, { align: "right" });

  // ---- Business details ----------------------------------------------------------
  let y = 58;
  const label = (t: string, x: number, yy: number) => {
    font("bold", 7.5);
    color(BRAND);
    doc.text(t.toUpperCase(), x, yy);
  };
  const lineText = (t: string, x: number, yy: number, bold = false) => {
    font(bold ? "bold" : "normal", 9);
    color(INK);
    doc.text(t, x, yy);
  };
  label("Business", M, y);
  lineText(BUSINESS.name, M, y + 5.5, true);
  lineText(BUSINESS.address, M, y + 10.5);
  lineText(`Phone: ${BUSINESS.phones}`, M, y + 15.5);
  lineText(`Email: ${BUSINESS.emails}`, M, y + 20.5);
  lineText(`Website: ${BUSINESS.web}`, M, y + 25.5);

  const cx = 122;
  label("This record covers", cx, y);
  lineText(periodText, cx, y + 5.5, true);
  lineText("Currency: Nigerian Naira (NGN)", cx, y + 10.5);
  const methods = r.byMethod.map((m) => m.label.replace(" (invoice)", "").toLowerCase().replace("paystack", "Paystack"));
  lineText(methods.length ? `Collected by: ${methods.join(", ")}` : "No sales in this period", cx, y + 15.5);
  lineText(`Months: ${r.byMonth.map((m) => m.label.split(" ")[0].slice(0, 3)).join(", ")}`, cx, y + 20.5);
  if (r.window.clamped) {
    font("italic", 8);
    color(SOFT);
    doc.text("Glufloat began selling in July 2026.", cx, y + 25.5);
  }

  // ---- Headline tiles -------------------------------------------------------------
  y += 34;
  const t = r.totals;
  const tiles: { l: string; v: string; s?: string; green?: boolean }[] = [
    { l: "Total sales (gross)", v: N(t.gross), s: `${t.count} sale${t.count === 1 ? "" : "s"}`, green: true },
    { l: "Net after Paystack fees", v: N(t.net), s: `Fees about ${N(t.fee)}` },
    { l: "Paying customers", v: String(t.customers), s: `${t.newCustomers} new in this period` },
    { l: "Average sale", v: t.average === null ? "-" : N(t.average), s: t.largest === null ? "" : `Largest ${N(t.largest)}` },
  ];
  const tw = (W - 2 * M - 3 * 4) / 4;
  tiles.forEach((tile, i) => {
    const x = M + i * (tw + 4);
    fill(tile.green ? LEAF : MIST);
    doc.roundedRect(x, y, tw, 25, 2.5, 2.5, "F");
    if (!tile.green) {
      fill(BRAND);
      doc.rect(x, y + 3, 1.2, 19, "F");
    }
    font("normal", 7.5);
    color(tile.green ? [225, 245, 228] : SOFT);
    doc.text(tile.l, x + 4, y + 6.5);
    font("bold", tile.v.length > 15 ? 10.5 : 12);
    color(tile.green ? [255, 255, 255] : BRAND_DEEP);
    doc.text(tile.v, x + 4, y + 14.5);
    font("normal", 7);
    color(tile.green ? [225, 245, 228] : SOFT);
    if (tile.s) doc.text(tile.s, x + 4, y + 20.5);
  });
  y += 33;

  // ---- Summary tables ---------------------------------------------------------------
  const newPortraitPage = () => {
    doc.addPage("a4", "portrait");
    y = 20;
  };
  const sectionTitle = (title: string, h: number) => {
    if (y + h > 275) newPortraitPage();
    fill(LEAF);
    doc.rect(M, y - 3.6, 1.6, 5, "F");
    font("bold", 11.5);
    color(BRAND_DEEP);
    doc.text(title, M + 4, y);
    y += 5;
  };
  const summaryTable = (title: string, first: string, rows: Bucket[], opts: { showTotal?: boolean } = {}) => {
    const rh = 7;
    sectionTitle(title, 14 + rh * (rows.length + 2));
    const cols = [
      { h: first, x: M + 3, align: "left" as const },
      { h: "Sales", x: 104, align: "right" as const },
      { h: "Gross (NGN)", x: 136, align: "right" as const },
      { h: "Paystack fee (NGN)", x: 168, align: "right" as const },
      { h: "Net (NGN)", x: W - M - 3, align: "right" as const },
    ];
    fill(BRAND);
    doc.rect(M, y, W - 2 * M, rh, "F");
    font("bold", 8);
    color([255, 255, 255]);
    cols.forEach((c) => doc.text(c.h, c.x, y + 4.7, { align: c.align }));
    y += rh;
    const put = (vals: string[], bold: boolean) => {
      font(bold ? "bold" : "normal", 8.5);
      color(INK);
      cols.forEach((c, i) => doc.text(vals[i], c.x, y + 4.7, { align: c.align }));
    };
    if (!rows.length) {
      font("italic", 8.5);
      color(SOFT);
      doc.text("No sales in this period.", M + 3, y + 4.7);
      y += rh;
    }
    rows.forEach((b, i) => {
      if (i % 2 === 1) {
        fill(MIST);
        doc.rect(M, y, W - 2 * M, rh, "F");
      }
      put([b.label, String(b.count), money(b.gross), money(b.fee), money(b.net)], false);
      y += rh;
    });
    if (opts.showTotal !== false && rows.length) {
      fill(LEAF_MIST);
      doc.rect(M, y, W - 2 * M, rh, "F");
      draw(LEAF);
      doc.setLineWidth(0.4);
      doc.line(M, y, W - M, y);
      put(["Total", String(t.count), money(t.gross), money(t.fee), money(t.net)], true);
      y += rh;
    }
    y += 9;
  };

  summaryTable("Sales by month", "Month", r.byMonth);
  summaryTable("Sales by product", "Product", r.byProduct);
  summaryTable("Sales by type of customer", "Customer type", r.byCustomerType);
  summaryTable("Sales by payment method", "Payment method", r.byMethod);

  // ---- Notes -----------------------------------------------------------------------------
  const notes = [
    "Sales are money customers paid Glufloat: Glufloat plan payments, hospital and dietitian plans, and payments from dietitians' patients. Grants, investments and money from the founders are not sales and are not in this record.",
    "Glufloat's business bank account was opened recently, so no bank statement is attached. Card, bank transfer and USSD payments were collected through Paystack. Every Paystack payment has a reference in the list of sales, and each can be checked in Glufloat's Paystack account.",
    "Paystack fees are estimated from Paystack's published local rate (1.5%, plus N100 on N2,500 and above, at most N2,000). The exact fee is on each settlement in Paystack.",
    "People are shown as customer numbers, not names, to protect their health privacy. Names are kept in Glufloat's records. Hospitals and dietitians' practices are businesses and are named.",
    "Test and demo accounts used by the Glufloat team are left out. Dates are Nigerian time (WAT).",
  ];
  const noteLines = notes.map((n) => doc.splitTextToSize(n, W - 2 * M - 10) as string[]);
  const notesH = 12 + noteLines.reduce((h, ls) => h + ls.length * 3.8 + 2, 0);
  sectionTitle("About this record", notesH);
  fill(MIST);
  doc.roundedRect(M, y - 1, W - 2 * M, notesH - 8, 2.5, 2.5, "F");
  y += 4;
  noteLines.forEach((ls) => {
    fill(BRAND);
    doc.circle(M + 4, y - 1.1, 0.8, "F");
    font("normal", 8);
    color(INK);
    doc.text(ls, M + 7.5, y);
    y += ls.length * 3.8 + 2;
  });

  // ---- The list of every sale (landscape) -------------------------------------------
  const LW = 297;
  const LM = 12;
  const cols: { h: string; w: number; right?: boolean; get: (l: SalesRecord["lines"][number]) => string }[] = [
    { h: "No.", w: 8, get: (l) => String(l.no) },
    { h: "Date", w: 19, get: (l) => shortDay(l.day) },
    { h: "Reference", w: 31, get: (l) => l.reference || "-" },
    { h: "Customer", w: 36, get: (l) => l.customer },
    { h: "Customer type", w: 23, get: (l) => l.customerType },
    { h: "Product", w: 35, get: (l) => l.product },
    { h: "Billing", w: 24, get: (l) => l.billing },
    { h: "Discount", w: 17, right: true, get: (l) => (l.discount ? money(l.discount) : "-") },
    { h: "Amount paid", w: 20, right: true, get: (l) => money(l.amount) },
    { h: "Method", w: 23, get: (l) => l.method },
    { h: "Fee (est.)", w: 16, right: true, get: (l) => (l.fee ? money(l.fee) : "-") },
    { h: "Net", w: 20, right: true, get: (l) => money(l.net) },
  ];
  const tableW = cols.reduce((s, c) => s + c.w, 0);
  const startX = LM + (LW - 2 * LM - tableW) / 2;
  const xs: number[] = [];
  cols.reduce((x, c) => (xs.push(x), x + c.w), startX);

  const ledgerHeader = (first: boolean) => {
    doc.addPage("a4", "landscape");
    fill(BRAND_DEEP);
    doc.rect(0, 0, LW, 18, "F");
    fill(LEAF);
    doc.rect(0, 18, LW, 1.4, "F");
    if (logo) {
      fill([255, 255, 255]);
      doc.roundedRect(LM, 4, 10, 10, 2, 2, "F");
      doc.addImage(logo, "PNG", LM + 1, 5, 8, 8);
    }
    font("bold", 12);
    color([255, 255, 255]);
    doc.text(first ? "Every sale in this period" : "Every sale (continued)", LM + 14, 11.3);
    font("normal", 8.5);
    color([200, 220, 245]);
    doc.text(`${periodText}  ·  ${recordNo}  ·  amounts in NGN`, LW - LM, 11.3, { align: "right" });
    y = 27;
    fill(BRAND);
    doc.rect(startX, y, tableW, 7.5, "F");
    font("bold", 7.3);
    color([255, 255, 255]);
    cols.forEach((c, i) => doc.text(c.h, c.right ? xs[i] + c.w - 1.5 : xs[i] + 1.5, y + 4.9, { align: c.right ? "right" : "left" }));
    y += 7.5;
  };

  ledgerHeader(true);
  if (!r.lines.length) {
    font("italic", 9);
    color(SOFT);
    doc.text("No sales in this period.", startX + 2, y + 7);
    y += 12;
  }
  r.lines.forEach((l, idx) => {
    font("normal", 7.3);
    const cells = cols.map((c) => doc.splitTextToSize(c.get(l), c.w - 3) as string[]);
    const n = Math.min(3, Math.max(...cells.map((c) => c.length)));
    const rh = 3.4 * n + 3;
    if (y + rh > 192) ledgerHeader(false);
    if (idx % 2 === 1) {
      fill(MIST);
      doc.rect(startX, y, tableW, rh, "F");
    }
    font("normal", 7.3);
    color(INK);
    cells.forEach((c, i) => {
      const col = cols[i];
      const text = c.slice(0, 3);
      if (col.h === "Amount paid") font("bold", 7.3);
      doc.text(text, col.right ? xs[i] + col.w - 1.5 : xs[i] + 1.5, y + 4.2, { align: col.right ? "right" : "left" });
      if (col.h === "Amount paid") font("normal", 7.3);
    });
    y += rh;
  });
  if (r.lines.length) {
    if (y + 9 > 192) ledgerHeader(false);
    fill(LEAF_MIST);
    doc.rect(startX, y, tableW, 8, "F");
    draw(LEAF);
    doc.setLineWidth(0.5);
    doc.line(startX, y, startX + tableW, y);
    font("bold", 7.8);
    color(BRAND_DEEP);
    doc.text(`Total: ${t.count} sale${t.count === 1 ? "" : "s"}`, xs[0] + 1.5, y + 5.2);
    const at = (h: string) => cols.findIndex((c) => c.h === h);
    const right = (h: string, v: string) => {
      const i = at(h);
      doc.text(v, xs[i] + cols[i].w - 1.5, y + 5.2, { align: "right" });
    };
    right("Discount", money(t.discounts));
    right("Amount paid", money(t.gross));
    right("Fee (est.)", money(t.fee));
    right("Net", money(t.net));
  }

  // ---- Footer on every page --------------------------------------------------------
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();
    draw(LINE);
    doc.setLineWidth(0.3);
    doc.line(12, ph - 11, pw - 12, ph - 11);
    font("normal", 7.3);
    color(SOFT);
    doc.text(`Glufloat Sales Record  ·  ${periodText}`, 12, ph - 6.5);
    doc.text(BUSINESS.web, pw / 2, ph - 6.5, { align: "center" });
    doc.text(`Page ${p} of ${pages}`, pw - 12, ph - 6.5, { align: "right" });
  }
  return doc;
}

/**
 * "Sales record" on /admin/finance: pick 1, 3, 6 or 12 months and get a
 * branded PDF (or the same lines for Excel).
 */
export default function SalesRecordButton() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<SalesMonths | null>(null);
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const download = async (months: SalesMonths) => {
    setBusy(months);
    setError("");
    try {
      const res = await fetch(`/api/admin/finance/sales?months=${months}`, { cache: "no-store" });
      if (!res.ok) throw new Error("bad");
      const record = (await res.json()) as SalesRecord;
      const doc = await buildPdf(record);
      doc.save(`glufloat-sales-record-${record.window.fromDay}-to-${record.window.toDay}.pdf`);
      setOpen(false);
    } catch {
      setError("Could not make the sales record. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const order: SalesMonths[] = [...SALES_MONTH_CHOICES];
  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex h-10 items-center gap-2 rounded-xl bg-leaf px-3.5 text-sm font-bold text-white transition-colors hover:bg-leaf-deep"
      >
        <Receipt className="h-4 w-4" /> Sales record <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-72 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-[#e3e9f1]">
          <p className="border-b border-[#e3e9f1] bg-brand px-4 py-2.5 text-xs font-bold uppercase tracking-[0.08em] text-white">
            Download sales record
          </p>
          <ul className="divide-y divide-[#eef2f7]">
            {order.map((m) => (
              <li key={m} className="flex items-center gap-2 px-3 py-2">
                <button
                  onClick={() => download(m)}
                  disabled={busy !== null}
                  className="flex flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm font-semibold text-ink hover:bg-mist disabled:opacity-60"
                >
                  {busy === m ? <Loader2 className="h-4 w-4 animate-spin text-brand" /> : <Receipt className="h-4 w-4 text-brand" />}
                  <span>
                    {WINDOW_TITLE[m]}
                    <span className="ml-1.5 text-[11px] font-normal text-ink/50">PDF</span>
                  </span>
                </button>
                <a
                  href={`/api/admin/finance/sales?months=${m}&format=csv`}
                  aria-label={`${WINDOW_TITLE[m]} for Excel`}
                  title="For Excel (CSV)"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e3e9f1] px-2 text-xs font-bold text-ink/70 hover:border-brand/40 hover:text-brand"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                </a>
              </li>
            ))}
          </ul>
          <p className="border-t border-[#e3e9f1] px-4 py-2 text-[11px] text-ink/55">Whole months, this month up to today.</p>
          {error && <p className="px-4 pb-3 text-xs font-semibold text-verdict-red">{error}</p>}
        </div>
      )}
    </div>
  );
}
