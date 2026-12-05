// Logika murni webhook WhatsApp Cloud API: verifikasi tanda tangan dan pemetaan status.
import { createHmac, timingSafeEqual } from "node:crypto";

export type StatusMeta = {
  id?: string;
  status?: string;
  timestamp?: string;
  errors?: { code?: number; title?: string }[];
};

export type PatchStatus = { dari: string[]; data: Record<string, string> };

// Bandingkan digest dalam waktu konstan; panjang berbeda langsung ditolak.
export function tandaTanganCocok(raw: string, secret: string, diterima: string | null) {
  const harap = createHmac("sha256", secret).update(raw).digest("hex");
  const aktual = (diterima ?? "").replace(/^sha256=/, "");
  const a = Buffer.from(harap);
  const b = Buffer.from(aktual);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Status Meta hanya boleh maju; event yang datang terlambat tidak menurunkan status.
export function patchStatus(s: StatusMeta): PatchStatus | null {
  const waktu = s.timestamp ? new Date(Number(s.timestamp) * 1000).toISOString() : new Date().toISOString();
  switch (s.status) {
    case "sent":
      return { dari: ["SENT"], data: { status_pengiriman: "SENT", dikirim_at: waktu } };
    case "delivered":
      return { dari: ["SENT", "DELIVERED"], data: { status_pengiriman: "DELIVERED", diterima_at: waktu } };
    case "read":
      return { dari: ["SENT", "DELIVERED", "READ"], data: { status_pengiriman: "READ", dibaca_at: waktu } };
    case "failed":
      return {
        dari: ["QUEUED", "SENT", "DELIVERED", "READ"],
        data: { status_pengiriman: "FAILED", kode_error: String(s.errors?.[0]?.code ?? "UNKNOWN") },
      };
    default:
      return null;
  }
}
