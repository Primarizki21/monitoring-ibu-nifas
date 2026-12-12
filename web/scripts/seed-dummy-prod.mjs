// Seed 52 ibu dummy ke Supabase (produksi bila memakai .env.peserta-prod.local).
// Enkripsi NIK/WA/diagnosis, deadline SLA, dan penugasan bidan kelurahan dilakukan
// trigger database; insert lewat REST tidak membuat antrean WA apa pun.
//
// Dry-run (hanya baca master/akun, tidak mengubah apa pun):
//   node --env-file=.env.peserta-prod.local scripts/seed-dummy-prod.mjs
// Eksekusi production (hapus data ibu lama, lalu seed):
//   node --env-file=.env.peserta-prod.local scripts/seed-dummy-prod.mjs --jalan --hapus
// Uji lokal:
//   node --env-file=.env.local scripts/seed-dummy-prod.mjs --jalan --hapus --lokal
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";

const REF = "iczsoiqjzrlqlcjkyuku";
const BACKUP_DIR = "/home/primarizki/project/backup-prod-sebelum-dummy-2026-12-12T02-01-46-586Z";
const args = process.argv.slice(2);
const jalan = args.includes("--jalan");
const hapus = args.includes("--hapus");
const lokal = args.includes("--lokal");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const host = url ? new URL(url).hostname : "";
if (!lokal && !host.includes(REF)) throw new Error(`Abort: host bukan production (${host || "kosong"}) — pakai --env-file=.env.peserta-prod.local`);
if (lokal && !host.includes("127.0.0.1") && !host.includes("localhost")) throw new Error(`Abort: --lokal tetapi host bukan lokal (${host})`);
if (hapus && !lokal) {
  const manifest = JSON.parse(fs.readFileSync(`${BACKUP_DIR}/manifest.json`, "utf8"));
  if (!(manifest.tr_discharge > 0)) throw new Error(`Abort: backup di ${BACKUP_DIR} kosong`);
  console.log(`Backup terverifikasi: ${BACKUP_DIR} (${manifest.tr_discharge} discharge lama)`);
}

const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ambilSemua = async (tabel, kolom = "*") => {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(tabel).select(kolom).order("created_at").range(from, from + 999);
    if (error) throw new Error(`${tabel}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
};

const [puskesmas, kelurahan, rumahSakit, users] = await Promise.all([
  ambilSemua("m_puskesmas", "id,nama_puskesmas"),
  ambilSemua("m_kelurahan", "id,nama_kelurahan,puskesmas_id,aktif"),
  ambilSemua("m_rumah_sakit", "id,nama_rs"),
  ambilSemua("users", "id,email,role,is_active,puskesmas_id,rumah_sakit_id,kelurahan_id,created_at"),
]);
const puskByNama = new Map(puskesmas.map((p) => [p.nama_puskesmas, p]));
const superadmin = users.find((u) => u.role === "SUPERADMIN_DINKES" && u.is_active);
const penginputRs = (rsId) => users.find((u) => u.role === "BIDAN_RS" && u.rumah_sakit_id === rsId && u.is_active);
const penginputBikor = (puskId) => users.find((u) => u.role === "BIDAN_KOORDINATOR" && u.puskesmas_id === puskId && u.is_active);

const ANCHOR = [
  ["BK", 1, "Puskesmas Tembok Dukuh", "Tembok Dukuh"],
  ["BK", 2, "Puskesmas Pucang Sewu", "Pucang Sewu"],
  ["BK", 3, "Puskesmas Tambak Wedi", "Tambak Wedi"],
  ["BK", 4, "Puskesmas Sidotopo Wetan", "Sidotopo Wetan"],
  ["BK", 5, "Puskesmas Bulak Banteng", "Bulak Banteng"],
  ["BK", 6, "Puskesmas Gundih", "Gundih"],
  ["BK", 7, "Puskesmas Mulyorejo", "Mulyorejo"],
  ["BIKOR", 1, "Puskesmas Tambak Rejo", null],
  ["BIKOR", 2, "Puskesmas Dupak", null],
  ["BIKOR", 3, "Puskesmas Simolawang", null],
  ["BIKOR", 4, "Puskesmas Rangkah", null],
  ["BIKOR", 5, "Puskesmas Pacar Keling", null],
  ["BIKOR", 6, "Puskesmas Gading", null],
];
const NAMA = ["Ayu Lestari","Dewi Anggraini","Siti Rahmawati","Fitri Handayani","Nur Hidayati","Rina Marlina","Maya Putri","Sari Wulandari","Intan Permatasari","Ratna Sari","Wulan Dari","Mega Utami","Lia Amelia","Putri Ayu","Citra Dewi","Eka Fitriani","Ani Sulistiani","Budiarti Rahayu","Sri Wahyuni","Endang Lestari","Tutik Handayani","Yuni Astuti","Ani Maryati","Rini Supriyati","Tini Hartini","Sulastri","Watini","Jumirah","Suparmi","Lasmi","Rukmini","Aminah","Khadijah","Fatimah","Aisyah","Maryam","Zainab","Halimah","Sumarni","Darsini","Puji Lestari","Rudiarti","Nining Surani","Euis Komariah","Lasmini","Painem","Karsini","Suminem","Tukiyem","Jarini","Kusmini","Sartini"];
const OFFSET_HARI = [28,28,26,25,25,23,22,22,20,19,19,17,16,16,14,14,13,11,11,10,9,9,7,7,6,5,5,4,3,3,3,12,8,15,21,24,27,18,10,6,2,3,4,5,29,26];
const DIAGNOSIS_SEBELUM = ["Persalinan normal aterm, ibu dan bayi sehat","Pasca operasi caesar, kondisi umum baik","Persalinan normal dengan jahitan perineum","Persalinan normal aterm, anemia ringan teratasi"];
const DIAGNOSIS_PERAWATAN = ["Involusi uterus baik, lokhea normal, menyusui eksklusif","Luka operasi kering, nyeri terkontrol, ASI mulai lancar","Jahitan perineum baik, tidak ada tanda infeksi","Kadar HB membaik, nutrisi baik, laktasi berjalan"];
const REKOMENDASI = ["Perawatan payudara, mobilisasi bertahap, kontrol ulang sesuai jadwal","Perawatan luka operasi, hindari angkat berat, kontrol ulang sesuai jadwal","Jaga kebersihan perineum, senam nifas ringan, kontrol ulang sesuai jadwal","Tablet tambah darah, nutrisi seimbang, kontrol ulang sesuai jadwal"];
const CATATAN = ["Ibu sehat, menyusui lancar, tidak ada keluhan.","Luka baik, ibu dapat beraktivitas ringan di rumah.","Perawatan jahitan baik, ibu merasa nyaman.","Nafsu makan baik, ibu istirahat cukup."];
const JAM = 3600e3, HARI = 86400e3;

// Awal hari WIB sebagai instans UTC.
const awalHariWib = (ms) => {
  const p = new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }).split("-").map(Number);
  return Date.UTC(p[0], p[1] - 1, p[2]) - 7 * JAM;
};
const tanggalWib = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

const rsUrut = [...rumahSakit].sort((a, b) => a.nama_rs.localeCompare(b.nama_rs));
const rencana = [];
let npSeq = 0, pendSeq = 0;
for (const [jenis, grupKe, namaPusk, kelBk] of ANCHOR) {
  const pusk = puskByNama.get(namaPusk);
  if (!pusk) throw new Error(`Puskesmas '${namaPusk}' tidak ditemukan`);
  const kelAktif = kelurahan.filter((k) => k.puskesmas_id === pusk.id && k.aktif !== false)
    .sort((a, b) => a.nama_kelurahan.localeCompare(b.nama_kelurahan));
  for (let slot = 1; slot <= 4; slot++) {
    const idx = rencana.length + 1;
    const kategori = jenis === "BK"
      ? ["VISITED_ON_TIME", "VISITED_LATE", "NOT_VISITED", "PENDING"][slot - 1]
      : ["VISITED_ON_TIME", "VISITED_LATE", "NOT_VISITED", ["VISITED_ON_TIME", "VISITED_LATE", "NOT_VISITED"][(grupKe - 1) % 3]][slot - 1];
    if (kategori === "PENDING") pendSeq++; else npSeq++;

    const kel = jenis === "BK"
      ? kelAktif.find((k) => k.nama_kelurahan === kelBk)
      : kelAktif[(grupKe + slot) % kelAktif.length];
    if (!kel) throw new Error(`Kelurahan aktif untuk '${namaPusk}' tidak ditemukan`);
    const rs = rsUrut[(idx - 1) % rsUrut.length];
    const lantai = kategori === "VISITED_LATE" ? 4 : kategori === "VISITED_ON_TIME" ? 3 : 0;
    const hariLalu = Math.max(OFFSET_HARI[Math.min(45, npSeq) - 1], lantai);
    const sekarang = Date.now();
    const waktuKrs = kategori === "PENDING"
      ? sekarang - (3 + pendSeq * 4) * JAM
      : awalHariWib(sekarang) + (10 + (idx % 9)) * JAM - hariLalu * HARI;
    const waktuKunjungan = kategori === "VISITED_ON_TIME" ? waktuKrs + (16 + (idx % 18)) * JAM
      : kategori === "VISITED_LATE" ? waktuKrs + (50 + (idx % 20)) * JAM : null;
    const penginput = jenis === "BK" ? (penginputRs(rs.id) ?? superadmin) : (penginputBikor(pusk.id) ?? superadmin);
    if (!penginput) throw new Error(`Penginput tidak teratasi untuk ${namaPusk} idx ${idx}`);

    rencana.push({
      idx, kategori,
      nik: `3578${String(idx).padStart(12, "0")}`,
      nama_ibu: `${NAMA[idx - 1]} (Dummy)`,
      alamat_lengkap: `Jl. ${kel.nama_kelurahan} No. ${8 + idx} RT ${String((idx % 9) + 1).padStart(2, "0")}/RW ${String((idx % 5) + 1).padStart(2, "0")}, Kelurahan ${kel.nama_kelurahan}`,
      kelurahan_id: kel.id, puskesmas_id: pusk.id,
      no_whatsapp_ibu: `+62812${String(idx).padStart(8, "0")}`,
      diagnosis_sebelum_pulang: DIAGNOSIS_SEBELUM[idx % 4],
      diagnosis_perawatan: DIAGNOSIS_PERAWATAN[idx % 4],
      rekomendasi_perawatan_rumah: REKOMENDASI[idx % 4],
      jadwal_kunjungan_ulang: tanggalWib(waktuKrs + (idx % 3 === 0 ? 14 : 7) * HARI),
      faskes_kunjungan_ulang: idx % 4 === 0 ? "RS" : "PUSKESMAS",
      rs_asal_id: rs.id,
      rs_kunjungan_ulang_id: idx % 4 === 0 ? rs.id : null,
      puskesmas_asal_id: null,
      bidan_rs_id: penginput.id,
      waktu_krs: new Date(waktuKrs).toISOString(),
      status_kunjungan: kategori === "NOT_VISITED" ? "NOT_VISITED" : "PENDING",
      status_kesehatan: "SEHAT", is_emergency: false, is_readmission: false,
      _waktuKunjungan: waktuKunjungan ? new Date(waktuKunjungan).toISOString() : null,
      _suhu: Math.round((36.5 + (idx % 8) * 0.1) * 10) / 10,
      _catatan: CATATAN[idx % 4],
    });
  }
}
const hitungKategori = (rows) => rows.reduce((m, r) => ({ ...m, [r.kategori ?? r.status_kunjungan]: (m[r.kategori ?? r.status_kunjungan] ?? 0) + 1 }), {});
console.log(`Target: ${host}`);
console.log("Rencana:", JSON.stringify(hitungKategori(rencana)));
if (!jalan) { console.log("Dry-run selesai. Tambahkan --jalan (dan --hapus untuk menghapus data lama) untuk eksekusi."); process.exit(0); }

if (hapus) {
  for (const t of ["log_notifikasi_wa", "tr_discharge"]) {
    const { count } = await db.from(t).select("id", { count: "exact", head: true });
    const { error } = await db.from(t).delete().not("id", "is", null);
    if (error) throw new Error(`hapus ${t}: ${error.message}`);
    console.log(`Dihapus ${count} baris ${t}`);
  }
}

const payload = rencana.map(({ _waktuKunjungan, _suhu, _catatan, kategori, idx, ...row }) => row);
const { data: discharge, error: eD } = await db.from("tr_discharge").insert(payload)
  .select("id,nama_ibu,waktu_krs,status_kunjungan,status_kesehatan");
if (eD) throw new Error(`insert tr_discharge: ${eD.message}`);
const idByNama = new Map(discharge.map((d) => [d.nama_ibu, d.id]));

const laporan = rencana.filter((r) => r._waktuKunjungan).map((r) => ({
  discharge_id: idByNama.get(r.nama_ibu), bidan_pelaksana_id: null,
  waktu_kunjungan: r._waktuKunjungan, suhu_tubuh: r._suhu,
  perdarahan_abnormal: false, nyeri_perut_hebat: false, luka_berbau_infeksi: false, pusing_muntah_lemas: false,
  status_hasil: "BAIK", catatan_kebidanan: r._catatan, konfirmasi_jadwal_kontrol: r.jadwal_kunjungan_ulang,
}));
const { error: eL } = await db.from("tr_home_visit").insert(laporan);
if (eL) throw new Error(`insert tr_home_visit: ${eL.message}`);

// Verifikasi dari data ter-insert (status kunjungan akhir dari trigger laporan).
const { data: akhir } = await db.from("tr_discharge").select("status_kunjungan,status_kesehatan,is_emergency,rs_asal_id")
  .like("nama_ibu", "%(Dummy)%");
const ids = akhir && discharge.map((d) => d.id);
const jml = async (t) => (await db.from(t).select("id", { count: "exact", head: true }).in("discharge_id", ids)).count;
console.log("Hasil:", JSON.stringify(hitungKategori(akhir)));
console.log("Sehat:", akhir.filter((d) => d.status_kesehatan === "SEHAT").length,
  "| emergency:", akhir.filter((d) => d.is_emergency).length,
  "| RS terpakai:", new Set(akhir.map((d) => d.rs_asal_id)).size,
  "| laporan:", await jml("tr_home_visit"), "| alert:", await jml("tr_emergency_alert"), "| antrean WA:", await jml("log_notifikasi_wa"));
