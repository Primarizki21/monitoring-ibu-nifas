import type { SupabaseClient } from "@supabase/supabase-js";
import type { JenisFaskes } from "@/lib/data/jadwal-kontrol";
import { waEduPasien } from "./template";

// Antrekan WA-EDU-PASIEN untuk jadwal kontrol. Template yang sudah disetujui dipakai ulang;
// parameter faskes/tanggal mengikuti jadwal terbaru.
export async function antrekanWaJadwalKontrol(
  db: SupabaseClient,
  d: {
    discharge_id: string;
    nama_ibu: string;
    no_whatsapp_ibu: string;
    puskesmas_id: string | null;
    bidan_kelurahan_id: string | null;
    tanggal: string;
    faskes_jenis: JenisFaskes;
    faskes_id: string;
  },
) {
  const [pusk, faskes, bidan] = await Promise.all([
    d.puskesmas_id
      ? db.from("m_puskesmas").select("nama_puskesmas, no_telp_operasional").eq("id", d.puskesmas_id).maybeSingle()
      : Promise.resolve({ data: null }),
    d.faskes_jenis === "RS"
      ? db.from("m_rumah_sakit").select("nama_rs").eq("id", d.faskes_id).maybeSingle()
      : db.from("m_puskesmas").select("nama_puskesmas").eq("id", d.faskes_id).maybeSingle(),
    d.bidan_kelurahan_id
      ? db
          .from("users")
          .select("nama_lengkap, no_whatsapp")
          .eq("id", d.bidan_kelurahan_id)
          .eq("is_active", true)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const faskesTujuan =
    d.faskes_jenis === "RS"
      ? (faskes.data as { nama_rs?: string } | null)?.nama_rs
      : (faskes.data as { nama_puskesmas?: string } | null)?.nama_puskesmas;
  const puskData = pusk.data as { nama_puskesmas?: string; no_telp_operasional?: string | null } | null;
  const bidanData = bidan.data as { nama_lengkap?: string; no_whatsapp?: string } | null;

  const pesan = waEduPasien({
    nama_ibu: d.nama_ibu,
    faskes_tujuan: faskesTujuan ?? "-",
    jadwal_kunjungan_ulang: d.tanggal,
    nama_bidan: bidanData?.nama_lengkap ?? `di ${puskData?.nama_puskesmas ?? "Puskesmas"}`,
    no_whatsapp_bidan: bidanData?.no_whatsapp ?? puskData?.no_telp_operasional ?? "-",
  });

  const { error } = await db.from("log_notifikasi_wa").insert({
    discharge_id: d.discharge_id,
    nomor_tujuan: d.no_whatsapp_ibu,
    peran_penerima: "IBU_NIFAS",
    template_id: "WA-EDU-PASIEN",
    prioritas: "NORMAL",
    pesan_terkirim: pesan.teks,
    parameter_template: JSON.stringify(pesan.parameter),
    next_retry_at: new Date().toISOString(),
  });
  if (error) throw error;
  return pesan;
}
