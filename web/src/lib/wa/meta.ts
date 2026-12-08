// Klien WhatsApp Cloud API (Meta). Semua pesan keluar berupa template yang sudah disetujui.
import { env } from "@/lib/env";

export type HasilKirim =
  | { ok: true; wamid: string; respons: string }
  | { ok: false; respons: string; bisaDiulang: boolean; kode: string };

// Nama template di Meta hanya boleh huruf kecil, angka, dan garis bawah.
// Tambahkan entri di sini saat template baru disetujui.
const TEMPLATE: Record<string, { nama: string; bahasa: string }> = {
  "WA-ASSIGN-01": { nama: "simnifas_assign_01", bahasa: "id" },
  "WA-EDU-PASIEN": { nama: "simnifas_edu_pasien", bahasa: "id" },
  "WA-REMIND-24H": { nama: "simnifas_remind_24h", bahasa: "id" },
  "WA-ALERT-48H": { nama: "simnifas_alert_48h", bahasa: "id" },
  "WA-PASIEN-GAGAL": { nama: "simnifas_pasien_gagal", bahasa: "id" },
  "WA-EMERGENCY": { nama: "simnifas_emergency", bahasa: "id" },
};

export async function kirimWa(templateId: string, nomor: string, parameter: string[]): Promise<HasilKirim> {
  const e = env();
  if (!e.WA_ACCESS_TOKEN || !e.WA_PHONE_NUMBER_ID) {
    return { ok: false, respons: "WA_ACCESS_TOKEN / WA_PHONE_NUMBER_ID belum diisi", bisaDiulang: true, kode: "CONFIG" };
  }

  const template = TEMPLATE[templateId];
  if (!template) {
    return { ok: false, respons: `Template ${templateId} tidak dikenal`, bisaDiulang: false, kode: "TEMPLATE" };
  }

  const body = {
    messaging_product: "whatsapp",
    to: nomor.replace(/^\+/, ""),
    type: "template",
    template: {
      name: template.nama,
      language: { code: template.bahasa },
      components: parameter.length
        // Meta menolak baris baru/tab di nilai variabel; rapikan ke satu spasi.
        ? [{ type: "body", parameters: parameter.map((text) => ({ type: "text", text: text.replace(/\s+/g, " ").trim() || "-" })) }]
        : [],
    },
  };

  try {
    const res = await fetch(`https://graph.facebook.com/v23.0/${e.WA_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${e.WA_ACCESS_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const teks = await res.text();
    const json = JSON.parse(teks) as {
      messages?: { id?: string }[];
      error?: { code?: number; message?: string };
    };

    if (res.ok && json.messages?.[0]?.id) return { ok: true, wamid: json.messages[0].id, respons: teks };

    // 429 (rate limit) dan 5xx layak dicoba ulang; 4xx lain permanen.
    const bisaDiulang = res.status === 429 || res.status >= 500;
    return { ok: false, respons: teks, bisaDiulang, kode: String(json.error?.code ?? res.status) };
  } catch (e) {
    // Jaringan putus atau timeout — layak dicoba ulang.
    return { ok: false, respons: String(e), bisaDiulang: true, kode: "NETWORK" };
  }
}
