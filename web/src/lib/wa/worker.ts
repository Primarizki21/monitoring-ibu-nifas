import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { kirimWa } from "./meta";
import { waNomorPasienGagal } from "./template";
import { dekripsiBanyak } from "@/lib/kripto";

// 1 kiriman awal + 3 percobaan ulang (PRD 10).
const MAKS_PERCOBAAN = 4;
const BACKOFF_DASAR_DETIK = 30; // 30 dtk, 1 mnt, 2 mnt

// Hanya kode Meta yang berarti nomor penerima tidak bisa menerima WhatsApp (131026: Message Undeliverable).
// Kegagalan lain (konfigurasi, template, token, nomor uji 131030) bukan kesalahan nomor ibu.
export const KODE_NOMOR_TIDAK_VALID = new Set(["131026"]);

type Db = SupabaseClient;

type BarisAntrean = {
  id: string;
  discharge_id: string | null;
  nomor_tujuan: string;
  peran_penerima: string;
  template_id: string;
  pesan_terkirim: string;
  parameter_template: string | null;
  jumlah_percobaan: number;
};

export type RingkasanWorker = { diproses: number; terkirim: number; diulang: number; gagal: number };

// Kirim pesan yang sudah jatuh tempo di log_notifikasi_wa.
export async function prosesAntreanWa(batas = 20, db: Db = createAdminClient()): Promise<RingkasanWorker> {
  const ringkasan: RingkasanWorker = { diproses: 0, terkirim: 0, diulang: 0, gagal: 0 };
  // Gateway belum dikonfigurasi: biarkan pesan tetap QUEUED agar tidak habis jatah retry-nya.
  if (!env().WA_ACCESS_TOKEN || !env().WA_PHONE_NUMBER_ID) return ringkasan;

  const { data, error } = await db.rpc("ambil_antrean_wa", { p_batas: batas });
  if (error) throw error;

  // Berurutan, bukan paralel: kiriman beruntun dari satu nomor rawan diblokir WhatsApp.
  const antrean = (data ?? []) as BarisAntrean[];
  const parameter = await dekripsiBanyak(db, antrean.map((b) => b.parameter_template));
  for (const [i, baris] of antrean.entries()) {
    ringkasan.diproses++;
    if (parameter[i] === null) {
      // Baris lama tanpa parameter template tidak bisa dikirim sebagai template Meta.
      ringkasan.gagal++;
      await gagal(db, baris.id, "parameter_template kosong");
      continue;
    }
    const hasil = await kirimWa(baris.template_id, baris.nomor_tujuan, JSON.parse(parameter[i]) as string[]);

    if (hasil.ok) {
      ringkasan.terkirim++;
      await db
        .from("log_notifikasi_wa")
        .update({
          status_pengiriman: "SENT",
          wamid: hasil.wamid,
          dikirim_at: new Date().toISOString(),
          next_retry_at: null,
          response_gateway: hasil.respons,
        })
        .eq("id", baris.id);
      continue;
    }

    if (hasil.bisaDiulang && baris.jumlah_percobaan < MAKS_PERCOBAAN) {
      ringkasan.diulang++;
      const jeda = BACKOFF_DASAR_DETIK * 2 ** (baris.jumlah_percobaan - 1);
      await db
        .from("log_notifikasi_wa")
        .update({ next_retry_at: new Date(Date.now() + jeda * 1000).toISOString(), response_gateway: hasil.respons })
        .eq("id", baris.id);
      continue;
    }

    ringkasan.gagal++;
    await gagal(db, baris.id, hasil.kode);
    if (baris.peran_penerima === "IBU_NIFAS" && baris.discharge_id && KODE_NOMOR_TIDAK_VALID.has(hasil.kode)) {
      await kabariBidanNomorGagal(db, baris.discharge_id);
    }
  }

  return ringkasan;
}

async function gagal(db: Db, id: string, kode: string) {
  await db
    .from("log_notifikasi_wa")
    .update({ status_pengiriman: "FAILED", next_retry_at: null, kode_error: kode })
    .eq("id", id);
}

// PRD 7.3: WA ke pasien gagal -> beri tahu Bidan Kelurahan (atau Kepala Puskesmas/Bidan Koordinator bila belum ada bidan).
export async function kabariBidanNomorGagal(db: Db, dischargeId: string) {
  const { data: d } = await db
    .from("tr_discharge")
    .select("nama_ibu, puskesmas_id, bidan:users!tr_discharge_bidan_kelurahan_id_fkey(no_whatsapp)")
    .eq("id", dischargeId)
    .single<{ nama_ibu: string; puskesmas_id: string; bidan: { no_whatsapp: string } | null }>();
  if (!d) return;

  let penerima = d.bidan ? [{ nomor: d.bidan.no_whatsapp, peran: "BIDAN_KELURAHAN" }] : [];
  if (!penerima.length) {
    const { data: penerimaPuskesmas } = await db
      .from("users")
      .select("no_whatsapp, role")
      .in("role", ["KEPALA_PUSKESMAS", "BIDAN_KOORDINATOR"])
      .eq("puskesmas_id", d.puskesmas_id)
      .eq("is_active", true);
    penerima = (penerimaPuskesmas ?? []).map((k) => ({ nomor: k.no_whatsapp, peran: k.role }));
  }

  const pesan = waNomorPasienGagal(d.nama_ibu);
  await db.from("log_notifikasi_wa").insert(
    penerima.map((p) => ({
      discharge_id: dischargeId,
      nomor_tujuan: p.nomor,
      peran_penerima: p.peran,
      template_id: "WA-PASIEN-GAGAL",
      prioritas: "HIGH",
      pesan_terkirim: pesan.teks,
      parameter_template: JSON.stringify(pesan.parameter),
      next_retry_at: new Date().toISOString(),
    })),
  );
}
