// Tambah 4 ibu dummy untuk Puskesmas Mojo (Bidan Kelurahan aktifnya: haqy).
// Penugasan bidan_kelurahan_id dilakukan trigger giliran per puskesmas, jadi
// baris ini otomatis masuk ke akun BK Mojo yang aktif di production.
// Dry-run:  node --env-file=.env.peserta-prod.local scripts/tambah-dummy-mojo.mjs
// Eksekusi: node --env-file=.env.peserta-prod.local scripts/tambah-dummy-mojo.mjs --jalan
import { createClient } from "@supabase/supabase-js";

const REF = "iczsoiqjzrlqlcjkyuku";
const jalan = process.argv.includes("--jalan");
const lokal = process.argv.includes("--lokal");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const host = url ? new URL(url).hostname : "";
if (!lokal && !host.includes(REF)) throw new Error(`Abort: host bukan production (${host || "kosong"})`);
if (lokal && !host.includes("127.0.0.1") && !host.includes("localhost")) throw new Error(`Abort: --lokal tetapi host bukan lokal (${host})`);

const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data: pusk } = await db.from("m_puskesmas").select("id,nama_puskesmas").eq("nama_puskesmas", "Puskesmas Mojo").single();
const { data: kelAll } = await db.from("m_kelurahan").select("id,nama_kelurahan,aktif").eq("puskesmas_id", pusk.id);
const kelAktif = kelAll.filter((k) => k.aktif !== false).sort((a, b) => a.nama_kelurahan.localeCompare(b.nama_kelurahan));
const { data: semuaRs } = await db.from("m_rumah_sakit").select("id,nama_rs").order("nama_rs");
const { data: users } = await db.from("users").select("id,role,is_active,puskesmas_id,rumah_sakit_id,kelurahan_id");
const { data: bkMojo } = await db.from("users").select("nama_lengkap").eq("role", "BIDAN_KELURAHAN").eq("is_active", true)
  .in("kelurahan_id", kelAktif.map((k) => k.id));
const superadmin = users.find((u) => u.role === "SUPERADMIN_DINKES" && u.is_active);
const { count: jmlDummy } = await db.from("tr_discharge").select("id", { count: "exact", head: true }).like("nama_ibu", "%(Dummy)%");

const JAM = 3600e3, HARI = 86400e3;
const awalHariWib = (ms) => {
  const p = new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }).split("-").map(Number);
  return Date.UTC(p[0], p[1] - 1, p[2]) - 7 * JAM;
};
const tanggalWib = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

const NAMA = ["Fitri Rahmawati", "Nur Aisyah", "Siti Marwa", "Retno Palupi"];
const KATEGORI = ["VISITED_ON_TIME", "VISITED_LATE", "NOT_VISITED", "PENDING"];
const HARI_LALU = [26, 17, 9, 0];
const rencana = NAMA.map((nama, i) => {
  const seq = (jmlDummy ?? 0) + i + 1;
  const sekarang = Date.now();
  const waktuKrs = KATEGORI[i] === "PENDING" ? sekarang - 10 * JAM
    : awalHariWib(sekarang) + (9 + i * 2) * JAM - HARI_LALU[i] * HARI;
  const rs = semuaRs[(seq - 1) % semuaRs.length];
  const kel = kelAktif[i % kelAktif.length];
  return {
    nik: `3578${String(seq).padStart(12, "0")}`,
    nama_ibu: `${nama} (Dummy)`,
    alamat_lengkap: `Jl. ${kel.nama_kelurahan} No. ${20 + i} RT 0${i + 2}/RW 0${i + 3}, Kelurahan ${kel.nama_kelurahan}`,
    kelurahan_id: kel.id, puskesmas_id: pusk.id,
    no_whatsapp_ibu: `+62812${String(seq).padStart(8, "0")}`,
    diagnosis_sebelum_pulang: "Persalinan normal aterm, ibu dan bayi sehat",
    diagnosis_perawatan: "Involusi uterus baik, lokhea normal, menyusui eksklusif",
    rekomendasi_perawatan_rumah: "Perawatan payudara, mobilisasi bertahap, kontrol ulang sesuai jadwal",
    jadwal_kunjungan_ulang: tanggalWib(waktuKrs + 7 * HARI),
    faskes_kunjungan_ulang: "PUSKESMAS",
    rs_asal_id: rs.id, rs_kunjungan_ulang_id: null, puskesmas_asal_id: null,
    bidan_rs_id: (users.find((u) => u.role === "BIDAN_RS" && u.rumah_sakit_id === rs.id && u.is_active) ?? superadmin).id,
    waktu_krs: new Date(waktuKrs).toISOString(),
    status_kunjungan: KATEGORI[i] === "NOT_VISITED" ? "NOT_VISITED" : "PENDING",
    status_kesehatan: "SEHAT", is_emergency: false, is_readmission: false,
    _kategori: KATEGORI[i],
    _waktuKunjungan: KATEGORI[i] === "VISITED_ON_TIME" ? new Date(waktuKrs + 30 * JAM).toISOString()
      : KATEGORI[i] === "VISITED_LATE" ? new Date(waktuKrs + 58 * JAM).toISOString() : null,
  };
});

console.log(`Target: ${host} | BK aktif Mojo: ${bkMojo.map((b) => b.nama_lengkap).join(", ") || "(tidak ada)"}`);
console.log("Rencana:", rencana.map((r) => `${r.nama_ibu}:${r._kategori}`).join(" | "));
if (!jalan) { console.log("Dry-run selesai. Tambahkan --jalan untuk eksekusi."); process.exit(0); }

const { data: ada } = await db.from("tr_discharge").select("nama_ibu").in("nama_ibu", rencana.map((r) => r.nama_ibu));
if (ada.length) throw new Error(`Abort: sudah ada ${ada.map((a) => a.nama_ibu).join(", ")} — jangan dijalankan dua kali`);
const payload = rencana.map(({ _kategori, _waktuKunjungan, ...row }) => row);
const { data: discharge, error: eD } = await db.from("tr_discharge").insert(payload).select("id,nama_ibu,bidan_kelurahan_id");
if (eD) throw new Error(eD.message);
const laporan = rencana.filter((r) => r._waktuKunjungan).map((r, i) => ({
  discharge_id: discharge.find((d) => d.nama_ibu === r.nama_ibu).id, bidan_pelaksana_id: null,
  waktu_kunjungan: r._waktuKunjungan, suhu_tubuh: 36.8,
  perdarahan_abnormal: false, nyeri_perut_hebat: false, luka_berbau_infeksi: false, pusing_muntah_lemas: false,
  status_hasil: "BAIK", catatan_kebidanan: "Ibu sehat, menyusui lancar, tidak ada keluhan.",
  konfirmasi_jadwal_kontrol: r.jadwal_kunjungan_ulang,
}));
const { error: eL } = await db.from("tr_home_visit").insert(laporan);
if (eL) throw new Error(eL.message);
console.log(`Selesai: ${discharge.length} ibu Mojo ditambahkan, bidan_kelurahan_id terisi pada ${discharge.filter((d) => d.bidan_kelurahan_id).length} baris.`);
