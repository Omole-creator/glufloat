"use client";

import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { ANNUAL_MONTHS_PAID, planName, practicePlanName } from "@/lib/hospitalPlans";
import type { InvoiceSettings } from "@/lib/invoiceSettings";
import { isNurseCode, nursePath } from "@/lib/nurseCodes";
import { SITE_URL } from "@/lib/site";

/**
 * The three PDFs a hospital receives, drawn in the browser with jsPDF (the
 * same library as the doctor's report): a quote, an invoice, and the A4 poster
 * with the QR code patients scan to join.
 *
 * jsPDF's built-in fonts cannot draw the naira sign, so money is written
 * "NGN 100,000", which is also how a Nigerian bank statement writes it.
 */

const BRAND: [number, number, number] = [27, 95, 170];
const BRAND_DEEP: [number, number, number] = [11, 46, 89];
const INK: [number, number, number] = [12, 42, 71];
const SOFT: [number, number, number] = [70, 97, 122];
const MIST: [number, number, number] = [238, 245, 252];
const LEAF: [number, number, number] = [62, 155, 79];

export type HospitalForPdf = {
  name: string;
  /** 'dietitian' for a dietitian's practice: the invoice then says so. */
  kind?: string | null;
  code: string;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  city: string | null;
  state: string | null;
};

export type DocumentForPdf = {
  number: string;
  kind: "quote" | "invoice";
  plan: string;
  seats: number;
  billing: "monthly" | "annual";
  months: number;
  amount: number; // kobo
  vat_rate: number;
  notes: string | null;
  issued_on: string;
  due_on: string | null;
  status: "open" | "paid" | "void";
  paid_on: string | null;
};

export function ngn(kobo: number): string {
  return `NGN ${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function niceDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** The logo, shrunk to 160px first: the full-size file made every PDF 1MB+. */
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

/** A practice's join link. A nurse's is her own patient link, glufloat.com/nurseada. */
export function joinUrl(code: string): string {
  return isNurseCode(code) ? `${SITE_URL}${nursePath(code)}` : `${SITE_URL}/j/${code}`;
}

/** The short form people type: glufloat.com/j/4KQ7MD, or glufloat.com/nurseada. */
export function joinShort(code: string): string {
  return joinUrl(code).replace(/^https?:\/\/(www\.)?/, "");
}

/**
 * The rewards line on every patient flyer (founder, 2027-01-02). It never names
 * an amount, and never says "monthly": only people who reach the goal win.
 */
export const REWARDS_LINE = "Stay consistent. Earn points. Get rewarded.";

/**
 * Does this flyer carry REWARDS_LINE? A hospital's only while its prize switch
 * is on (its patients cannot win otherwise); dietitians, doctors and nurses always.
 */
export function showsRewards(h: { kind?: string | null; rewards_cash?: boolean | null }): boolean {
  return (h.kind ?? "hospital") === "hospital" ? h.rewards_cash === true : true;
}

function rewardsLine(pdf: jsPDF, x: number, y: number, size: number) {
  pdf.setTextColor(...LEAF);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(size);
  pdf.text(REWARDS_LINE, x, y, { align: "center" });
}

export async function buildDocumentPdf(
  doc: DocumentForPdf,
  hospital: HospitalForPdf,
  bank: InvoiceSettings,
): Promise<jsPDF> {
  const pdf = new jsPDF({ compress: true });
  const M = 16;
  const W = 210;
  const logo = await logoDataUrl();
  const isInvoice = doc.kind === "invoice";

  // Header band.
  pdf.setFillColor(...BRAND);
  pdf.rect(0, 0, W, 34, "F");
  if (logo) {
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(M, 9, 16, 16, 3, 3, "F");
    pdf.addImage(logo, "PNG", M + 2, 11, 12, 12);
  }
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.text("Glufloat", M + 21, 17);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.text(hospital.kind === "dietitian" ? "Glufloat for dietitians" : "Glufloat for hospitals", M + 21, 23);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.text(isInvoice ? "INVOICE" : "QUOTE", W - M, 18, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.text(doc.number, W - M, 25, { align: "right" });

  // Bill to / dates.
  let y = 48;
  pdf.setTextColor(...SOFT);
  pdf.setFontSize(8.5);
  pdf.text(isInvoice ? "BILL TO" : "PREPARED FOR", M, y);
  pdf.text("DETAILS", 120, y);
  y += 6;
  pdf.setTextColor(...INK);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text(pdf.splitTextToSize(hospital.name, 95), M, y);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  const who = [
    hospital.contact_name,
    [hospital.city, hospital.state].filter(Boolean).join(", "),
    hospital.contact_phone,
    hospital.contact_email,
  ].filter((x): x is string => !!x && x.trim().length > 0);
  who.forEach((line, i) => pdf.text(line, M, y + 6 + i * 5));

  const details: [string, string][] = [
    ["Date", niceDate(doc.issued_on)],
    [isInvoice ? "Pay by" : "Valid until", niceDate(doc.due_on)],
  ];
  if (doc.status === "paid") details.push(["Paid on", niceDate(doc.paid_on)]);
  details.forEach(([k, v], i) => {
    pdf.setTextColor(...SOFT);
    pdf.text(k, 120, y + i * 6);
    pdf.setTextColor(...INK);
    pdf.text(v, W - M, y + i * 6, { align: "right" });
  });

  // The line.
  y = 92;
  pdf.setFillColor(...MIST);
  pdf.rect(M, y, W - 2 * M, 9, "F");
  pdf.setTextColor(...SOFT);
  pdf.setFontSize(8.5);
  pdf.setFont("helvetica", "bold");
  pdf.text("DESCRIPTION", M + 3, y + 6);
  pdf.text("AMOUNT", W - M - 3, y + 6, { align: "right" });

  const subtotal = Math.round(doc.amount / (1 + Number(doc.vat_rate || 0)));
  const vat = doc.amount - subtotal;
  y += 16;
  pdf.setTextColor(...INK);
  pdf.setFontSize(11);
  pdf.text(`Glufloat ${hospital.kind === "dietitian" ? practicePlanName(doc.plan) : planName(doc.plan)}`, M + 3, y);
  pdf.text(ngn(subtotal), W - M - 3, y, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...SOFT);
  const period =
    doc.billing === "annual"
      ? `12 months of access, paid yearly (12 months for the price of ${ANNUAL_MONTHS_PAID})`
      : "1 month of access, paid monthly";
  const desc = [
    `Up to ${doc.seats} patients, each with everything in Glufloat Premium`,
    period,
    "Dashboard for your doctors and dietitians, free",
  ];
  desc.forEach((line, i) => pdf.text(line, M + 3, y + 6 + i * 5));
  y += 6 + desc.length * 5 + 4;
  pdf.setDrawColor(217, 230, 242);
  pdf.line(M, y, W - M, y);

  // Totals.
  y += 8;
  const row = (k: string, v: string, bold = false) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(bold ? 12 : 10);
    pdf.setTextColor(...(bold ? INK : SOFT));
    pdf.text(k, 130, y);
    pdf.text(v, W - M - 3, y, { align: "right" });
    y += bold ? 8 : 6;
  };
  row("Subtotal", ngn(subtotal));
  if (vat > 0) row(`VAT (${(Number(doc.vat_rate) * 100).toFixed(1)}%)`, ngn(vat));
  row(isInvoice ? "Total to pay" : "Total", ngn(doc.amount), true);

  if (doc.status === "paid") {
    pdf.setFillColor(...LEAF);
    pdf.roundedRect(M, y - 14, 34, 10, 2, 2, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text("PAID", M + 17, y - 7.2, { align: "center" });
  }

  // How to pay.
  y += 8;
  if (bank.accountNumber) {
    pdf.setFillColor(...MIST);
    pdf.roundedRect(M, y, W - 2 * M, 34, 3, 3, "F");
    pdf.setTextColor(...INK);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10.5);
    pdf.text("How to pay: bank transfer", M + 5, y + 8);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.5);
    const lines: [string, string][] = [
      ["Bank", bank.bankName],
      ["Account name", bank.accountName],
      ["Account number", bank.accountNumber],
    ];
    lines.forEach(([k, v], i) => {
      pdf.setTextColor(...SOFT);
      pdf.text(k, M + 5, y + 15 + i * 5.5);
      pdf.setTextColor(...INK);
      pdf.setFont("helvetica", "bold");
      pdf.text(v, M + 42, y + 15 + i * 5.5);
      pdf.setFont("helvetica", "normal");
    });
    pdf.setTextColor(...SOFT);
    pdf.setFontSize(8.5);
    pdf.text(`Please write ${doc.number} as the transfer description.`, M + 5, y + 31);
    y += 42;
  }

  if (doc.notes) {
    pdf.setTextColor(...SOFT);
    pdf.setFontSize(9);
    const lines = pdf.splitTextToSize(doc.notes, W - 2 * M);
    pdf.text(lines, M, y);
    y += lines.length * 4.5;
  }

  // Signed, bottom right, above the footer.
  if (bank.signature || bank.signName) {
    const sx = W - M - 62;
    const sy = Math.max(y + 8, 236);
    if (bank.signature) {
      try {
        const props = pdf.getImageProperties(bank.signature);
        const h = 18;
        const w = Math.min(60, (props.width / props.height) * h);
        pdf.addImage(bank.signature, "PNG", sx, sy, w, h);
      } catch {
        /* a broken image is left out, never a broken PDF */
      }
    }
    pdf.setDrawColor(200, 210, 222);
    pdf.line(sx, sy + 20, W - M, sy + 20);
    pdf.setTextColor(...INK);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.text(bank.signName || "Glufloat", sx, sy + 25.5);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(...SOFT);
    if (bank.signTitle) pdf.text(bank.signTitle, sx, sy + 30);
  }

  // Footer.
  pdf.setDrawColor(217, 230, 242);
  pdf.line(M, 280, W - M, 280);
  pdf.setTextColor(...SOFT);
  pdf.setFontSize(8.5);
  pdf.text("Glufloat  ·  www.glufloat.com  ·  care@glufloat.com", W / 2, 286, { align: "center" });
  return pdf;
}

/**
 * The A4 QR code flyer for the clinic wall: scan, or type the short address.
 * Blog tone and "right portion size" (founder, 2026-12-15). Shared by
 * hospitals (admin and the hospital's own QR code tab), dietitians, doctors
 * and nurses; `practice` says it is not a hospital, so the "sees everything
 * you record" line names the practice instead of "your doctor at X".
 * Help is WhatsApp only, never a call.
 */
export async function buildPosterPdf(
  hospital: { name: string; code: string },
  opts: { practice?: boolean; logo?: string | null; rewards?: boolean } = {},
): Promise<jsPDF> {
  const pdf = new jsPDF({ compress: true });
  const W = 210;
  const H = 297;
  const M = 18;
  const logo = opts.logo !== undefined ? opts.logo : await logoDataUrl();
  const url = joinUrl(hospital.code);
  const nurse = isNurseCode(hospital.code);
  const qr = await QRCode.toDataURL(url, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 480,
    color: { dark: "#0b2e59", light: "#ffffff" },
  });

  // Measure the blue top first, so a long hospital name never runs out of it.
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(34);
  const title = pdf.splitTextToSize("Living With Diabetes? You Can Still Enjoy Nigerian Food.", W - 2 * M);
  const titleLine = 13.2;
  const titleY = 56;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(13);
  // Never "free": the hospital may charge its patients for the programme.
  const sub = pdf.splitTextToSize(
    `You may be wondering what you can still eat. ${hospital.name}, in partnership with Glufloat, helps you eat the food you love at the right portion size, every meal.`,
    W - 2 * M,
  );
  const subLine = 6;
  const subY = titleY + (title.length - 1) * titleLine + 11;
  const bandH = subY + (sub.length - 1) * subLine + 10;

  pdf.setFillColor(...BRAND_DEEP);
  pdf.rect(0, 0, W, bandH, "F");
  pdf.setFillColor(...BRAND);
  pdf.circle(W - 10, 10, 60, "F");
  pdf.setFillColor(...BRAND_DEEP);
  pdf.circle(W - 10, 10, 44, "F");

  if (logo) {
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(M, 18, 18, 18, 4, 4, "F");
    pdf.addImage(logo, "PNG", M + 2.5, 20.5, 13, 13);
  }
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.text("Glufloat", logo ? 41 : M, 30);

  pdf.setFontSize(34);
  pdf.text(title, M, titleY, { lineHeightFactor: titleLine / (34 * 0.3528) });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(13);
  pdf.setTextColor(227, 237, 249);
  pdf.text(sub, M, subY, { lineHeightFactor: subLine / (13 * 0.3528) });

  // The QR code card.
  const size = 64;
  const qx = (W - size) / 2;
  const qy = bandH + 13;
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(217, 230, 242);
  pdf.setLineWidth(0.8);
  pdf.roundedRect(qx - 7, qy - 7, size + 14, size + 14, 6, 6, "FD");
  pdf.addImage(qr, "PNG", qx, qy, size, size);

  let y = qy + size + 16;
  pdf.setTextColor(...INK);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("Point your phone camera at this code", W / 2, y, { align: "center" });

  // The no-camera route, big enough to read across a waiting room.
  y += 8;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(...SOFT);
  pdf.text("No camera? Type this in your phone's browser:", W / 2, y, { align: "center" });
  y += 4;
  pdf.setFillColor(...MIST);
  pdf.roundedRect(30, y, W - 60, 15, 4, 4, "F");
  pdf.setTextColor(...BRAND);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.text(joinShort(hospital.code), W / 2, y + 10.3, { align: "center" });

  // Why keep recording: placed after the way in and before the steps, so the
  // last thing read before starting is that their care team uses it.
  const who = opts.practice ? hospital.name : `Your doctor at ${hospital.name}`;
  const head = opts.practice ? `${hospital.name} sees what you record.` : "Your doctor sees everything you record.";
  const what = nurse
    ? "the meals you save on Glufloat and your sugar tests before and after them"
    : "every meal and every sugar test you save on Glufloat";
  const body = `${who} can see ${what}, and will use them at your next clinic visits. So record every meal you eat and every sugar test you do.`;
  const cardX = M;
  const cardW = W - 2 * M;
  const textX = cardX + 17;
  pdf.setFontSize(11);
  pdf.setFont("helvetica", "bold");
  const headLines = pdf.splitTextToSize(head, cardW - 23);
  pdf.setFont("helvetica", "normal");
  const bodyLines = pdf.splitTextToSize(body, cardW - 23);
  const line = 5.2;
  // With the rewards line there is one more row at the foot, so the gaps are tighter.
  const cardY = y + (opts.rewards ? 20 : 23);
  const cardH = 10 + (headLines.length + bodyLines.length) * line;
  pdf.setFillColor(234, 247, 238);
  pdf.setDrawColor(194, 230, 204);
  pdf.setLineWidth(0.5);
  pdf.roundedRect(cardX, cardY, cardW, cardH, 5, 5, "FD");
  pdf.setFillColor(...LEAF);
  pdf.circle(cardX + 9, cardY + 8.5, 4.2, "F");
  pdf.setDrawColor(255, 255, 255);
  pdf.setLineWidth(1);
  pdf.lines([[1.6, 1.6], [3, -3.4]], cardX + 6.9, cardY + 8.6);
  pdf.setTextColor(...INK);
  pdf.setFont("helvetica", "bold");
  pdf.text(headLines, textX, cardY + 8, { lineHeightFactor: line / (11 * 0.3528) });
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(...SOFT);
  pdf.text(bodyLines, textX, cardY + 8 + headLines.length * line, { lineHeightFactor: line / (11 * 0.3528) });

  // Steps.
  const steps = ["Open the link", "Put your name, phone number and a password", "Start using Glufloat"];
  const sy = cardY + cardH + (opts.rewards ? 9 : 12);
  const colW = (W - 2 * M) / 3;
  steps.forEach((s, i) => {
    const x = M + i * colW;
    pdf.setFillColor(...BRAND);
    pdf.circle(x + 5, sy - 1.5, 5, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text(String(i + 1), x + 5, sy - 1.5, { align: "center", baseline: "middle" });
    pdf.setTextColor(...INK);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.text(pdf.splitTextToSize(s, colW - 16), x + 13, sy);
  });
  if (opts.rewards) rewardsLine(pdf, W / 2, Math.max(H - 18, sy + 11), 13);
  pdf.setTextColor(...INK);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.5);
  pdf.text("Need help? WhatsApp 0813 209 7317 or 0904 244 5171.", W / 2, H - 10, { align: "center" });
  return pdf;
}

/**
 * The flyer a doctor hands to each patient (founder, 2026-10-24). Half A4
 * (A5), one design for every doctor: only the doctor's name and QR code
 * change, so a rep prints any number of copies from one file. Doctors' names
 * already start with "Dr" (lib/doctorSignup.ts). Wording approved by the
 * founder word for word; change it only on his say.
 */
export async function buildDoctorFlyerPdf(doctor: { name: string; code: string }, priceNaira: number): Promise<jsPDF> {
  const pdf = new jsPDF({ compress: true, format: "a5" });
  const W = 148;
  const H = 210;
  const M = 12;
  const logo = await logoDataUrl();
  const qr = await QRCode.toDataURL(joinUrl(doctor.code), {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 420,
    color: { dark: "#0b2e59", light: "#ffffff" },
  });

  // Blue top: who it is from, and the headline.
  pdf.setFillColor(...BRAND_DEEP);
  pdf.rect(0, 0, W, 50, "F");
  pdf.setFillColor(...BRAND);
  pdf.circle(W - 4, 4, 34, "F");
  pdf.setFillColor(...BRAND_DEEP);
  pdf.circle(W - 4, 4, 24, "F");
  if (logo) {
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(M, 9, 11, 11, 2.5, 2.5, "F");
    pdf.addImage(logo, "PNG", M + 1.5, 10.5, 8, 8);
  }
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text("Glufloat", M + 14, 16.5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.text(pdf.splitTextToSize(`From ${doctor.name}`, W - 2 * M - 30), M, 28);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(17);
  pdf.text(["Know What To Eat With", "Diabetes, Every Meal"], M, 37);

  // The doctor's own note.
  let y = 58;
  pdf.setFont("helvetica", "italic");
  pdf.setFontSize(10.5);
  const note = pdf.splitTextToSize(
    "“I will be checking what you eat and your sugar tests on Glufloat. Please use it every day until your next visit.”",
    W - 2 * M - 10,
  );
  const noteH = note.length * 4.8 + 12;
  pdf.setFillColor(...MIST);
  pdf.roundedRect(M, y, W - 2 * M, noteH, 3, 3, "F");
  pdf.setFillColor(...LEAF);
  pdf.rect(M, y, 1.6, noteH, "F");
  pdf.setTextColor(...INK);
  pdf.text(note, M + 6, y + 6.5);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9.5);
  pdf.text(doctor.name, M + 6, y + 6.5 + note.length * 4.8 + 1.5);
  y += noteH + 8;

  // What it does.
  pdf.setTextColor(...BRAND);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.5);
  pdf.text("What Glufloat does for you", M, y);
  y += 5.5;
  const points = [
    "Picks your breakfast, lunch and dinner every day, from the Nigerian food you love.",
    "Shows you how to eat each meal, including the right portion size.",
    "Lets you save your sugar test numbers, so I can see them.",
    "When you save your sugar tests, I can see if your sugar goes too high or too low.",
  ];
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  for (const p of points) {
    const lines = pdf.splitTextToSize(p, W - 2 * M - 7);
    pdf.setFillColor(...LEAF);
    pdf.circle(M + 1.6, y - 1.1, 1.3, "F");
    pdf.setTextColor(...INK);
    pdf.text(lines, M + 6, y);
    y += lines.length * 4.4 + 1.8;
  }

  // How to start, beside the QR code.
  y += 3;
  const size = 44;
  const qx = W - M - size;
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(217, 230, 242);
  pdf.setLineWidth(0.6);
  pdf.roundedRect(qx - 3, y - 3, size + 6, size + 6, 3, 3, "FD");
  pdf.addImage(qr, "PNG", qx, y, size, size);

  pdf.setTextColor(...BRAND);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.5);
  pdf.text("How to start", M, y + 3);
  const steps = [
    "Point your phone camera at the code.",
    "Sign up.",
    `Use Glufloat free for 7 days. You do not need a card. After that, it is N${priceNaira.toLocaleString("en-NG")} a month.`,
  ];
  let sy = y + 10;
  const stepW = qx - M - 16;
  steps.forEach((s, i) => {
    pdf.setFillColor(...LEAF);
    pdf.circle(M + 2.6, sy - 1.2, 2.6, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.text(String(i + 1), M + 2.6, sy - 1.2, { align: "center", baseline: "middle" });
    pdf.setTextColor(...INK);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.5);
    const lines = pdf.splitTextToSize(s, stepW);
    pdf.text(lines, M + 7.5, sy);
    sy += lines.length * 4.4 + 2.4;
  });

  // The no-camera route.
  y = Math.max(sy, y + size + 6) + 2;
  pdf.setFillColor(...MIST);
  pdf.roundedRect(M, y, W - 2 * M, 12, 3, 3, "F");
  pdf.setTextColor(...SOFT);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.text("Or type:", M + 4, y + 7.6);
  pdf.setTextColor(...BRAND);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(joinShort(doctor.code), M + 17, y + 7.9);

  rewardsLine(pdf, W / 2, H - 10.5, 10.5);
  pdf.setTextColor(...SOFT);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.text("Need help with Glufloat? Call 0813 209 7317", W / 2, H - 5.5, { align: "center" });
  return pdf;
}

/**
 * A pharmacy branch's A4 poster, stuck on the wall (founder, 2026-11-18).
 * Staff will not explain Glufloat, so the poster has to tell the customer
 * everything by itself. Only the pharmacy's name, branch and code change.
 * The QR code and the typed address are the partner link
 * (glufloat.com/<code>), which applies the 20% off by itself. Wording
 * approved by the founder word for word; change it only on his say.
 */
export async function buildPharmacyPosterPdf(
  p: { name: string; branch: string | null; code: string },
  fromNaira: number,
): Promise<jsPDF> {
  return posterPdf({
    where: p.branch ? `${p.name}, ${p.branch}` : p.name,
    link: `${SITE_URL}/${p.code.toLowerCase()}`,
    offer: [
      { t: "Free for 7 days. You do not need a card.", bold: true },
      { t: `After that, plans start from N${fromNaira.toLocaleString("en-NG")} a month.`, bold: false },
      { t: `You get 20% off your first 3 months because you found Glufloat at ${p.name}.`, bold: true },
    ],
    signUp: "Sign up with your name, email and a password.",
  });
}

/**
 * A nurse partner's flyer (founder, 2026-11-24): the pharmacy poster's words,
 * with her name, her own QR code (/j/<code>, where her patients join her and
 * agree to what she sees), and Premium's one price, since her patients are
 * offered Premium only. No 20% off, and nothing about how she is paid.
 */
export async function buildNurseFlyerPdf(n: { name: string; code: string }, premiumNaira: number): Promise<jsPDF> {
  return posterPdf({
    where: n.name,
    link: joinUrl(n.code),
    offer: [
      { t: "Free for 7 days. You do not need a card.", bold: true },
      { t: `After that, it is N${premiumNaira.toLocaleString("en-NG")} a month.`, bold: false },
    ],
    signUp: "Sign up with your name, phone number and a password.",
  });
}

async function posterPdf(o: {
  where: string;
  link: string;
  offer: { t: string; bold: boolean }[];
  signUp: string;
}): Promise<jsPDF> {
  const pdf = new jsPDF({ compress: true, format: "a4" });
  const W = 210;
  const H = 297;
  const M = 16;
  const where = o.where;
  const link = o.link;
  const typed = link.replace(/^https?:\/\/(www\.)?/, "");
  const logo = await logoDataUrl();
  const qr = await QRCode.toDataURL(link, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 600,
    color: { dark: "#0b2e59", light: "#ffffff" },
  });

  // Blue top: who it is from, and the headline.
  pdf.setFillColor(...BRAND_DEEP);
  pdf.rect(0, 0, W, 64, "F");
  pdf.setFillColor(...BRAND);
  pdf.circle(W - 6, 6, 42, "F");
  pdf.setFillColor(...BRAND_DEEP);
  pdf.circle(W - 6, 6, 30, "F");
  if (logo) {
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(M, 9, 14, 14, 3, 3, "F");
    pdf.addImage(logo, "PNG", M + 2, 11, 10, 10);
  }
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text("Glufloat", M + 18, 18.5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(12);
  pdf.text(pdf.splitTextToSize(`From ${where}`, W - 2 * M - 40), M, 32);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(27);
  pdf.text(["Have diabetes? Here's what", "you should eat."], M, 44.5);

  let y = 76;
  pdf.setTextColor(...INK);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(13);
  const intro = pdf.splitTextToSize(
    "You can still eat the Nigerian food you love. Glufloat shows you how to eat it the right way.",
    W - 2 * M,
  );
  pdf.text(intro, M, y);
  y += intro.length * 6 + 5;

  // What it does.
  pdf.setTextColor(...BRAND);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("What Glufloat does for you", M, y);
  y += 7;
  const points = [
    "Picks your breakfast, lunch and dinner every day, from Nigerian food.",
    "Shows you how much of each food to eat, with pictures.",
    "Tells you if a food is good for your sugar before you eat it.",
    "Keeps your sugar test numbers and makes a report for your doctor.",
  ];
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(12.5);
  for (const t of points) {
    const lines = pdf.splitTextToSize(t, W - 2 * M - 9);
    pdf.setFillColor(...LEAF);
    pdf.circle(M + 2, y - 1.5, 1.8, "F");
    pdf.setTextColor(...INK);
    pdf.text(lines, M + 8, y);
    y += lines.length * 5.6 + 2;
  }

  // The offer, in a green box.
  y += 3;
  const offer = o.offer;
  pdf.setFontSize(12.5);
  const offerLines = offer.map((o) => ({ ...o, lines: pdf.splitTextToSize(o.t, W - 2 * M - 14) as string[] }));
  const boxH = offerLines.reduce((n, o) => n + o.lines.length * 5.6 + 2, 0) + 10;
  pdf.setFillColor(232, 245, 235);
  pdf.roundedRect(M, y, W - 2 * M, boxH, 4, 4, "F");
  pdf.setFillColor(...LEAF);
  pdf.rect(M, y, 2, boxH, "F");
  let oy = y + 9;
  for (const o of offerLines) {
    pdf.setFont("helvetica", o.bold ? "bold" : "normal");
    pdf.setTextColor(...INK);
    pdf.text(o.lines, M + 8, oy);
    oy += o.lines.length * 5.6 + 2;
  }
  y += boxH + 7;

  // How to start, beside a big QR code.
  const size = 50;
  const qx = W - M - size;
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(217, 230, 242);
  pdf.setLineWidth(0.7);
  pdf.roundedRect(qx - 4, y - 4, size + 8, size + 8, 4, 4, "FD");
  pdf.addImage(qr, "PNG", qx, y, size, size);

  pdf.setTextColor(...BRAND);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("How to start", M, y + 4);
  const steps = [
    "Point your phone camera at this code.",
    o.signUp,
    "Glufloat picks your next meal for you.",
  ];
  let sy = y + 14;
  const stepW = qx - M - 22;
  steps.forEach((s, i) => {
    pdf.setFillColor(...LEAF);
    pdf.circle(M + 3.5, sy - 1.6, 3.5, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.text(String(i + 1), M + 3.5, sy - 1.6, { align: "center", baseline: "middle" });
    pdf.setTextColor(...INK);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(12.5);
    const lines = pdf.splitTextToSize(s, stepW);
    pdf.text(lines, M + 10, sy);
    sy += lines.length * 5.6 + 4;
  });

  // The no-camera route.
  y = Math.max(sy, y + size + 6) + 4;
  pdf.setTextColor(...SOFT);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.text("No camera? Type this in your phone's browser:", W / 2, y, { align: "center" });
  y += 4;
  pdf.setFillColor(...MIST);
  pdf.roundedRect(M + 14, y, W - 2 * M - 28, 16, 4, 4, "F");
  pdf.setTextColor(...BRAND);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.text(typed, W / 2, y + 10.8, { align: "center" });
  y += 21.5;

  // The closing line and the medicine note.
  pdf.setTextColor(...INK);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("Before you eat, always check Glufloat.", W / 2, y, { align: "center" });
  y += 7;
  pdf.setFont("helvetica", "italic");
  pdf.setFontSize(11);
  pdf.setTextColor(...SOFT);
  const note = pdf.splitTextToSize(
    "Note: Glufloat does not replace your medicine. Keep taking your medicine the way your doctor told you.",
    W - 2 * M - 20,
  );
  pdf.text(note, W / 2, y, { align: "center" });

  rewardsLine(pdf, W / 2, H - 13, 13);
  pdf.setTextColor(...SOFT);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10.5);
  pdf.text("Need help? Call 0813 209 7317", W / 2, H - 6.5, { align: "center" });
  return pdf;
}
