// Membuat akun peserta simulasi SI-NIFA dari JSON hasil ekstraksi rekap v2.
// Kredensial dibaca dari file env (default .env.peserta-prod.local di cwd),
// BUKAN dari .env.local yang menunjuk Supabase lokal. Guard menolak URL
// selain project production kecuali --local diberikan.
// Jalankan dari web/:
//   node scripts/buat-akun-peserta-simulasi.mjs --dry-run   (cetak rencana)
//   node scripts/buat-akun-peserta-simulasi.mjs             (buat akun)
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const arg = (nama) => process.argv.includes(nama);
const nilaiArg = (nama) => {
  const i = process.argv.indexOf(nama);
  return i >= 0 ? process.argv[i + 1] : null;
};
const dryRun = arg("--dry-run");
const lokal = arg("--local");
const envPath = nilaiArg("--env") || ".env.peserta-prod.local";
const jsonPath =
  nilaiArg("--json") ||
  new URL("../../Rekap_Akun_Peserta_Simulasi_SI-NIFA_v2.json", import.meta.url).pathname;

const akun = JSON.parse(readFileSync(jsonPath, "utf8"));

if (dryRun) {
  for (const a of akun)
    console.log(`${a.no}. ${a.nama_lengkap} <${a.email}> ${a.role} @ ${a.faskes}${a.kelurahan ? "/" + a.kelurahan : ""} WA ${a.no_whatsapp}`);
  console.log(`Total ${akun.length} akun (dry-run, tidak ada yang dibuat).`);
  process.exit(0);
}

if (!existsSync(envPath)) throw new Error(`File env tidak ditemukan: ${envPath}`);
const env = Object.fromEntries(
  readFileSync(envPath, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) throw new Error(`${envPath} wajib berisi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY`);
if (!lokal && !url.includes("iczsoiqjzrlqlcjkyuku.supabase.co"))
  throw new Error(`Guard: NEXT_PUBLIC_SUPABASE_URL bukan project production (${url}). Tambahkan --local bila memang lokal.`);

const db = createClient(url, serviceKey, { auth: { persistSession: false } });

const ambilId = async (tabel, kolom, nilai) => {
  const { data, error } = await db.from(tabel).select("id").eq(kolom, nilai).single();
  if (error) throw new Error(`${tabel} '${nilai}' tidak ditemukan`);
  return data.id;
};
const ambilIdKelurahan = async (namaKelurahan, namaPuskesmas) => {
  const { data, error } = await db
    .from("m_kelurahan")
    .select("id, m_puskesmas!inner(nama_puskesmas)")
    .eq("nama_kelurahan", namaKelurahan)
    .eq("m_puskesmas.nama_puskesmas", namaPuskesmas)
    .single();
  if (error) throw new Error(`m_kelurahan '${namaPuskesmas}/${namaKelurahan}' tidak ditemukan`);
  return data.id;
};

const { data: daftar, error: errDaftar } = await db.auth.admin.listUsers({ perPage: 1000 });
if (errDaftar) throw errDaftar;

let gagal = 0;
for (const a of akun) {
  const dasar = { nama_lengkap: a.nama_lengkap, email: a.email, no_whatsapp: a.no_whatsapp, role: a.role };
  if (a.role === "BIDAN_RS") dasar.rumah_sakit_id = await ambilId("m_rumah_sakit", "nama_rs", a.faskes);
  else if (a.role === "BIDAN_KOORDINATOR") dasar.puskesmas_id = await ambilId("m_puskesmas", "nama_puskesmas", a.faskes);
  else if (a.role === "BIDAN_KELURAHAN") dasar.kelurahan_id = await ambilIdKelurahan(a.kelurahan, a.faskes);

  const ada = daftar?.users.find((u) => u.email === a.email);
  let userId = ada?.id;
  if (!ada) {
    const { data, error } = await db.auth.admin.createUser({ email: a.email, password: a.password, email_confirm: true });
    if (error) {
      console.log(`- No.${a.no} ${a.email}: ${error.message}`);
      gagal++;
      continue;
    }
    userId = data.user.id;
  }
  const { error: e2 } = await db.from("users").upsert({ id: userId, ...dasar }, { onConflict: "id" });
  console.log(e2 ? `- No.${a.no} ${a.email}: ${e2.message}` : `+ No.${a.no} ${a.email} (${a.role})`);
  if (e2) gagal++;
}
console.log(`Selesai. Gagal: ${gagal}. Minta peserta mengganti kata sandi awal setelah simulasi.`);
process.exit(gagal ? 1 : 0);
