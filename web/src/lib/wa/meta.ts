// Klien WhatsApp Cloud API (Meta). Semua pesan keluar berupa template yang sudah disetujui.
import { env } from "@/lib/env";

export type HasilKirim =
  | { ok: true; wamid: string; respons: string }
  | { ok: false; respons: string; bisaDiulang: boolean; kode: string };

// Nama template di Meta hanya boleh huruf kecil, angka, dan garis bawah.
// Tambahkan entri di sini saat template baru disetujui.
// Cadangan sinifa_assign_02 / sinifa_remind_24h / sinifa_alert_48h diajukan
// 12 Des 2026 (PENDING); ganti nama di bawah hanya setelah APPROVED.
const TEMPLATE: Record<string, { nama: string; bahasa: string }> = {
  "WA-ASSIGN-01": { nama: "simnifas_assign_01", bahasa: "id" },
  "WA-EDU-PASIEN": { nama: "simnifas_edu_pasien", bahasa: "id" },
  "WA-REMIND-24H": { nama: "simnifas_remind_24h", bahasa: "id" },
  "WA-ALERT-48H": { nama: "simnifas_alert_48h", bahasa: "id" },
  "WA-PASIEN-GAGAL": { nama: "simnifas_pasien_gagal", bahasa: "id" },
  "WA-EMERGENCY": { nama: "simnifas_emergency", bahasa: "id" },
};

// Arti kode error Meta yang paling sering muncul, untuk ditampilkan ke petugas.
const ARTI_KODE: Record<string, string> = {
  "131030": "nomor pengirim masih nomor uji Meta; ganti WA_PHONE_NUMBER_ID ke nomor bisnis asli",
  "131026": "nomor penerima tidak memakai WhatsApp",
  "131047": "di luar jendela 24 jam; harus memakai template",
  "131056": "terlalu banyak pesan ke nomor yang sama",
  "132000": "jumlah parameter tidak cocok dengan template",
  "132001": "template tidak ada atau belum disetujui di akun WhatsApp ini",
  "132015": "template dinonaktifkan Meta",
  "190": "token akses kedaluwarsa atau tidak valid",
  "100": "parameter tidak valid (cek WA_PHONE_NUMBER_ID)",
  "10": "token tidak punya izin whatsapp_business_messaging",
  "368": "akun diblokir sementara oleh Meta",
  "CONFIG": "WA_ACCESS_TOKEN / WA_PHONE_NUMBER_ID belum diisi",
  "NETWORK": "gagal menghubungi server Meta",
};

export function artiKodeMeta(kode: string | null | undefined): string | null {
  return kode ? (ARTI_KODE[kode] ?? null) : null;
}

export type StatusNomorPengirim =
  | { status: "belum_diisi" }
  | { status: "error"; pesan: string }
  | { status: "uji"; nomor: string; nama: string; kualitas: string | null }
  | { status: "ok"; nomor: string; nama: string; kualitas: string | null };

// Nomor uji Meta selalu berawalan +1 555 dan hanya boleh mengirim ke 5 nomor terdaftar (error 131030).
export async function cekNomorPengirim(): Promise<StatusNomorPengirim> {
  const e = env();
  if (!e.WA_ACCESS_TOKEN || !e.WA_PHONE_NUMBER_ID) return { status: "belum_diisi" };
  try {
    const res = await fetch(
      `https://graph.facebook.com/v23.0/${e.WA_PHONE_NUMBER_ID}?fields=display_phone_number,verified_name,quality_rating`,
      { headers: { Authorization: `Bearer ${e.WA_ACCESS_TOKEN}` }, signal: AbortSignal.timeout(8_000), next: { revalidate: 600 } },
    );
    const json = (await res.json()) as {
      display_phone_number?: string;
      verified_name?: string;
      quality_rating?: string;
      error?: { code?: number; message?: string };
    };
    if (!res.ok || !json.display_phone_number) {
      const kode = String(json.error?.code ?? res.status);
      return { status: "error", pesan: artiKodeMeta(kode) ?? json.error?.message ?? `HTTP ${res.status}` };
    }
    const info = { nomor: json.display_phone_number, nama: json.verified_name ?? "-", kualitas: json.quality_rating ?? null };
    const nomorUji = json.display_phone_number.replace(/\D/g, "").startsWith("1555");
    return nomorUji ? { status: "uji", ...info } : { status: "ok", ...info };
  } catch (err) {
    return { status: "error", pesan: `gagal menghubungi Meta: ${String(err)}` };
  }
}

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
