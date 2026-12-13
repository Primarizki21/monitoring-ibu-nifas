import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { Building2, History, Hospital, MapPin, ShieldCheck, UserPlus, UsersRound } from "lucide-react";
import { Header } from "@/components/header";
import { Bagian, Field } from "@/components/form";
import { InputSandi } from "@/components/input-sandi";
import { FormTersimpan } from "@/components/form-tersimpan";
import { PilihCari } from "@/components/pilih-cari";
import { catatAudit } from "@/lib/audit";
import { wajibLogin, type Role } from "@/lib/auth";
import { ambilMasterFaskes } from "@/lib/data/master";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { bacaStatusCron } from "@/lib/cron-status";
import { cekNomorPengirim } from "@/lib/wa/meta";
import { adminAkunEditSchema, adminAkunSchema, adminKelurahanSchema, adminPuskesmasSchema, adminRsSchema, UUID } from "@/lib/validasi";

export const metadata = { title: "Master faskes & akun — SI-NIFA" };

const LABEL_ROLE: Record<Role, string> = {
  SUPERADMIN_DINKES: "Dinkes",
  KEPALA_PUSKESMAS: "Kepala Puskesmas",
  BIDAN_KELURAHAN: "Bidan Kelurahan",
  BIDAN_RS: "Bidan RS",
  BIDAN_KOORDINATOR: "Bidan Koordinator",
};

type Pengguna = {
  id: string;
  nama_lengkap: string;
  email: string;
  no_whatsapp: string;
  role: Role;
  puskesmas_id: string | null;
  rumah_sakit_id: string | null;
  kelurahan_id: string | null;
  is_active: boolean;
};

type Audit = {
  id: number;
  aktor_nama: string;
  aksi: string;
  target_tabel: string;
  created_at: string;
};

const LABEL_AKSI: Record<string, string> = {
  tambah: "Tambah",
  ubah: "Ubah",
  aktifkan: "Aktifkan",
  nonaktifkan: "Nonaktifkan",
  reset_sandi: "Reset sandi",
  kirim_ulang_wa: "Kirim ulang WA",
};

const LABEL_TARGET: Record<string, string> = {
  m_puskesmas: "Puskesmas",
  m_rumah_sakit: "RS",
  m_kelurahan: "Kelurahan",
  users: "Akun",
};

const WAKTU_AUDIT = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

function teks(formData: FormData, kunci: string) {
  const nilai = String(formData.get(kunci) ?? "").trim();
  return nilai || undefined;
}

function gagal(pesan: string): never {
  redirect(`/admin?error=${encodeURIComponent(pesan)}&f=${Date.now()}`);
}

function berhasil(pesan: string): never {
  redirect(`/admin?ok=${encodeURIComponent(pesan)}&f=${Date.now()}`);
}

async function pastikanDinkes() {
  const profil = await wajibLogin();
  if (profil.role !== "SUPERADMIN_DINKES") redirect("/dashboard");
  return profil;
}

async function tambahPuskesmas(formData: FormData) {
  "use server";
  const profil = await pastikanDinkes();
  const hasil = adminPuskesmasSchema.safeParse({
    nama_puskesmas: teks(formData, "nama_puskesmas"),
    kecamatan: teks(formData, "kecamatan"),
    no_telp_operasional: teks(formData, "no_telp_operasional"),
  });
  if (!hasil.success) gagal(hasil.error.issues[0]?.message ?? "Data Puskesmas tidak valid.");

  const db = await createClient();
  const { data, error } = await db.from("m_puskesmas").insert(hasil.data).select("id").single();
  if (error) gagal(error.message);
  await catatAudit(profil, "tambah", "m_puskesmas", data.id, { nama_puskesmas: hasil.data.nama_puskesmas });
  revalidateTag("master_data");
  revalidatePath("/admin");
  berhasil("Puskesmas ditambahkan.");
}

async function tambahRs(formData: FormData) {
  "use server";
  const profil = await pastikanDinkes();
  const hasil = adminRsSchema.safeParse({
    nama_rs: teks(formData, "nama_rs"),
    tipe_rs: teks(formData, "tipe_rs"),
    kecamatan: teks(formData, "kecamatan"),
    alamat_rs: teks(formData, "alamat_rs"),
  });
  if (!hasil.success) gagal(hasil.error.issues[0]?.message ?? "Data RS tidak valid.");

  const db = await createClient();
  const { data, error } = await db.from("m_rumah_sakit").insert(hasil.data).select("id").single();
  if (error) gagal(error.message);
  await catatAudit(profil, "tambah", "m_rumah_sakit", data.id, { nama_rs: hasil.data.nama_rs });
  revalidateTag("master_data");
  revalidatePath("/admin");
  berhasil("Rumah sakit ditambahkan.");
}

async function tambahKelurahan(formData: FormData) {
  "use server";
  const profil = await pastikanDinkes();
  const hasil = adminKelurahanSchema.safeParse({
    puskesmas_id: teks(formData, "puskesmas_id"),
    nama_kelurahan: teks(formData, "nama_kelurahan"),
    kecamatan: teks(formData, "kecamatan"),
  });
  if (!hasil.success) gagal(hasil.error.issues[0]?.message ?? "Data kelurahan tidak valid.");

  const db = await createClient();
  const { data, error } = await db.from("m_kelurahan").insert(hasil.data).select("id").single();
  if (error) gagal(error.message);
  await catatAudit(profil, "tambah", "m_kelurahan", data.id, { nama_kelurahan: hasil.data.nama_kelurahan });
  revalidateTag("master_data");
  revalidatePath("/admin");
  berhasil("Kelurahan ditambahkan.");
}

// Audit B4: pasien yang dipulangkan saat puskesmasnya belum punya bidan kelurahan aktif ikut
// ditugaskan ke bidan yang baru dibuat/diaktifkan. Hanya pasien yang belum dikunjungi.
async function tugaskanPasienTanpaBidan(bidanId: string, kelurahanId: string | null | undefined) {
  if (!kelurahanId) return 0;
  const admin = createAdminClient();
  const { data: kel } = await admin.from("m_kelurahan").select("puskesmas_id").eq("id", kelurahanId).maybeSingle();
  if (!kel) return 0;
  const { data, error } = await admin
    .from("tr_discharge")
    .update({ bidan_kelurahan_id: bidanId })
    .eq("puskesmas_id", kel.puskesmas_id)
    .is("bidan_kelurahan_id", null)
    .in("status_kunjungan", ["PENDING", "NOT_VISITED"])
    .select("id");
  if (error) console.error("gagal menugaskan pasien tanpa bidan:", error.message);
  return data?.length ?? 0;
}

const infoTugas = (n: number) => (n ? ` ${n} ibu yang belum punya bidan kini ditugaskan ke akun ini; mereka tampil di dashboard bidan.` : "");

async function tambahAkun(formData: FormData) {
  "use server";
  const profil = await pastikanDinkes();
  const hasil = adminAkunSchema.safeParse({
    nama_lengkap: teks(formData, "nama_lengkap"),
    email: teks(formData, "email"),
    no_whatsapp: teks(formData, "no_whatsapp"),
    role: teks(formData, "role"),
    password: String(formData.get("password") ?? ""),
    puskesmas_id: teks(formData, "puskesmas_id"),
    rumah_sakit_id: teks(formData, "rumah_sakit_id"),
    kelurahan_id: teks(formData, "kelurahan_id"),
  });
  if (!hasil.success) gagal(hasil.error.issues[0]?.message ?? "Data akun tidak valid.");

  const a = hasil.data;
  const admin = createAdminClient();
  const { data: auth, error: eAuth } = await admin.auth.admin.createUser({
    email: a.email,
    password: a.password,
    email_confirm: true,
  });
  if (eAuth || !auth.user) gagal(eAuth?.message ?? "Gagal membuat akun Auth.");

  const { error: eUser } = await admin.from("users").insert({
    id: auth.user.id,
    nama_lengkap: a.nama_lengkap,
    email: a.email,
    no_whatsapp: a.no_whatsapp,
    role: a.role,
    puskesmas_id: a.role === "KEPALA_PUSKESMAS" || a.role === "BIDAN_KOORDINATOR" ? a.puskesmas_id : null,
    rumah_sakit_id: a.role === "BIDAN_RS" ? a.rumah_sakit_id : null,
    kelurahan_id: a.role === "BIDAN_KELURAHAN" ? a.kelurahan_id : null,
    is_active: true,
  });
  if (eUser) {
    // Jangan tinggalkan akun Auth tanpa profil publik.
    await admin.auth.admin.deleteUser(auth.user.id);
    gagal(eUser.message);
  }
  await catatAudit(profil, "tambah", "users", auth.user.id, { nama_lengkap: a.nama_lengkap, email: a.email, role: a.role });
  const ditugaskan = a.role === "BIDAN_KELURAHAN" ? await tugaskanPasienTanpaBidan(auth.user.id, a.kelurahan_id) : 0;
  revalidatePath("/admin");
  berhasil(`Akun tenaga kesehatan dibuat.${infoTugas(ditugaskan)}`);
}

async function ubahAktif(formData: FormData) {
  "use server";
  const profil = await pastikanDinkes();
  const id = String(formData.get("id") ?? "");
  const aktif = String(formData.get("aktif") ?? "") === "true";
  if (!UUID.test(id)) gagal("ID akun tidak valid.");
  if (id === profil.id) gagal("Akun sendiri tidak bisa dinonaktifkan.");

  const db = await createClient();
  const { data: akun, error } = await db.from("users").update({ is_active: aktif }).eq("id", id).select("role, kelurahan_id").maybeSingle();
  if (error) gagal(error.message);
  await catatAudit(profil, aktif ? "aktifkan" : "nonaktifkan", "users", id);
  const ditugaskan = aktif && akun?.role === "BIDAN_KELURAHAN" ? await tugaskanPasienTanpaBidan(id, akun.kelurahan_id) : 0;
  revalidatePath("/admin");
  berhasil(aktif ? `Akun diaktifkan.${infoTugas(ditugaskan)}` : "Akun dinonaktifkan.");
}

async function resetPassword(formData: FormData) {
  "use server";
  const profil = await pastikanDinkes();
  const id = String(formData.get("id") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!UUID.test(id)) gagal("ID akun tidak valid.");
  if (password.length < 8) gagal("Kata sandi minimal 8 karakter.");

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, { password });
  if (error) gagal(error.message);
  await catatAudit(profil, "reset_sandi", "users", id);
  revalidatePath("/admin");
  berhasil("Kata sandi akun diperbarui.");
}

// Pesan yang ditolak Meta karena nomor pengirim masih nomor uji (131030). Setelah WA_PHONE_NUMBER_ID
// diganti ke nomor bisnis asli, pesan 7 hari terakhir bisa dikirim ulang tanpa input ulang pasien.
const KODE_BISA_KIRIM_ULANG = ["131030"];
const batasKirimUlang = () => new Date(Date.now() - 7 * 24 * 3600_000).toISOString();

async function kirimUlangWaGagal() {
  "use server";
  const profil = await pastikanDinkes();
  const pengirim = await cekNomorPengirim();
  if (pengirim.status !== "ok") gagal("Nomor pengirim WhatsApp belum nomor bisnis asli. Perbaiki WA_PHONE_NUMBER_ID di Vercel lalu redeploy.");

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("log_notifikasi_wa")
    .update({ status_pengiriman: "QUEUED", kode_error: null, jumlah_percobaan: 0, next_retry_at: new Date().toISOString() })
    .eq("status_pengiriman", "FAILED")
    .in("kode_error", KODE_BISA_KIRIM_ULANG)
    .gte("created_at", batasKirimUlang())
    .select("id");
  if (error) gagal(error.message);
  await catatAudit(profil, "kirim_ulang_wa", "log_notifikasi_wa", null, { jumlah: data?.length ?? 0 });
  revalidatePath("/admin");
  berhasil(`${data?.length ?? 0} pesan WhatsApp dimasukkan lagi ke antrean dan akan terkirim dalam beberapa menit.`);
}

type AkunRingkas = Pick<Pengguna, "nama_lengkap" | "no_whatsapp" | "role" | "puskesmas_id" | "rumah_sakit_id" | "kelurahan_id">;

async function ubahAkun(formData: FormData) {
  "use server";
  const profil = await pastikanDinkes();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) gagal("ID akun tidak valid.");
  const hasil = adminAkunEditSchema.safeParse({
    nama_lengkap: teks(formData, "nama_lengkap"),
    no_whatsapp: teks(formData, "no_whatsapp"),
    role: teks(formData, "role"),
    puskesmas_id: teks(formData, "puskesmas_id"),
    rumah_sakit_id: teks(formData, "rumah_sakit_id"),
    kelurahan_id: teks(formData, "kelurahan_id"),
  });
  if (!hasil.success) gagal(hasil.error.issues[0]?.message ?? "Data akun tidak valid.");

  const a = hasil.data;
  if (id === profil.id && a.role !== "SUPERADMIN_DINKES") gagal("Role akun sendiri tidak bisa diubah.");

  const db = await createClient();
  const { data: sebelum } = await db
    .from("users")
    .select("nama_lengkap, no_whatsapp, role, puskesmas_id, rumah_sakit_id, kelurahan_id")
    .eq("id", id)
    .maybeSingle<AkunRingkas>();
  if (!sebelum) gagal("Akun tidak ditemukan.");

  const sesudah: AkunRingkas = {
    nama_lengkap: a.nama_lengkap,
    no_whatsapp: a.no_whatsapp,
    role: a.role,
    puskesmas_id: a.role === "KEPALA_PUSKESMAS" || a.role === "BIDAN_KOORDINATOR" ? (a.puskesmas_id ?? null) : null,
    rumah_sakit_id: a.role === "BIDAN_RS" ? (a.rumah_sakit_id ?? null) : null,
    kelurahan_id: a.role === "BIDAN_KELURAHAN" ? (a.kelurahan_id ?? null) : null,
  };
  const { error } = await db.from("users").update(sesudah).eq("id", id);
  if (error) gagal(error.message);
  await catatAudit(profil, "ubah", "users", id, { sebelum, sesudah });
  const { data: status } = await db.from("users").select("is_active").eq("id", id).maybeSingle();
  const ditugaskan = sesudah.role === "BIDAN_KELURAHAN" && status?.is_active ? await tugaskanPasienTanpaBidan(id, sesudah.kelurahan_id) : 0;
  revalidatePath("/admin");
  berhasil(`Akun diperbarui.${infoTugas(ditugaskan)}`);
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const profil = await wajibLogin();
  if (profil.role !== "SUPERADMIN_DINKES") redirect("/dashboard");

  const q = await searchParams;
  const db = await createClient();
  const [master, { data }, { data: dataAudit }, cron, pengirim, { count: jumlahWaGagal }] = await Promise.all([
    ambilMasterFaskes(),
    db
      .from("users")
      .select("id, nama_lengkap, email, no_whatsapp, role, puskesmas_id, rumah_sakit_id, kelurahan_id, is_active")
      .order("created_at", { ascending: true })
      .returns<Pengguna[]>(),
    db
      .from("log_audit_admin")
      .select("id, aktor_nama, aksi, target_tabel, created_at")
      .order("created_at", { ascending: false })
      .limit(50)
      .returns<Audit[]>(),
    bacaStatusCron(db),
    cekNomorPengirim(),
    createAdminClient()
      .from("log_notifikasi_wa")
      .select("id", { count: "exact", head: true })
      .eq("status_pengiriman", "FAILED")
      .in("kode_error", KODE_BISA_KIRIM_ULANG)
      .gte("created_at", batasKirimUlang()),
  ]);
  const pengguna = data ?? [];
  const audit = dataAudit ?? [];

  const namaFaskes = (u: Pengguna) => {
    if (u.role === "KEPALA_PUSKESMAS" || u.role === "BIDAN_KOORDINATOR") return master.puskesmas.find((p) => p.id === u.puskesmas_id)?.nama_puskesmas ?? "-";
    if (u.role === "BIDAN_RS") return master.rs.find((r) => r.id === u.rumah_sakit_id)?.nama_rs ?? "-";
    if (u.role === "BIDAN_KELURAHAN") return master.kelurahan.find((k) => k.id === u.kelurahan_id)?.nama_kelurahan ?? "-";
    return "Kota Surabaya";
  };

  return (
    <>
      <Header profil={profil} aktif="admin" />
      <main className="mx-auto max-w-6xl space-y-4 px-3 pb-12 pt-6 sm:px-4">
        <header className="px-1">
          <p className="text-sm font-medium text-selat-muda">Dinas Kesehatan Kota Surabaya</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-selat-tua sm:text-3xl">Master faskes & akun</h1>
          <p className="mt-1 max-w-[70ch] text-sm text-tinta-redup">
            {master.puskesmas.length} Puskesmas, {master.kelurahan.length} kelurahan, {master.rs.length} RS, {pengguna.length} akun tenaga kesehatan.
          </p>
          {(cron.status === "terlambat" || cron.status === "tidak_terpasang") && (
            <p role="alert" className="mt-3 rounded-xl bg-bahaya-50 px-3 py-2.5 text-sm font-semibold text-bahaya">
              {cron.status === "tidak_terpasang"
                ? "Penjadwal SLA belum terpasang: pengingat 24 jam dan eskalasi 48 jam tidak akan terkirim."
                : `Penjadwal SLA bermasalah: terakhir berjalan ${cron.terakhir ? new Date(cron.terakhir).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "tidak diketahui"}${cron.gagal24Jam ? `, ${cron.gagal24Jam} kali gagal dalam 24 jam` : ""}. Pengingat dan eskalasi tertunda.`}
            </p>
          )}
          {pengirim.status !== "ok" && (
            <p role="alert" className="mt-3 rounded-xl bg-bahaya-50 px-3 py-2.5 text-sm font-semibold text-bahaya">
              {pengirim.status === "belum_diisi"
                ? "WhatsApp belum terhubung: WA_ACCESS_TOKEN / WA_PHONE_NUMBER_ID belum diisi. Pesan tertahan di antrean."
                : pengirim.status === "uji"
                  ? `WhatsApp masih memakai nomor uji Meta (${pengirim.nomor}). Nomor uji hanya bisa mengirim ke 5 nomor terdaftar, sehingga pesan ke bidan dan pasien ditolak (kode 131030). Ganti WA_PHONE_NUMBER_ID di Vercel ke Phone number ID nomor bisnis asli, lalu redeploy.`
                  : `WhatsApp gagal dicek: ${pengirim.pesan}.`}
            </p>
          )}
          {pengirim.status === "ok" && (
            <p className="mt-3 text-sm text-tinta-redup">
              WhatsApp terhubung: {pengirim.nama} ({pengirim.nomor}){pengirim.kualitas ? `, kualitas ${pengirim.kualitas}` : ""}.
            </p>
          )}
          {!!jumlahWaGagal && (
            <form action={kirimUlangWaGagal} className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <span>{jumlahWaGagal} pesan WhatsApp 7 hari terakhir gagal karena nomor uji Meta.</span>
              <button type="submit" disabled={pengirim.status !== "ok"} className="btn-secondary min-h-11 px-4 py-2 disabled:opacity-50">
                Kirim ulang
              </button>
            </form>
          )}
          <Link href="/admin/master" className="btn-secondary mt-3 inline-flex min-h-11 px-4 py-2 text-sm">
            Kelola master faskes
          </Link>
        </header>

        {q.ok && <p role="status" className="rounded-2xl bg-emerald-50/90 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">{q.ok}</p>}
        {q.error && <p role="alert" className="rounded-2xl bg-red-50/90 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">{q.error}</p>}

        <div className="grid gap-4 lg:grid-cols-2">
          <Bagian judul="Tambah Puskesmas" ikon={Building2}>
            <FormTersimpan kunci="admin-tambah-puskesmas" action={tambahPuskesmas} className="space-y-3">
              <Field label="Nama Puskesmas" wajib>
                <input name="nama_puskesmas" required className="input" />
              </Field>
              <Field label="Kecamatan" wajib>
                <input name="kecamatan" required className="input" />
              </Field>
              <Field label="Nomor telepon" hint="Opsional">
                <input name="no_telp_operasional" className="input" />
              </Field>
              <button className="btn-primary w-full">Simpan Puskesmas</button>
            </FormTersimpan>
          </Bagian>

          <Bagian judul="Tambah Rumah Sakit" ikon={Hospital}>
            <FormTersimpan kunci="admin-tambah-rs" action={tambahRs} className="space-y-3">
              <Field label="Nama RS" wajib>
                <input name="nama_rs" required className="input" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Tipe RS" hint="Opsional">
                  <input name="tipe_rs" className="input" />
                </Field>
                <Field label="Kecamatan" hint="Opsional">
                  <input name="kecamatan" className="input" />
                </Field>
              </div>
              <Field label="Alamat" hint="Opsional">
                <textarea name="alamat_rs" rows={2} className="input" />
              </Field>
              <button className="btn-primary w-full">Simpan RS</button>
            </FormTersimpan>
          </Bagian>

          <Bagian judul="Tambah Kelurahan" ikon={MapPin}>
            <FormTersimpan kunci="admin-tambah-kelurahan" action={tambahKelurahan} className="space-y-3">
              <Field label="Puskesmas pembina" wajib>
                <PilihCari
                  name="puskesmas_id"
                  options={master.puskesmas.map((p) => ({ value: p.id, label: p.nama_puskesmas }))}
                  placeholder="Cari Puskesmas…"
                />
              </Field>
              <Field label="Nama kelurahan" wajib>
                <input name="nama_kelurahan" required className="input" />
              </Field>
              <Field label="Kecamatan" wajib>
                <input name="kecamatan" required className="input" />
              </Field>
              <button className="btn-primary w-full">Simpan kelurahan</button>
            </FormTersimpan>
          </Bagian>

          <Bagian judul="Buat akun tenaga kesehatan" ikon={UserPlus}>
            <FormTersimpan kunci="admin-buat-akun" action={tambahAkun} className="space-y-3">
              <Field label="Nama lengkap" wajib>
                <input name="nama_lengkap" required className="input" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Email" wajib>
                  <input name="email" type="email" required autoComplete="off" className="input" />
                </Field>
                <Field label="WhatsApp" wajib hint="Contoh: 081234567890">
                  <input name="no_whatsapp" type="tel" required className="input" />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Role" wajib>
                  <select name="role" required className="input" defaultValue="BIDAN_KELURAHAN">
                    {Object.entries(LABEL_ROLE).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
                  </select>
                </Field>
                <Field label="Kata sandi awal" wajib hint="Minimal 8 karakter">
                  <InputSandi name="password" aria-label="Kata sandi awal" required minLength={8} autoComplete="new-password" className="input" />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Puskesmas" hint="Untuk Kepala Puskesmas / Bidan Koordinator">
                  <PilihCari
                    name="puskesmas_id"
                    options={master.puskesmas.map((p) => ({ value: p.id, label: p.nama_puskesmas }))}
                    allowEmpty
                    kosongLabel="-"
                    placeholder="-"
                  />
                </Field>
                <Field label="RS" hint="Untuk Bidan RS">
                  <PilihCari
                    name="rumah_sakit_id"
                    options={master.rs.map((r) => ({ value: r.id, label: r.nama_rs }))}
                    allowEmpty
                    kosongLabel="-"
                    placeholder="-"
                  />
                </Field>
                <Field label="Kelurahan" hint="Untuk Bidan Kelurahan">
                  <PilihCari
                    name="kelurahan_id"
                    options={master.kelurahan.map((k) => ({ value: k.id, label: k.nama_kelurahan, hint: `Kec. ${k.kecamatan}` }))}
                    allowEmpty
                    kosongLabel="-"
                    placeholder="-"
                  />
                </Field>
              </div>
              <button className="btn-primary w-full">Buat akun</button>
            </FormTersimpan>
          </Bagian>
        </div>

        <section className="kaca overflow-hidden rounded-[var(--radius-kaca)]">
          <div className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2.5 font-display text-lg font-semibold text-selat">
              <span className="grid size-8 place-items-center rounded-lg bg-selat/10" aria-hidden="true"><UsersRound className="size-4.5" /></span>
              Akun tenaga kesehatan
            </h2>
            <p className="mt-1 text-sm text-tinta-redup">Akun nonaktif tidak bisa login. Akun sendiri tidak bisa dinonaktifkan dari halaman ini.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-y border-white/70 bg-white/35 text-xs text-tinta-redup">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">Nama</th>
                  <th className="px-4 py-2.5 font-semibold">Email</th>
                  <th className="px-4 py-2.5 font-semibold">WhatsApp</th>
                  <th className="px-4 py-2.5 font-semibold">Role</th>
                  <th className="px-4 py-2.5 font-semibold">Faskes</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/60">
                {pengguna.map((u) => (
                  <tr key={u.id} className="transition-colors hover:bg-white/45">
                    <td className="px-5 py-3 font-semibold">{u.nama_lengkap}</td>
                    <td className="px-4 py-3">{u.email}</td>
                    <td className="px-4 py-3 tabular-nums">{u.no_whatsapp}</td>
                    <td className="px-4 py-3">{LABEL_ROLE[u.role]}</td>
                    <td className="px-4 py-3">{namaFaskes(u)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${u.is_active ? "bg-emerald-50/80 text-emerald-800 ring-emerald-600/25" : "bg-slate-100/80 text-slate-700 ring-slate-400/30"}`}>
                        <span className={`size-1.5 rounded-full ${u.is_active ? "bg-emerald-600" : "bg-slate-500"}`} aria-hidden="true" />
                        {u.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <form action={ubahAktif}>
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="aktif" value={String(!u.is_active)} />
                        <button
                          disabled={u.id === profil.id}
                          title={u.id === profil.id ? "Akun sendiri tidak bisa dinonaktifkan" : undefined}
                          className="rounded-lg bg-white/70 px-3 py-1.5 text-xs font-semibold text-selat ring-1 ring-white hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {u.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </form>
                      <details className="mt-1 text-left">
                        <summary className="cursor-pointer text-xs font-semibold text-selat underline">Ubah akun</summary>
                        <FormTersimpan kunci={`admin-ubah-akun-${u.id}`} action={ubahAkun} className="mt-2 grid min-w-64 gap-2">
                          <input type="hidden" name="id" value={u.id} />
                          <label className="text-xs font-semibold">Nama <span className="text-bahaya" aria-hidden="true">*</span>
                            <input name="nama_lengkap" defaultValue={u.nama_lengkap} required className="input mt-1 px-2 py-1 text-xs" />
                          </label>
                          <label className="text-xs font-semibold">WhatsApp <span className="text-bahaya" aria-hidden="true">*</span>
                            <input name="no_whatsapp" type="tel" defaultValue={u.no_whatsapp} required className="input mt-1 px-2 py-1 text-xs" />
                          </label>
                          <label className="text-xs font-semibold">Role <span className="text-bahaya" aria-hidden="true">*</span>
                            <select name="role" defaultValue={u.role} required className="input mt-1 px-2 py-1 text-xs">
                              {Object.entries(LABEL_ROLE).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
                            </select>
                          </label>
                          <label className="text-xs font-semibold">Puskesmas
                            <PilihCari
                              name="puskesmas_id"
                              defaultValue={u.puskesmas_id ?? ""}
                              options={master.puskesmas.map((p) => ({ value: p.id, label: p.nama_puskesmas }))}
                              allowEmpty
                              kosongLabel="-"
                              panelStatis
                              className="input mt-1 w-full px-2 py-1 text-xs"
                            />
                          </label>
                          <label className="text-xs font-semibold">RS
                            <PilihCari
                              name="rumah_sakit_id"
                              defaultValue={u.rumah_sakit_id ?? ""}
                              options={master.rs.map((r) => ({ value: r.id, label: r.nama_rs }))}
                              allowEmpty
                              kosongLabel="-"
                              panelStatis
                              className="input mt-1 w-full px-2 py-1 text-xs"
                            />
                          </label>
                          <label className="text-xs font-semibold">Kelurahan
                            <PilihCari
                              name="kelurahan_id"
                              defaultValue={u.kelurahan_id ?? ""}
                              options={master.kelurahan.map((k) => ({ value: k.id, label: k.nama_kelurahan, hint: `Kec. ${k.kecamatan}` }))}
                              allowEmpty
                              kosongLabel="-"
                              panelStatis
                              className="input mt-1 w-full px-2 py-1 text-xs"
                            />
                          </label>
                          <button className="btn-primary min-h-11 text-xs">Simpan akun</button>
                        </FormTersimpan>
                      </details>
                      <details className="mt-1 text-left">
                        <summary className="cursor-pointer text-xs font-semibold text-selat underline">Reset sandi</summary>
                        <form action={resetPassword} className="mt-2 flex justify-end gap-1">
                          <input type="hidden" name="id" value={u.id} />
                          <InputSandi
                            name="password"
                            required
                            minLength={8}
                            autoComplete="new-password"
                            placeholder="Sandi baru"
                            aria-label={`Kata sandi baru untuk ${u.nama_lengkap}`}
                            className="input w-36 px-2 py-1 text-xs"
                          />
                          <button className="rounded-lg bg-selat px-2 py-1 text-xs font-semibold text-white hover:bg-selat-tua">Simpan</button>
                        </form>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="kaca overflow-hidden rounded-[var(--radius-kaca)]">
          <div className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2.5 font-display text-lg font-semibold text-selat">
              <span className="grid size-8 place-items-center rounded-lg bg-selat/10" aria-hidden="true"><History className="size-4.5" /></span>
              Audit tindakan admin
            </h2>
            <p className="mt-1 text-sm text-tinta-redup">50 perubahan terakhir master faskes dan akun. Waktu dalam WIB.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-y border-white/70 bg-white/35 text-xs text-tinta-redup">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">Waktu</th>
                  <th className="px-4 py-2.5 font-semibold">Admin</th>
                  <th className="px-4 py-2.5 font-semibold">Tindakan</th>
                  <th className="px-5 py-2.5 font-semibold">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/60">
                {audit.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-6 text-center text-tinta-redup">Belum ada perubahan tercatat.</td>
                  </tr>
                ) : audit.map((a) => (
                  <tr key={a.id}>
                    <td className="px-5 py-3 tabular-nums">{WAKTU_AUDIT.format(new Date(a.created_at))}</td>
                    <td className="px-4 py-3">{a.aktor_nama}</td>
                    <td className="px-4 py-3">{LABEL_AKSI[a.aksi] ?? a.aksi}</td>
                    <td className="px-5 py-3">{LABEL_TARGET[a.target_tabel] ?? a.target_tabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <p className="flex items-start gap-2 px-1 text-xs text-tinta-redup">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Halaman ini hanya untuk Superadmin Dinkes. Perubahan master langsung dipakai form KRS dan filter dashboard.
        </p>
      </main>
    </>
  );
}
