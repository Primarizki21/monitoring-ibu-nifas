import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { ShieldCheck } from "lucide-react";
import { Header } from "@/components/header";
import { DaftarAkun } from "@/components/admin/daftar-akun";
import { TindakanToolbar } from "@/components/admin/tindakan-toolbar";
import { TambahForm, type FormTambah } from "@/components/admin/tambah-form";
import { Pagination } from "@/components/admin/pagination";
import type { ActionState } from "@/components/admin/modal-form";
import { LABEL_AKSI, LABEL_TARGET, type AuditAdmin, type PenggunaAdmin } from "@/lib/admin-labels";
import { catatAudit } from "@/lib/audit";
import { wajibLogin } from "@/lib/auth";
import { ambilMasterFaskes } from "@/lib/data/master";
import { normalisasiFaskesAkun } from "@/lib/faskes-akun";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { bacaStatusCron } from "@/lib/cron-status";
import { cekNomorPengirim } from "@/lib/wa/meta";
import { adminAkunEditSchema, adminAkunSchema, adminKelurahanSchema, adminPuskesmasSchema, adminRsSchema, UUID } from "@/lib/validasi";

export const metadata = { title: "Master faskes & akun — SI-NIFA" };

const PER_HALAMAN_TINDAKAN = 20;
const FORM_TAMBAH: FormTambah[] = ["akun", "puskesmas", "rs", "kelurahan"];

const WAKTU_AUDIT = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

function teks(formData: FormData, kunci: string) {
  const nilai = String(formData.get(kunci) ?? "").trim();
  return nilai || undefined;
}

// asal: form "Tambah data & akun" yang mengirim. Hasilnya tampil sebagai pop-up atau di dekat tombol yang
// baru ditekan, bukan di atas halaman yang sudah tergulir. baru: ID akun yang baru dibuat.
type AsalPesan = { asal: FormTambah; baru?: string };

async function alihkan(pesanKey: "ok" | "error", pesan: string, asal?: AsalPesan): Promise<never> {
  const p = new URLSearchParams();
  const ref = (await headers()).get("referer");
  if (ref) {
    try {
      const u = new URL(ref);
      if (u.pathname === "/admin") {
        for (const k of ["aq", "aaktor", "aaksi", "atarget", "apage"]) {
          const v = u.searchParams.get(k);
          if (v) p.set(k, v);
        }
      }
    } catch {
      // Referer tidak valid: kembali ke /admin tanpa filter.
    }
  }
  p.set(pesanKey, pesan);
  if (asal) p.set("asal", asal.asal);
  if (asal?.baru) p.set("baru", asal.baru);
  p.set("f", String(Date.now()));
  redirect(`/admin?${p}`);
}

function gagal(pesan: string, asal?: AsalPesan): Promise<never> {
  return alihkan("error", pesan, asal);
}

function berhasil(pesan: string, asal?: AsalPesan): Promise<never> {
  return alihkan("ok", pesan, asal);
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
  if (!hasil.success) return gagal(hasil.error.issues[0]?.message ?? "Data Puskesmas tidak valid.", { asal: "puskesmas" });

  const db = await createClient();
  const { data, error } = await db.from("m_puskesmas").insert(hasil.data).select("id").single();
  if (error) return gagal(error.message, { asal: "puskesmas" });
  await catatAudit(profil, "tambah", "m_puskesmas", data.id, { nama_puskesmas: hasil.data.nama_puskesmas });
  revalidateTag("master_data");
  revalidatePath("/admin");
  return berhasil("Puskesmas ditambahkan.", { asal: "puskesmas" });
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
  if (!hasil.success) return gagal(hasil.error.issues[0]?.message ?? "Data RS tidak valid.", { asal: "rs" });

  const db = await createClient();
  const { data, error } = await db.from("m_rumah_sakit").insert(hasil.data).select("id").single();
  if (error) return gagal(error.message, { asal: "rs" });
  await catatAudit(profil, "tambah", "m_rumah_sakit", data.id, { nama_rs: hasil.data.nama_rs });
  revalidateTag("master_data");
  revalidatePath("/admin");
  return berhasil("Rumah sakit ditambahkan.", { asal: "rs" });
}

async function tambahKelurahan(formData: FormData) {
  "use server";
  const profil = await pastikanDinkes();
  const hasil = adminKelurahanSchema.safeParse({
    puskesmas_id: teks(formData, "puskesmas_id"),
    nama_kelurahan: teks(formData, "nama_kelurahan"),
    kecamatan: teks(formData, "kecamatan"),
  });
  if (!hasil.success) return gagal(hasil.error.issues[0]?.message ?? "Data kelurahan tidak valid.", { asal: "kelurahan" });

  const db = await createClient();
  const { data, error } = await db.from("m_kelurahan").insert(hasil.data).select("id").single();
  if (error) return gagal(error.message, { asal: "kelurahan" });
  await catatAudit(profil, "tambah", "m_kelurahan", data.id, { nama_kelurahan: hasil.data.nama_kelurahan });
  revalidateTag("master_data");
  revalidatePath("/admin");
  return berhasil("Kelurahan ditambahkan.", { asal: "kelurahan" });
}

// Audit B4: pasien tanpa bidan di puskesmas bidan yang baru dibuat/diaktifkan
// dipilih ulang lewat pilih_bidan_kelurahan di database agar aturan wilayah tetap satu sumber.
async function tugaskanPasienTanpaBidan(bidanId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("tugaskan_pasien_tanpa_bidan", { p_bidan: bidanId });
  if (error) console.error("gagal menugaskan pasien tanpa bidan:", error.message);
  return typeof data === "number" ? data : 0;
}

const infoTugas = (n: number) => (n ? ` ${n} ibu yang belum punya bidan kini sudah ditugaskan ke bidan di puskesmas ini; mereka tampil di dashboard bidan.` : "");
const peringatanPasien = (n: number) =>
  n ? `Masih ada ${n} pasien aktif (belum dikunjungi) yang tercatat ditugaskan ke akun ini; pindahkan penugasan ke bidan lain.` : undefined;

// Jumlah pasien aktif (belum dikunjungi) yang masih tercatat ditugaskan ke bidan.
// Superadmin perlu tahu sebelum menonaktifkan atau mengubah role akun.
async function hitungPasienAktifBidan(bidanId: string) {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("tr_discharge")
    .select("id", { count: "exact", head: true })
    .eq("bidan_kelurahan_id", bidanId)
    .in("status_kunjungan", ["PENDING", "NOT_VISITED"])
    .is("dihapus_pada", null);
  if (error) console.error("gagal menghitung pasien aktif bidan:", error.message);
  return count ?? 0;
}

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
  if (!hasil.success) return gagal(hasil.error.issues[0]?.message ?? "Data akun tidak valid.", { asal: "akun" });

  const a = hasil.data;
  const admin = createAdminClient();
  const { data: auth, error: eAuth } = await admin.auth.admin.createUser({
    email: a.email,
    password: a.password,
    email_confirm: true,
  });
  if (eAuth || !auth.user) {
    return gagal(eAuth?.code === "email_exists" ? "Email ini sudah dipakai akun lain." : (eAuth?.message ?? "Gagal membuat akun Auth."), { asal: "akun" });
  }

  const { error: eUser } = await admin.from("users").insert({
    id: auth.user.id,
    nama_lengkap: a.nama_lengkap,
    email: a.email,
    no_whatsapp: a.no_whatsapp,
    role: a.role,
    ...normalisasiFaskesAkun(a.role, a),
    is_active: true,
  });
  if (eUser) {
    // Jangan tinggalkan akun Auth tanpa profil publik.
    await admin.auth.admin.deleteUser(auth.user.id);
    return gagal(eUser.message, { asal: "akun" });
  }
  await catatAudit(profil, "tambah", "users", auth.user.id, { nama_lengkap: a.nama_lengkap, email: a.email, role: a.role });
  const ditugaskan = a.role === "BIDAN_KELURAHAN" ? await tugaskanPasienTanpaBidan(auth.user.id) : 0;
  revalidatePath("/admin");
  return berhasil(`Akun berhasil dibuat.${infoTugas(ditugaskan)}`, { asal: "akun", baru: auth.user.id });
}

async function ubahAktif(formData: FormData) {
  "use server";
  const profil = await pastikanDinkes();
  const id = String(formData.get("id") ?? "");
  const aktif = String(formData.get("aktif") ?? "") === "true";
  if (!UUID.test(id)) return gagal("ID akun tidak valid.");
  if (id === profil.id) return gagal("Akun sendiri tidak bisa dinonaktifkan.");

  const db = await createClient();
  const { data: akun, error } = await db.from("users").update({ is_active: aktif }).eq("id", id).select("role").maybeSingle();
  if (error) return gagal(error.message);
  await catatAudit(profil, aktif ? "aktifkan" : "nonaktifkan", "users", id);
  const ditugaskan = aktif && akun?.role === "BIDAN_KELURAHAN" ? await tugaskanPasienTanpaBidan(id) : 0;
  const pasienTertinggal = !aktif && akun?.role === "BIDAN_KELURAHAN" ? await hitungPasienAktifBidan(id) : 0;
  revalidatePath("/admin");
  return berhasil(aktif ? `Akun diaktifkan.${infoTugas(ditugaskan)}` : `Akun dinonaktifkan.${peringatanPasien(pasienTertinggal) ? ` ${peringatanPasien(pasienTertinggal)}` : ""}`);
}

// Pesan yang ditolak Meta karena nomor pengirim masih nomor uji (131030). Setelah WA_PHONE_NUMBER_ID
// diganti ke nomor bisnis asli, pesan 7 hari terakhir bisa dikirim ulang tanpa input ulang pasien.
const KODE_BISA_KIRIM_ULANG = ["131030"];
const batasKirimUlang = () => new Date(Date.now() - 7 * 24 * 3600_000).toISOString();

async function kirimUlangWaGagal() {
  "use server";
  const profil = await pastikanDinkes();
  const pengirim = await cekNomorPengirim();
  if (pengirim.status !== "ok") return gagal("Nomor pengirim WhatsApp belum nomor bisnis asli. Perbaiki WA_PHONE_NUMBER_ID di Vercel lalu redeploy.");

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("log_notifikasi_wa")
    .update({ status_pengiriman: "QUEUED", kode_error: null, jumlah_percobaan: 0, next_retry_at: new Date().toISOString() })
    .eq("status_pengiriman", "FAILED")
    .in("kode_error", KODE_BISA_KIRIM_ULANG)
    .gte("created_at", batasKirimUlang())
    .select("id");
  if (error) return gagal(error.message);
  await catatAudit(profil, "kirim_ulang_wa", "log_notifikasi_wa", null, { jumlah: data?.length ?? 0 });
  revalidatePath("/admin");
  return berhasil(`${data?.length ?? 0} pesan WhatsApp dimasukkan lagi ke antrean dan akan terkirim dalam beberapa menit.`);
}

type AkunRingkas = Pick<PenggunaAdmin, "nama_lengkap" | "email" | "no_whatsapp" | "role" | "puskesmas_id" | "rumah_sakit_id" | "kelurahan_id" | "is_active">;

async function ubahAkun(_prev: ActionState, formData: FormData): Promise<ActionState> {
  "use server";
  const profil = await pastikanDinkes();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "ID akun tidak valid." };
  const password = String(formData.get("password") ?? "");
  const hasil = adminAkunEditSchema.safeParse({
    nama_lengkap: teks(formData, "nama_lengkap"),
    email: teks(formData, "email"),
    no_whatsapp: teks(formData, "no_whatsapp"),
    role: teks(formData, "role"),
    password: password || undefined,
    puskesmas_id: teks(formData, "puskesmas_id"),
    rumah_sakit_id: teks(formData, "rumah_sakit_id"),
    kelurahan_id: teks(formData, "kelurahan_id"),
  });
  if (!hasil.success) return { error: hasil.error.issues[0]?.message ?? "Data akun tidak valid." };

  const a = hasil.data;
  if (id === profil.id && a.role !== "SUPERADMIN_DINKES") return { error: "Role akun sendiri tidak bisa diubah." };

  const db = await createClient();
  const { data: sebelum } = await db
    .from("users")
    .select("nama_lengkap, email, no_whatsapp, role, puskesmas_id, rumah_sakit_id, kelurahan_id, is_active")
    .eq("id", id)
    .maybeSingle<AkunRingkas>();
  if (!sebelum) return { error: "Akun tidak ditemukan." };

  const sesudah: AkunRingkas = {
    nama_lengkap: a.nama_lengkap,
    email: a.email,
    no_whatsapp: a.no_whatsapp,
    role: a.role,
    ...normalisasiFaskesAkun(a.role, a),
    is_active: sebelum.is_active,
  };
  const emailBerubah = sesudah.email !== sebelum.email;
  const sandi = a.password || undefined;
  const pasienTertinggal =
    sebelum.role === "BIDAN_KELURAHAN" && sesudah.role !== "BIDAN_KELURAHAN" ? await hitungPasienAktifBidan(id) : 0;
  const { error: eUpdate } = await db.from("users").update(sesudah).eq("id", id);
  if (eUpdate) return { error: eUpdate.message };

  if (emailBerubah || sandi) {
    const admin = createAdminClient();
    const { error: eAuth } = await admin.auth.admin.updateUserById(id, {
      ...(emailBerubah ? { email: sesudah.email, email_confirm: true } : {}),
      ...(sandi ? { password: sandi } : {}),
    });
    if (eAuth) {
      const { error: eRollback } = await db.from("users").update(sebelum).eq("id", id);
      if (eRollback) {
        await catatAudit(profil, "ubah", "users", id, {
          sebelum,
          sesudah,
          rollback_gagal: eRollback.message,
          auth_gagal: eAuth.message,
        });
        return { error: `${eAuth.message} Gagal mengembalikan data akun: ${eRollback.message}` };
      }
      return { error: eAuth.message };
    }
  }

  const profilBerubah = JSON.stringify(sebelum) !== JSON.stringify(sesudah);
  if (profilBerubah || sandi) await catatAudit(profil, "ubah", "users", id, { sebelum, sesudah });
  if (sandi) await catatAudit(profil, "reset_sandi", "users", id);
  const jadiBidanKelurahan = sebelum.role !== "BIDAN_KELURAHAN" && sesudah.role === "BIDAN_KELURAHAN";
  const pindahKelurahan =
    sebelum.role === "BIDAN_KELURAHAN" && sesudah.role === "BIDAN_KELURAHAN" && sebelum.kelurahan_id !== sesudah.kelurahan_id;
  const ditugaskan =
    sesudah.role === "BIDAN_KELURAHAN" && sesudah.is_active && (jadiBidanKelurahan || pindahKelurahan)
      ? await tugaskanPasienTanpaBidan(id)
      : 0;
  revalidatePath("/admin");
  return { ok: true, pesan: `Akun diperbarui.${infoTugas(ditugaskan)}`, peringatan: peringatanPasien(pasienTertinggal) };
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{
    ok?: string;
    error?: string;
    asal?: string;
    baru?: string;
    f?: string;
    aq?: string;
    aaktor?: string;
    aaksi?: string;
    atarget?: string;
    apage?: string;
  }>;
}) {
  const profil = await wajibLogin();
  if (profil.role !== "SUPERADMIN_DINKES") redirect("/dashboard");

  const q = await searchParams;
  const aq = (q.aq ?? "").trim().slice(0, 100).replace(/[\\%_]/g, " ").trim();
  const aaktor = (q.aaktor ?? "").trim().slice(0, 150);
  const aaksi = (q.aaksi ?? "").trim().slice(0, 40);
  const atarget = (q.atarget ?? "").trim().slice(0, 60);
  const halamanAudit = Math.min(10000, Math.max(1, Number.parseInt(q.apage ?? "1", 10) || 1));

  const db = await createClient();
  let auditQuery = db
    .from("log_audit_admin")
    .select("id, aktor_nama, aksi, target_tabel, created_at", { count: "exact" });
  if (aq) auditQuery = auditQuery.ilike("aktor_nama", `%${aq}%`);
  if (aaktor) auditQuery = auditQuery.eq("aktor_nama", aaktor);
  if (aaksi) auditQuery = auditQuery.eq("aksi", aaksi);
  if (atarget) auditQuery = auditQuery.eq("target_tabel", atarget);
  auditQuery = auditQuery
    .order("created_at", { ascending: false })
    .range((halamanAudit - 1) * PER_HALAMAN_TINDAKAN, halamanAudit * PER_HALAMAN_TINDAKAN - 1);

  const [master, { data }, auditHasil, aktorHasil, cron, pengirim, { count: jumlahWaGagal }, penugasanAktif] = await Promise.all([
    ambilMasterFaskes(),
    db
      .from("users")
      .select("id, nama_lengkap, email, no_whatsapp, role, puskesmas_id, rumah_sakit_id, kelurahan_id, is_active, created_at")
      .order("created_at", { ascending: false })
      .returns<PenggunaAdmin[]>(),
    auditQuery.returns<AuditAdmin[]>(),
    db.rpc("aktor_admin_unik"),
    bacaStatusCron(db),
    cekNomorPengirim(),
    createAdminClient()
      .from("log_notifikasi_wa")
      .select("id", { count: "exact", head: true })
      .eq("status_pengiriman", "FAILED")
      .in("kode_error", KODE_BISA_KIRIM_ULANG)
      .gte("created_at", batasKirimUlang()),
    db
      .from("tr_discharge")
      .select("bidan_kelurahan_id")
      .in("status_kunjungan", ["PENDING", "NOT_VISITED"])
      .is("dihapus_pada", null)
      .not("bidan_kelurahan_id", "is", null)
      .returns<{ bidan_kelurahan_id: string | null }[]>(),
  ]);
  const pengguna = data ?? [];
  const pasienAktif = (penugasanAktif.data ?? []).reduce<Record<string, number>>((acc, baris) => {
    if (baris.bidan_kelurahan_id) acc[baris.bidan_kelurahan_id] = (acc[baris.bidan_kelurahan_id] ?? 0) + 1;
    return acc;
  }, {});
  const audit = auditHasil.data ?? [];
  const totalAudit = auditHasil.count ?? 0;
  const totalHalamanAudit = Math.max(1, Math.ceil(totalAudit / PER_HALAMAN_TINDAKAN));
  if (halamanAudit > totalHalamanAudit) redirect(hrefHalamanAudit(1));
  const aktorOptions = ((aktorHasil.data as string[] | null) ?? [])
    .filter(Boolean)
    .slice()
    .sort((a, b) => a.localeCompare(b, "id"));
  if (aktorOptions.length === 0) {
    for (const a of audit) {
      if (a.aktor_nama && !aktorOptions.includes(a.aktor_nama)) aktorOptions.push(a.aktor_nama);
    }
    aktorOptions.sort((a, b) => a.localeCompare(b, "id"));
  }
  if (aaktor && !aktorOptions.includes(aaktor)) aktorOptions.unshift(aaktor);

  function hrefHalamanAudit(halaman: number) {
    const p = new URLSearchParams();
    if (aq) p.set("aq", aq);
    if (aaktor) p.set("aaktor", aaktor);
    if (aaksi) p.set("aaksi", aaksi);
    if (atarget) p.set("atarget", atarget);
    if (halaman > 1) p.set("apage", String(halaman));
    const qs = p.toString();
    return qs ? `/admin?${qs}` : "/admin";
  }

  const asalForm = FORM_TAMBAH.find((k) => k === q.asal);
  const pesanForm = q.ok ?? q.error;
  const hasilForm = asalForm && pesanForm ? { asal: asalForm, ok: Boolean(q.ok), pesan: pesanForm, f: q.f ?? "" } : undefined;
  const akunBaru = hasilForm?.ok && hasilForm.asal === "akun" && q.baru ? pengguna.find((u) => u.id === q.baru) : undefined;

  return (
    <>
      <Header profil={profil} aktif="admin" />
      <main className="mx-auto max-w-6xl space-y-4 px-3 pb-12 pt-6 sm:px-4">
        <header className="px-1">
          <p className="text-sm font-medium text-selat-muda">Dinas Kesehatan Kota Surabaya</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-selat-tua">Master faskes &amp; akun</h1>
          <p className="mt-1 max-w-[70ch] text-sm text-tinta-redup">
            {master.puskesmas.length} Puskesmas, {master.kelurahan.length} kelurahan, {master.rs.length} RS, {pengguna.length} akun tenaga kesehatan. Waktu dalam WIB.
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

        {!hasilForm && q.ok && <p role="status" className="rounded-2xl bg-aman-50 px-4 py-3 text-sm font-semibold text-aman">{q.ok}</p>}
        {!hasilForm && q.error && <p role="alert" className="rounded-2xl bg-bahaya-50 px-4 py-3 text-sm font-semibold text-bahaya">{q.error}</p>}

        <TambahForm
          master={master}
          hasil={hasilForm}
          akunBaru={akunBaru}
          aksiTambahPuskesmas={tambahPuskesmas}
          aksiTambahRs={tambahRs}
          aksiTambahKelurahan={tambahKelurahan}
          aksiTambahAkun={tambahAkun}
        />

        <DaftarAkun
          pengguna={pengguna}
          master={master}
          profilId={profil.id}
          pesanServer={q.ok ?? q.error ?? ""}
          akunBaruId={akunBaru?.id}
          pasienAktif={pasienAktif}
          aksiUbahAkun={ubahAkun}
          aksiUbahAktif={ubahAktif}
        />

        <section className="rounded-[var(--radius-kaca)] border border-garis bg-white p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-selat">Tindakan admin</h2>
          <p className="mt-1 text-sm text-tinta-redup">Perubahan terbaru master faskes dan akun. Waktu dalam WIB.</p>
          <div className="mt-4 space-y-4">
            {aktorHasil.error && (
              <p role="alert" className="rounded-xl bg-bahaya-50 px-3 py-2.5 text-sm font-semibold text-bahaya">
                Daftar admin untuk filter belum tersedia ({aktorHasil.error.message}). Terapkan migrasi database terbaru atau periksa izin database.
              </p>
            )}
            {auditHasil.error && (
              <p role="alert" className="rounded-xl bg-bahaya-50 px-3 py-2.5 text-sm font-semibold text-bahaya">
                Gagal memuat tindakan admin: {auditHasil.error.message}
              </p>
            )}
            <TindakanToolbar aktorOptions={aktorOptions} />

            <div className="hidden overflow-hidden lg:block">
              <table className="w-full table-fixed text-left text-xs">
                <thead className="border-y border-garis text-xs text-tinta-redup">
                  <tr>
                    <th className="w-[24%] px-2 py-2.5 text-right font-semibold">Waktu</th>
                    <th className="w-[30%] px-2 py-2.5 font-semibold">Admin</th>
                    <th className="w-[24%] px-2 py-2.5 font-semibold">Tindakan</th>
                    <th className="w-[22%] px-2 py-2.5 font-semibold">Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-garis/70">
                  {audit.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-8 text-center text-sm text-tinta-redup">
                        {auditHasil.error ? "Gagal memuat tindakan admin." : "Tidak ada tindakan yang cocok."}
                      </td>
                    </tr>
                  ) : (
                    audit.map((a) => (
                      <tr key={a.id} className="hover:bg-kapas/50">
                        <td className="truncate px-2 py-4 text-right tabular-nums text-tinta-redup" title={WAKTU_AUDIT.format(new Date(a.created_at))}>{WAKTU_AUDIT.format(new Date(a.created_at))}</td>
                        <td className="truncate px-2 py-4" title={a.aktor_nama}>{a.aktor_nama}</td>
                        <td className="truncate px-2 py-4" title={LABEL_AKSI[a.aksi] ?? a.aksi}>{LABEL_AKSI[a.aksi] ?? a.aksi}</td>
                        <td className="truncate px-2 py-4" title={LABEL_TARGET[a.target_tabel] ?? a.target_tabel}>{LABEL_TARGET[a.target_tabel] ?? a.target_tabel}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 lg:hidden">
              {audit.length === 0 ? (
                <p className="rounded-xl border border-garis bg-kapas px-4 py-6 text-center text-sm text-tinta-redup">
                  {auditHasil.error ? "Gagal memuat tindakan admin." : "Tidak ada tindakan yang cocok."}
                </p>
              ) : (
                audit.map((a) => (
                  <article key={a.id} className="rounded-2xl border border-garis bg-white p-4 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-semibold">{(LABEL_AKSI[a.aksi] ?? a.aksi)} · {(LABEL_TARGET[a.target_tabel] ?? a.target_tabel)}</h3>
                      <span className="shrink-0 text-xs tabular-nums text-tinta-redup">{WAKTU_AUDIT.format(new Date(a.created_at))}</span>
                    </div>
                    <p className="mt-1 text-xs text-tinta-redup">{a.aktor_nama}</p>
                  </article>
                ))
              )}
            </div>

            <Pagination
              halaman={halamanAudit}
              total={totalAudit}
              perHalaman={PER_HALAMAN_TINDAKAN}
              hrefHalaman={hrefHalamanAudit}
            />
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
