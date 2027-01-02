"use client";

import { useState } from "react";
import { QrCode } from "lucide-react";
import { buildPosterPdf } from "@/lib/hospitalPdf";

/** Downloads a hospital's A4 QR code flyer, the same one its admin gets (2026-12-15). */
export default function HospitalPosterButton({ name, code, rewards }: { name: string; code: string; rewards: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      aria-label={`Download QR code flyer for ${name}`}
      onClick={async () => {
        setBusy(true);
        try {
          (await buildPosterPdf({ name, code }, { rewards })).save(`glufloat-qr-code-${code}.pdf`);
        } finally {
          setBusy(false);
        }
      }}
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-leaf px-3 py-1.5 text-xs font-bold text-white hover:bg-leaf-deep disabled:opacity-50"
    >
      <QrCode className="h-3.5 w-3.5" /> {busy ? "Getting it ready..." : "QR flyer"}
    </button>
  );
}
