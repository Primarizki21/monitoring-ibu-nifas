// Seeder data ibu dummy khusus development lokal (bukan production).
// Guard: menolak jalan bila URL bukan loopback, supaya tidak pernah menyentuh hosted.
// Jalankan: node --env-file=.env.local scripts/seed-ibu-uji.mjs
// Aman dijalankan ulang: baris bermarker "(UJI SEED)" dibersihkan dulu.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url)) {
  throw new Error(`STOP: NEXT_PUBLIC_SUPABASE_URL bukan lokal (${url || "kosong"}) — skrip ini hanya untuk development lokal.`);
}
if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Isi SUPABASE_SERVICE_ROLE_KEY di .env.local");

const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const MARKER = "(UJI SEED)";
const jam = (n) => new Date(Date.now() + n * 3_600_000).toISOString();
const tanggalPlus = (hari) => new Date(Date.now() + hari * 86_400_000).toISOString().slice(0, 10);

const ambilId = async (tabel, kolom, nilai) => {
  const { data, error } = await db.from(tabel).select("id").eq(kolom, nilai).single();
  if (error) throw new Error(`${tabel} '${nilai}' tidak ditemukan — sudah db reset + seed master?`);
  return data.id;
};

const [kelGundih, kelContong, rsSoetomo, bidanRs, bikor, bidkel, dinkes] = await Promise.all([
  ambilId("m_kelurahan", "nama_kelurahan", "Gundih"),
  ambilId("m_kelurahan", "nama_kelurahan", "Alun-Alun Contong"),
  ambilId("m_rumah_sakit", "nama_rs", "RSUD Dr. Soetomo"),
  ambilId("users", "email", "bidan.rs@uji.test"),
  ambilId("users", "email", "bikor.gundih@uji.test"),
  ambilId("users", "email", "bidan.gundih@uji.test"),
  ambilId("users", "email", "dinkes@uji.test"),
]);

// Bersihkan sisa seed lama (kunjungan & alert ikut cascade).
await db.from("tr_discharge").delete().like("nama_ibu", `%${MARKER}%`);

const dasar = {
  diagnosis_sebelum_pulang: "Post partum spontan",
  diagnosis_perawatan: "Observasi nifas dan menyusui",
  rekomendasi_perawatan_rumah: "Istirahat, nutrisi cukup, kontrol ulang sesuai jadwal",
  jadwal_kunjungan_ulang: tanggalPlus(7),
  faskes_kunjungan_ulang: "PUSKESMAS",
  alamat_lengkap: "Jl._dummy Seed No. 1, RT 01/RW 01",
};

const kasus = [
  { nama: "Siti Seed", kel: kelGundih, penginput: bikor, krsJam: 0 },
  { nama: "Dewi Seed", kel: kelContong, penginput: bidanRs, krsJam: 0 },
  { nama: "Rina Seed", kel: kelGundih, penginput: bidanRs, krsJam: -26,
    kunjungan: { jam: -2, suhu: 36.5, hasil: "BAIK" } },
  { nama: "Maya Seed", kel: kelGundih, penginput: bikor, krsJam: -30,
    kunjungan: { jam: -3, suhu: 38.5, hasil: "ADA_MASALAH", perdarahan: true } },
  { nama: "Lestari Seed", kel: kelContong, penginput: bidanRs, krsJam: -72,
    kunjungan: { jam: -20, suhu: 37.2, hasil: "ADA_MASALAH" } },
  { nama: "Wulan Seed", kel: kelGundih, penginput: bidanRs, krsJam: -96 },
  { nama: "Ayu Seed", kel: kelGundih, penginput: bikor, krsJam: -10, terhapus: true },
];

for (const [i, k] of kasus.entries()) {
  const { data: row, error } = await db.from("tr_discharge").insert({
    ...dasar,
    nik: `350101010110000${i + 1}`,
    nama_ibu: `${k.nama} ${MARKER}`,
    no_whatsapp_ibu: `+628110000090${i + 1}`,
    kelurahan_id: k.kel,
    rs_asal_id: rsSoetomo,
    bidan_rs_id: k.penginput,
    waktu_krs: jam(k.krsJam),
  }).select("id, status_kunjungan, status_kesehatan, token_kunjungan").single();
  if (error) throw new Error(`${k.nama} ${MARKER}: ${error.message}`);

  if (k.kunjungan) {
    const { error: errVisit } = await db.from("tr_home_visit").insert({
      discharge_id: row.id,
      bidan_pelaksana_id: bidkel,
      waktu_kunjungan: jam(k.kunjungan.jam),
      suhu_tubuh: k.kunjungan.suhu,
      perdarahan_abnormal: k.kunjungan.perdarahan ?? false,
      nyeri_perut_hebat: false,
      luka_berbau_infeksi: false,
      pusing_muntah_lemas: false,
      status_hasil: k.kunjungan.hasil,
      catatan_kebidanan: "Kunjungan dummy seed lokal",
      konfirmasi_jadwal_kontrol: tanggalPlus(7),
    });
    if (errVisit) throw new Error(`kunjungan ${k.nama}: ${errVisit.message}`);
  }

  if (k.terhapus) {
    const { error: errHapus } = await db.from("tr_discharge").update({
      dihapus_pada: jam(0), dihapus_oleh: dinkes, alasan_dihapus: "Contoh data seed terhapus untuk uji UI",
    }).eq("id", row.id);
    if (errHapus) throw new Error(`hapus ${k.nama}: ${errHapus.message}`);
  }

  console.log(`${k.nama} ${MARKER}: status=${row.status_kunjungan}/${row.status_kesehatan} token=${row.token_kunjungan?.length} hex`);
}
console.log(`TEST DONE — ${kasus.length} pasien dummy lokal ter-seed (target: ${url}).`);
