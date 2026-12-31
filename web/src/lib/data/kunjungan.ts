import type { Profil } from "@/lib/auth";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { dekripsi, dekripsiBanyak } from "@/lib/kripto";
import { ambilRiwayatJadwal, pilihJadwalAktif } from "@/lib/data/jadwal-kontrol";

// Data ringkas pasien untuk form kunjungan bertoken (PRD 9.2). Dibaca dengan service role
// karena bidan membuka tautan tanpa login; token 64 hex menjadi kuncinya.

export type LaporanKunjungan = {
  waktu_kunjungan: string;
  durasi_jam_sejak_krs: number;
  suhu_tubuh: number;
  perdarahan_abnormal: boolean;
  nyeri_perut_hebat: boolean;
  luka_berbau_infeksi: boolean;
  pusing_muntah_lemas: boolean;
  status_hasil: "BAIK" | "ADA_MASALAH";
  hasil_anamnesis: string | null;
  hasil_pemeriksaan: string | null;
  tata_laksana: string | null;
  catatan_kebidanan: string | null;
  konfirmasi_jadwal_kontrol: string;
};

export type DataKunjungan = {
  discharge_id: string;
  nama_ibu: string;
  alamat: string;
  no_whatsapp_ibu: string;
  nama_faskes_asal: string;
  diagnosis_rs: string;
  diagnosis_perawatan: string;
  rekomendasi_rs: string;
  waktu_krs: string;
  deadline_sla: string;
  jadwal_kunjungan_ulang: string;
  status_kunjungan: string;
  status_kesehatan: string;
  is_expired: boolean;
  laporan: LaporanKunjungan | null;
};

const TOKEN_VALID = /^[0-9a-f]{64}$/;

// Batas 7 hari hanya untuk tautan WA tanpa login. Bidan Kelurahan yang login tetap boleh melapor;
// RLS hanya mengembalikan pasien di kelurahannya, jadi baris ditemukan = pasien binaannya.
export async function bidanBerwenang(token: string) {
  return (await peranBerakses(token)) === "BIDAN_KELURAHAN";
}

// Peran pengguna login yang menurut RLS boleh melihat pasien bertoken ini; null bila tamu/bukan wilayahnya.
export async function peranBerakses(token: string): Promise<Profil["role"] | null> {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return null;
  const [{ data: profil }, { data: pasien }] = await Promise.all([
    db.rpc("profil_saya").maybeSingle<Profil>(),
    db.from("tr_discharge").select("id").eq("token_kunjungan", token).is("dihapus_pada", null).maybeSingle(),
  ]);
  return profil?.id && pasien ? profil.role : null;
}

export async function ambilKunjungan(token: string): Promise<DataKunjungan | null> {
  if (!TOKEN_VALID.test(token)) return null;

  const db = createAdminClient();
  const { data: d } = await db
    .from("tr_discharge")
    .select(
      `id, nama_ibu, alamat_lengkap, no_whatsapp_ibu, diagnosis_sebelum_pulang, diagnosis_perawatan,
       rekomendasi_perawatan_rumah, waktu_krs, deadline_sla, token_expires_at, jadwal_kunjungan_ulang,
       faskes_kunjungan_ulang, rs_kunjungan_ulang_id, rs_asal_id, puskesmas_id,
       status_kunjungan, status_kesehatan,
       kelurahan:m_kelurahan(nama_kelurahan), rs:m_rumah_sakit!tr_discharge_rs_asal_id_fkey(nama_rs), pusk_asal:m_puskesmas!tr_discharge_puskesmas_asal_id_fkey(nama_puskesmas),
       laporan:tr_home_visit(waktu_kunjungan, durasi_jam_sejak_krs, suhu_tubuh, perdarahan_abnormal,
         nyeri_perut_hebat, luka_berbau_infeksi, pusing_muntah_lemas, status_hasil, catatan_kebidanan,
         hasil_anamnesis, hasil_pemeriksaan, tata_laksana, konfirmasi_jadwal_kontrol)`,
    )
    .eq("token_kunjungan", token)
    .is("dihapus_pada", null)
    .maybeSingle();
  if (!d) return null;

  const riwayatJadwal = await ambilRiwayatJadwal(db, d.id);
  const jadwalAktif = pilihJadwalAktif(riwayatJadwal, {
    jadwal_kunjungan_ulang: d.jadwal_kunjungan_ulang ?? null,
    faskes_kunjungan_ulang: d.faskes_kunjungan_ulang ?? null,
    rs_kunjungan_ulang_id: d.rs_kunjungan_ulang_id ?? null,
    rs_asal_id: d.rs_asal_id ?? null,
    puskesmas_id: d.puskesmas_id ?? null,
  });
  const [noWhatsapp, diagnosisRs, diagnosisPerawatan, rekomendasiRs] = await dekripsiBanyak(db, [
    d.no_whatsapp_ibu,
    d.diagnosis_sebelum_pulang,
    d.diagnosis_perawatan,
    d.rekomendasi_perawatan_rumah,
  ]);
  const kelurahan = d.kelurahan as unknown as { nama_kelurahan: string } | null;
  const rs = d.rs as unknown as { nama_rs: string } | null;
  const puskAsal = d.pusk_asal as unknown as { nama_puskesmas: string } | null;
  // Relasi 1-1 (discharge_id unik) dikembalikan sebagai objek, bukan array.
  const laporan = d.laporan as unknown as LaporanKunjungan | null;
  if (laporan?.catatan_kebidanan) {
    laporan.catatan_kebidanan = await dekripsi(db, laporan.catatan_kebidanan);
  }
  if (laporan) {
    const [anamnesis, pemeriksaan, tatalaksana] = await dekripsiBanyak(db, [
      laporan.hasil_anamnesis,
      laporan.hasil_pemeriksaan,
      laporan.tata_laksana,
    ]);
    laporan.hasil_anamnesis = anamnesis;
    laporan.hasil_pemeriksaan = pemeriksaan;
    laporan.tata_laksana = tatalaksana;
  }

  return {
    discharge_id: d.id,
    nama_ibu: d.nama_ibu,
    alamat: kelurahan ? `${d.alamat_lengkap}, Kel. ${kelurahan.nama_kelurahan}` : d.alamat_lengkap,
    no_whatsapp_ibu: noWhatsapp,
    nama_faskes_asal: rs?.nama_rs ?? puskAsal?.nama_puskesmas ?? "-",
    diagnosis_rs: diagnosisRs,
    diagnosis_perawatan: diagnosisPerawatan,
    rekomendasi_rs: rekomendasiRs,
    waktu_krs: d.waktu_krs,
    deadline_sla: d.deadline_sla,
    jadwal_kunjungan_ulang: jadwalAktif?.tanggal_kontrol ?? "",
    status_kunjungan: d.status_kunjungan,
    status_kesehatan: d.status_kesehatan,
    is_expired: !laporan && new Date(d.token_expires_at) < new Date(),
    laporan,
  };
}
