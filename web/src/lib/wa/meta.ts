// Klien WhatsApp Cloud API resmi Meta (https://developers.facebook.com/docs/whatsapp/cloud-api).
// Pesan pertama ke penerima wajib berupa template yang sudah APPROVED di WhatsApp Manager.

import { BAHASA_TEMPLATE } from "./template";

export type HasilKirim = { ok: true; respons: string } | { ok: false; respons: string; bisaDiulang: boolean };

const VERSI_API = "v26.0";

// Kode error yang tidak akan berubah walau dicoba ulang:
// 100 parameter tidak valid, 131009 nilai parameter tidak valid, 131026 nomor tidak bisa menerima pesan,
// 132000 jumlah parameter tidak cocok, 132001 template tidak ada / belum disetujui,
// 132005 teks terlalu panjang, 132012 format parameter salah.
const GAGAL_PERMANEN = new Set([100, 131009, 131026, 132000, 132001, 132005, 132012]);

export function metaSiap() {
  return Boolean(process.env.META_WA_TOKEN && process.env.META_WA_PHONE_NUMBER_ID);
}

export async function kirimTemplate(nomor: string, namaTemplate: string, parameter: string[]): Promise<HasilKirim> {
  if (!metaSiap()) return { ok: false, respons: "META_WA_TOKEN / META_WA_PHONE_NUMBER_ID belum diisi", bisaDiulang: true };

  const body = {
    messaging_product: "whatsapp",
    to: nomor.replace(/\D/g, ""),
    type: "template",
    template: {
      name: namaTemplate,
      language: { code: BAHASA_TEMPLATE },
      components: parameter.length
        ? [{ type: "body", parameters: parameter.map((text) => ({ type: "text", text })) }]
        : [],
    },
  };

  try {
    const res = await fetch(`https://graph.facebook.com/${VERSI_API}/${process.env.META_WA_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.META_WA_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const teks = await res.text();
    if (res.ok) return { ok: true, respons: teks };

    let kode = 0;
    try {
      kode = (JSON.parse(teks) as { error?: { code?: number } }).error?.code ?? 0;
    } catch {}
    return { ok: false, respons: teks, bisaDiulang: !GAGAL_PERMANEN.has(kode) };
  } catch (e) {
    // Jaringan putus atau timeout — layak dicoba ulang.
    return { ok: false, respons: String(e), bisaDiulang: true };
  }
}
