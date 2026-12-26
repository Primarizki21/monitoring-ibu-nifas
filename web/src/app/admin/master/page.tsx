import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Header } from "@/components/header";
import { TabelMaster } from "@/components/admin/tabel-master";
import type { ActionState } from "@/components/admin/modal-form";
import { catatAudit } from "@/lib/audit";
import { wajibLogin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { adminKelurahanSchema, adminPuskesmasSchema, adminRsSchema, UUID } from "@/lib/validasi";

export const metadata = { title: "Kelola master faskes — SI-NIFA" };

type Puskesmas = { id: string; nama_puskesmas: string; kecamatan: string; no_telp_operasional: string | null };
type Rs = { id: string; nama_rs: string; tipe_rs: string | null; kecamatan: string | null; alamat_rs: string | null };
type Kelurahan = { id: string; nama_kelurahan: string; kecamatan: string; puskesmas_id: string };

function teks(formData: FormData, kunci: string) {
  const nilai = String(formData.get(kunci) ?? "").trim();
  return nilai || undefined;
}

async function pastikanDinkes() {
  const profil = await wajibLogin();
  if (profil.role !== "SUPERADMIN_DINKES") redirect("/dashboard");
  return profil;
}

function idSah(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  return UUID.test(id) ? id : null;
}

async function ubahPuskesmas(_prev: ActionState, formData: FormData): Promise<ActionState> {
  "use server";
  const profil = await pastikanDinkes();
  const id = idSah(formData);
  if (!id) return { error: "ID data tidak valid." };
  const hasil = adminPuskesmasSchema.safeParse({
    nama_puskesmas: teks(formData, "nama_puskesmas"),
    kecamatan: teks(formData, "kecamatan"),
    no_telp_operasional: teks(formData, "no_telp_operasional"),
  });
  if (!hasil.success) return { error: hasil.error.issues[0]?.message ?? "Data Puskesmas tidak valid." };

  const db = await createClient();
  const { error } = await db
    .from("m_puskesmas")
    .update({ ...hasil.data, no_telp_operasional: hasil.data.no_telp_operasional ?? null })
    .eq("id", id);
  if (error) return { error: error.message };
  await catatAudit(profil, "ubah", "m_puskesmas", id, { nama_puskesmas: hasil.data.nama_puskesmas, kecamatan: hasil.data.kecamatan });
  revalidateTag("master_data");
  revalidatePath("/admin");
  revalidatePath("/admin/master");
  return { ok: true, pesan: "Puskesmas diperbarui." };
}

async function ubahRs(_prev: ActionState, formData: FormData): Promise<ActionState> {
  "use server";
  const profil = await pastikanDinkes();
  const id = idSah(formData);
  if (!id) return { error: "ID data tidak valid." };
  const hasil = adminRsSchema.safeParse({
    nama_rs: teks(formData, "nama_rs"),
    tipe_rs: teks(formData, "tipe_rs"),
    kecamatan: teks(formData, "kecamatan"),
    alamat_rs: teks(formData, "alamat_rs"),
  });
  if (!hasil.success) return { error: hasil.error.issues[0]?.message ?? "Data RS tidak valid." };

  const db = await createClient();
  const { error } = await db
    .from("m_rumah_sakit")
    .update({
      ...hasil.data,
      tipe_rs: hasil.data.tipe_rs ?? null,
      kecamatan: hasil.data.kecamatan ?? null,
      alamat_rs: hasil.data.alamat_rs ?? null,
    })
    .eq("id", id);
  if (error) return { error: error.message };
  await catatAudit(profil, "ubah", "m_rumah_sakit", id, { nama_rs: hasil.data.nama_rs });
  revalidateTag("master_data");
  revalidatePath("/admin");
  revalidatePath("/admin/master");
  return { ok: true, pesan: "Rumah sakit diperbarui." };
}

async function ubahKelurahan(_prev: ActionState, formData: FormData): Promise<ActionState> {
  "use server";
  const profil = await pastikanDinkes();
  const id = idSah(formData);
  if (!id) return { error: "ID data tidak valid." };
  const hasil = adminKelurahanSchema.safeParse({
    puskesmas_id: teks(formData, "puskesmas_id"),
    nama_kelurahan: teks(formData, "nama_kelurahan"),
    kecamatan: teks(formData, "kecamatan"),
  });
  if (!hasil.success) return { error: hasil.error.issues[0]?.message ?? "Data kelurahan tidak valid." };

  const db = await createClient();
  const { data: lama, error: bacaError } = await db
    .from("m_kelurahan")
    .select("puskesmas_id")
    .eq("id", id)
    .maybeSingle<{ puskesmas_id: string }>();
  if (bacaError) return { error: bacaError.message };
  if (!lama) return { error: "Kelurahan tidak ditemukan." };

  if (lama.puskesmas_id !== hasil.data.puskesmas_id) {
    const { count, error: hitungError } = await db
      .from("tr_discharge")
      .select("id", { count: "exact", head: true })
      .eq("kelurahan_id", id);
    if (hitungError) return { error: hitungError.message };
    if ((count ?? 0) > 0) {
      return { error: "Kelurahan sudah dipakai data pasien. Puskesmas pembina tidak dapat diubah langsung; gunakan migrasi backfill." };
    }
  }

  const { error } = await db.from("m_kelurahan").update(hasil.data).eq("id", id);
  if (error) {
    const pesan = error.message.includes("Kelurahan sudah dipakai data pasien")
      ? "Kelurahan sudah dipakai data pasien. Puskesmas pembina tidak dapat diubah langsung; gunakan migrasi backfill."
      : error.message;
    return { error: pesan };
  }
  await catatAudit(profil, "ubah", "m_kelurahan", id, { nama_kelurahan: hasil.data.nama_kelurahan });
  revalidateTag("master_data");
  revalidatePath("/admin");
  revalidatePath("/admin/master");
  return { ok: true, pesan: "Kelurahan diperbarui." };
}

export default async function MasterPage() {
  const profil = await pastikanDinkes();
  const db = await createClient();
  const [pkm, rs, kel] = await Promise.all([
    db.from("m_puskesmas").select("id, nama_puskesmas, kecamatan, no_telp_operasional").order("nama_puskesmas").returns<Puskesmas[]>(),
    db.from("m_rumah_sakit").select("id, nama_rs, tipe_rs, kecamatan, alamat_rs").order("nama_rs").returns<Rs[]>(),
    db.from("m_kelurahan").select("id, nama_kelurahan, kecamatan, puskesmas_id").order("nama_kelurahan").returns<Kelurahan[]>(),
  ]);

  return (
    <>
      <Header profil={profil} aktif="admin" />
      <main className="mx-auto max-w-6xl space-y-4 px-3 pb-12 pt-6 sm:px-4">
        <Link href="/admin" className="inline-flex items-center gap-1.5 px-1 text-sm font-medium text-selat hover:text-selat-tua">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke master &amp; akun
        </Link>

        <header className="px-1">
          <p className="text-sm font-medium text-selat-muda">Dinas Kesehatan Kota Surabaya</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-selat-tua">Kelola master faskes</h1>
          <p className="mt-1 max-w-[70ch] text-sm text-tinta-redup">Ubah nama, wilayah, kontak, dan puskesmas pembina. Perubahan langsung dipakai form KRS dan filter dashboard.</p>
        </header>

        <TabelMaster
          puskesmas={pkm.data ?? []}
          rumahSakit={rs.data ?? []}
          kelurahan={kel.data ?? []}
          aksiUbahPuskesmas={ubahPuskesmas}
          aksiUbahRs={ubahRs}
          aksiUbahKelurahan={ubahKelurahan}
        />

        <p className="flex items-start gap-2 px-1 text-xs text-tinta-redup">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Hanya Superadmin Dinkes yang dapat mengubah master faskes. Data yang sudah dipakai pasien tidak dihapus dari halaman ini.
        </p>
      </main>
    </>
  );
}
