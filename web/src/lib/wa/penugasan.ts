import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/server";
import { waAssign01 } from "./template";

type Db = ReturnType<typeof createAdminClient>;

export type DataAntreanPenugasan = {
  id: string;
  token_kunjungan: string;
  deadline_sla: string;
  puskesmas_id: string;
  bidan_kelurahan_id: string | null;
  rs_asal_id: string | null;
  puskesmas_asal_id: string | null;
  rs_kunjungan_ulang_id: string | null;
  nama_ibu: string;
  nik: string;
  alamat_lengkap: string;
  no_whatsapp_ibu: string;
  diagnosis_sebelum_pulang: string;
  diagnosis_perawatan: string;
  rekomendasi_perawatan_rumah: string;
  jadwal_kunjungan_ulang: string;
  faskes_kunjungan_ulang: string;
  nama_faskes_tujuan?: string;
};

// Antrekan WA-ASSIGN-01 ke Bidan Kelurahan, Kepala Puskesmas, dan Bidan Koordinator puskesmas terkait.
export async function antrekanPenugasan(db: Db, d: DataAntreanPenugasan) {
  const [{ data: puskesmas }, { data: rs }, { data: puskAsal }, { data: rsTujuan }, { data: bidan }, { data: kapus }, { data: bikor }] = await Promise.all([
    db.from("m_puskesmas").select("nama_puskesmas, no_telp_operasional").eq("id", d.puskesmas_id).single(),
    d.rs_asal_id
      ? db.from("m_rumah_sakit").select("nama_rs").eq("id", d.rs_asal_id).maybeSingle()
      : Promise.resolve({ data: null }),
    d.puskesmas_asal_id
      ? db.from("m_puskesmas").select("nama_puskesmas").eq("id", d.puskesmas_asal_id).maybeSingle()
      : Promise.resolve({ data: null }),
    d.rs_kunjungan_ulang_id
      ? db.from("m_rumah_sakit").select("nama_rs").eq("id", d.rs_kunjungan_ulang_id).maybeSingle()
      : Promise.resolve({ data: null }),
    d.bidan_kelurahan_id
      ? db
          .from("users")
          .select("nama_lengkap, no_whatsapp")
          .eq("id", d.bidan_kelurahan_id)
          .eq("is_active", true)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    db
      .from("users")
      .select("no_whatsapp")
      .eq("role", "KEPALA_PUSKESMAS")
      .eq("puskesmas_id", d.puskesmas_id)
      .eq("is_active", true),
    db
      .from("users")
      .select("no_whatsapp")
      .eq("role", "BIDAN_KOORDINATOR")
      .eq("puskesmas_id", d.puskesmas_id)
      .eq("is_active", true),
  ]);
  const namaFaskesAsal = rs?.nama_rs ?? puskAsal?.nama_puskesmas ?? "-";
  const faskesTujuan = d.nama_faskes_tujuan ?? (d.faskes_kunjungan_ulang === "RS" ? (rsTujuan?.nama_rs ?? rs?.nama_rs) : puskesmas?.nama_puskesmas);

  const pesanTugas = waAssign01({
    // Tanpa bidan, Kepala Puskesmas harus tahu tugas ini belum ada yang memegang. Keterangannya
    // menumpang parameter nama puskesmas agar template Meta yang sudah disetujui tidak berubah.
    nama_puskesmas: `${puskesmas?.nama_puskesmas ?? "-"}${bidan ? "" : " (BELUM ADA BIDAN KELURAHAN AKTIF, mohon tunjuk petugas kunjungan)"}`,
    nama_faskes_asal: namaFaskesAsal,
    nama_ibu: d.nama_ibu,
    nik: d.nik,
    alamat_lengkap: d.alamat_lengkap,
    no_whatsapp: d.no_whatsapp_ibu,
    diagnosis_sebelum_pulang: d.diagnosis_sebelum_pulang,
    diagnosis_perawatan: d.diagnosis_perawatan,
    rekomendasi_perawatan: d.rekomendasi_perawatan_rumah,
    deadline_sla: d.deadline_sla,
    jadwal_kunjungan_ulang: d.jadwal_kunjungan_ulang,
    faskes_tujuan: faskesTujuan ?? "-",
    url_kunjungan_token: `${env().NEXT_PUBLIC_APP_URL}/visit/${d.token_kunjungan}`,
  });

  const penerimaTugas = [
    ...(bidan ? [{ nomor: bidan.no_whatsapp, peran: "BIDAN_KELURAHAN" }] : []),
    ...(kapus ?? []).map((k) => ({ nomor: k.no_whatsapp, peran: "KEPALA_PUSKESMAS" })),
    ...(bikor ?? []).map((b) => ({ nomor: b.no_whatsapp, peran: "BIDAN_KOORDINATOR" })),
  ];

  if (penerimaTugas.length) {
    const sekarang = new Date().toISOString();
    const { error } = await db.from("log_notifikasi_wa").insert(
      penerimaTugas.map((p) => ({
        discharge_id: d.id,
        nomor_tujuan: p.nomor,
        peran_penerima: p.peran,
        template_id: "WA-ASSIGN-01",
        prioritas: "HIGH",
        pesan_terkirim: pesanTugas.teks,
        parameter_template: JSON.stringify(pesanTugas.parameter),
        next_retry_at: sekarang,
      })),
    );
    if (error) throw error;
  }

  return {
    nama_puskesmas: puskesmas?.nama_puskesmas ?? "-",
    nama_faskes_asal: namaFaskesAsal,
    no_telp_operasional: puskesmas?.no_telp_operasional ?? null,
    bidan,
  };
}
