// Perbaikan data akun petugas di production dari JSON hasil ekstraksi
// Formulir Akun Petugas SI-NIFA.xlsx. JSON berisi data pribadi; simpan di luar repo.
// Default dry-run. Jalankan dari web/:
//   node scripts/impor-akun-petugas.mjs
//   node scripts/impor-akun-petugas.mjs --jalan
// Opsi: --json <path> (default ../../../akun-petugas.json), --env <path>
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const arg = (nama) => process.argv.includes(nama);
const nilaiArg = (nama) => {
  const i = process.argv.indexOf(nama);
  return i >= 0 ? process.argv[i + 1] : null;
};

const jalan = arg("--jalan");
const envPath = nilaiArg("--env") || ".env.peserta-prod.local";
const jsonPath =
  nilaiArg("--json") || fileURLToPath(new URL("../../../akun-petugas.json", import.meta.url));

if (!existsSync(envPath)) throw new Error(`File env tidak ditemukan: ${envPath}`);
if (!existsSync(jsonPath)) throw new Error(`File JSON tidak ditemukan: ${jsonPath}`);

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
if (!url.includes("iczsoiqjzrlqlcjkyuku.supabase.co")) {
  throw new Error(`Guard: NEXT_PUBLIC_SUPABASE_URL bukan project production (${url})`);
}

const data = JSON.parse(readFileSync(jsonPath, "utf8"));
if (!Array.isArray(data.akun)) throw new Error("Format JSON tidak dikenal: root.akun harus array");

const db = createClient(url, serviceKey, { auth: { persistSession: false } });

const ambilSemua = async (tabel, kolom, urut = "id") => {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data: batch, error } = await db
      .from(tabel)
      .select(kolom)
      .order(urut)
      .range(from, from + 999);
    if (error) throw new Error(`${tabel}: ${error.message}`);
    rows.push(...batch);
    if (batch.length < 1000) return rows;
  }
};

const [profiles, kelurahan, puskesmas] = await Promise.all([
  ambilSemua(
    "users",
    "id,email,nama_lengkap,nip,role,kelurahan_id,is_active",
    "created_at",
  ),
  ambilSemua("m_kelurahan", "id,nama_kelurahan,puskesmas_id,aktif"),
  ambilSemua("m_puskesmas", "id,nama_puskesmas"),
]);

const profilByEmail = new Map(profiles.map((p) => [(p.email ?? "").toLowerCase(), p]));
const kelById = new Map(kelurahan.map((k) => [k.id, k]));
const puskById = new Map(puskesmas.map((p) => [p.id, p]));
const normId = (s) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const kelTarget = (nama) => {
  const key = normId(nama) === "kalikedinding" ? "tanahkalikedinding" : normId(nama);
  return kelurahan.find((k) => normId(k.nama_kelurahan) === key && k.aktif) ?? null;
};

let diubah = 0;
let rencana = 0;
let dilewati = 0;
let gagal = 0;

for (const akun of data.akun) {
  const email = (akun.email ?? "").toLowerCase();
  const profil = profilByEmail.get(email);
  if (!profil) {
    console.error(`- ${akun.refs ?? "-"}: email tidak ditemukan di production (${email})`);
    gagal++;
    continue;
  }

  const patch = {};
  const beda = [];
  let drift = null;

  for (const [field, v] of Object.entries(akun.ubah ?? {})) {
    if (field === "kelurahan") {
      if (profil.role !== "BIDAN_KELURAHAN") {
        drift = "akun bukan BIDAN_KELURAHAN";
        break;
      }
      const current = kelById.get(profil.kelurahan_id)?.nama_kelurahan ?? null;
      const target = kelTarget(v.ke);
      if (!target) {
        drift = `kelurahan target '${v.ke}' tidak ditemukan/nonaktif`;
        break;
      }
      if (current === target.nama_kelurahan) continue;
      if (current !== v.dari) {
        drift = `kelurahan sekarang '${current}', bukan '${v.dari}'`;
        break;
      }
      if (v.puskesmas && puskById.get(target.puskesmas_id)?.nama_puskesmas !== v.puskesmas) {
        drift = `puskesmas target bukan '${v.puskesmas}'`;
        break;
      }
      patch.kelurahan_id = target.id;
      beda.push({ field: "kelurahan", dari: current, ke: target.nama_kelurahan });
      continue;
    }

    if (field === "nama_lengkap") {
      const current = profil.nama_lengkap ?? null;
      if (current === v.ke) continue;
      if (current !== v.dari) {
        drift = `nama sekarang '${current}', bukan '${v.dari}'`;
        break;
      }
      patch.nama_lengkap = v.ke;
      beda.push({ field, dari: current, ke: v.ke });
      continue;
    }

    if (field === "nip") {
      const current = profil.nip ?? null;
      const target = v.ke ?? null;
      if (current === target) continue;
      if (current !== (v.dari ?? null)) {
        drift = `NIP sekarang '${current}', bukan '${v.dari}'`;
        break;
      }
      patch.nip = target;
      beda.push({ field, dari: current, ke: target });
      continue;
    }

    drift = `field '${field}' tidak didukung script`;
    break;
  }

  if (drift) {
    console.error(`! ${akun.refs ?? email}: ${drift}`);
    gagal++;
    continue;
  }
  if (!beda.length) {
    console.log(`~ ${akun.refs ?? email}: sudah sesuai, dilewati`);
    dilewati++;
    continue;
  }

  const ringkas = beda.map((b) => `${b.field}: ${b.dari ?? "(kosong)"} -> ${b.ke ?? "(kosong)"}`).join("; ");
  if (!jalan) {
    console.log(`[DRY-RUN] ${akun.refs ?? email}: ${ringkas}`);
    rencana++;
    continue;
  }

  const { error: eUpdate } = await db.from("users").update(patch).eq("id", profil.id);
  if (eUpdate) {
    console.error(`- ${akun.refs ?? email}: ${eUpdate.message}`);
    gagal++;
    continue;
  }

  let pasienDitugaskan = null;
  if (patch.kelurahan_id) {
    const { data: jumlah, error: eTugas } = await db.rpc("tugaskan_pasien_tanpa_bidan", { p_bidan: profil.id });
    if (eTugas) console.error(`! ${akun.refs ?? email}: penugasan pasien gagal: ${eTugas.message}`);
    else pasienDitugaskan = jumlah ?? 0;
  }

  const { error: eAudit } = await db.from("log_audit_admin").insert({
    aktor_id: null,
    aktor_nama: "Skrip impor akun petugas",
    aktor_role: "SUPERADMIN_DINKES",
    aksi: "ubah",
    target_tabel: "users",
    target_id: profil.id,
    detail: { sumber: "impor-akun-petugas.mjs", ref: akun.refs ?? null, beda, pasien_ditugaskan: pasienDitugaskan },
  });
  if (eAudit) console.error(`! ${akun.refs ?? email}: audit gagal: ${eAudit.message}`);

  console.log(`✓ ${akun.refs ?? email}: ${ringkas}${pasienDitugaskan ? `; pasien ditugaskan: ${pasienDitugaskan}` : ""}`);
  diubah++;
}

console.log(
  `${jalan ? "SELESAI" : "DRY-RUN"}: ${data.akun.length} akun diperiksa; ` +
    (jalan ? `diubah=${diubah}; ` : `akan_diubah=${rencana}; `) +
    `sudah sesuai=${dilewati}; gagal=${gagal}` +
    (data.ditahan?.length ? `; ditahan=${data.ditahan.length} (lihat JSON)` : ""),
);
if (!jalan) console.log("Tidak ada data yang diubah. Jalankan dengan --jalan untuk menerapkan.");
process.exit(gagal ? 1 : 0);
