import Link from "next/link";
import { tautanWaIbu } from "@/lib/wa/tautan";
import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { ambilUpayaPasien } from "@/lib/data/upaya-kunjungan";
import {
  ambilRiwayatJadwal,
  LABEL_STATUS,
  LABEL_SUMBER,
  pilihJadwalAktif,
  riwayatUntukTampilan,
} from "@/lib/data/jadwal-kontrol";
import { ALASAN_GAGAL, ubahDataIbuSchema } from "@/lib/validasi";
import { antrekanPenugasan } from "@/lib/wa/penugasan";
import { prosesAntreanWa } from "@/lib/wa/worker";
import { revalidatePath } from "next/cache";
import { ArrowLeft, ChevronDown, ClipboardList, History, House, MessageCircle, Pencil, Siren, Stethoscope, Trash2, UserRoundCheck } from "lucide-react";
import { IlustrasiRumah } from "@/components/aset/ilustrasi";
import { Badge, labelStatus } from "@/components/badge";
import { Header } from "@/components/header";
import { SlaRing } from "@/components/sla-ring";
import { PilihCari } from "@/components/pilih-cari";
import { wajibLogin } from "@/lib/auth";
import { catatAkses } from "@/lib/akses";
import { dekripsiBanyak } from "@/lib/kripto";
import { formatTanggal, formatWaktu } from "@/lib/wa/template";
import { artiKodeMeta } from "@/lib/wa/meta";
import { AksiJadwalKontrol } from "./jadwal-kontrol-aksi";

// Status lanjutan yang dicatat nakes setelah kunjungan (PRD 3, Tahap 6).
const STATUS_LANJUTAN = ["SEHAT", "KOMPLIKASI", "TANDA_BAHAYA", "DIRAWAT_KEMBALI", "MENINGGAL"] as const;
const PERAN_NAKES = ["SUPERADMIN_DINKES", "KEPALA_PUSKESMAS", "BIDAN_KELURAHAN", "BIDAN_KOORDINATOR"];

async function ubahStatus(formData: FormData) {
  "use server";
  const status = String(formData.get("status_kesehatan"));
  if (!STATUS_LANJUTAN.includes(status as (typeof STATUS_LANJUTAN)[number])) return;
  const id = String(formData.get("id"));
  const db = await createClient();
  // RLS (discharge_update) memastikan hanya nakes di wilayahnya yang bisa mengubah.
  const { data, error } = await db
    .from("tr_discharge")
    .update({ status_kesehatan: status, is_emergency: status === "TANDA_BAHAYA" || status === "KOMPLIKASI" })
    .eq("id", id)
    .select("id");
  if (data?.length) {
    const { data: user } = await db.auth.getUser();
    await catatAkses(id, user.user?.id, "UBAH_STATUS");
  }
  revalidatePath(`/dashboard/pasien/${id}`);
  redirect(`/dashboard/pasien/${id}?pesan=${error || !data?.length ? "status-gagal" : "status-ok"}`);
}

async function selesaikanAlert(formData: FormData) {
  "use server";
  const id = String(formData.get("id"));
  const catatan = String(formData.get("catatan_tindakan") || "").trim();
  // Alert hanya boleh ditutup dengan catatan tindakan, agar audit maternal tahu apa yang dilakukan.
  if (catatan.length < 5) redirect(`/dashboard/pasien/${id}?pesan=alert-catatan`);
  const db = await createClient();
  const { data: user } = await db.auth.getUser();
  const { data, error } = await db
    .from("tr_emergency_alert")
    .update({ is_resolved: true, catatan_tindakan: catatan, resolved_at: new Date().toISOString(), resolved_by: user.user?.id })
    .eq("id", String(formData.get("alert_id")))
    .eq("is_resolved", false)
    .select("id");
  if (data?.length) await catatAkses(id, user.user?.id, "TUTUP_ALERT");
  revalidatePath(`/dashboard/pasien/${id}`);
  redirect(`/dashboard/pasien/${id}?pesan=${error || !data?.length ? "alert-gagal" : "alert-ok"}`);
}

async function ubahDataIbu(formData: FormData) {
  "use server";
  const id = String(formData.get("id"));
  const klinis: Record<string, string> = {};
  for (const k of ["diagnosis_sebelum_pulang", "diagnosis_perawatan", "rekomendasi_perawatan_rumah"]) {
    const v = String(formData.get(k) || "").trim();
    if (v) klinis[k] = v;
  }
  const parsed = ubahDataIbuSchema.safeParse({
    nama_ibu: String(formData.get("nama_ibu") || ""),
    nik: String(formData.get("nik") || ""),
    no_whatsapp_ibu: String(formData.get("no_whatsapp_ibu") || ""),
    alamat_lengkap: String(formData.get("alamat_lengkap") || ""),
    kelurahan_id: String(formData.get("kelurahan_id") || ""),
    alasan: String(formData.get("alasan") || ""),
    ...klinis,
  });
  if (!parsed.success) redirect(`/dashboard/pasien/${id}?pesan=edit-gagal`);
  const v = parsed.data;
  const { alasan, ...p_data } = v;
  const db = await createClient();
  const { data: hasil, error } = await db.rpc("ubah_data_ibu", { p_id: id, p_alasan: alasan, p_data });
  if (error || !hasil) {
    const pesan = error?.message?.includes("puskesmas lain") ? "edit-lintas" : "edit-gagal";
    redirect(`/dashboard/pasien/${id}?pesan=${pesan}`);
  }
  const r = hasil as { kelurahan_berubah: boolean; token_kunjungan: string; bidan_kelurahan_id: string | null; puskesmas_id: string; sudah_dikunjungi: boolean };
  if (r.kelurahan_berubah && !r.sudah_dikunjungi) {
    const admin = createAdminClient();
    const [{ data: baris }, { data: jadwalAktif }] = await Promise.all([
      admin.from("tr_discharge").select("rs_asal_id, puskesmas_asal_id, rs_kunjungan_ulang_id, deadline_sla, diagnosis_sebelum_pulang, diagnosis_perawatan, rekomendasi_perawatan_rumah, jadwal_kunjungan_ulang, faskes_kunjungan_ulang").eq("id", id).single(),
      admin
        .from("tr_jadwal_kontrol")
        .select("tanggal_kontrol, faskes_rs_id, faskes_puskesmas_id, rs:m_rumah_sakit!tr_jadwal_kontrol_faskes_rs_id_fkey(nama_rs), pusk:m_puskesmas!tr_jadwal_kontrol_faskes_puskesmas_id_fkey(nama_puskesmas)")
        .eq("discharge_id", id)
        .eq("status", "AKTIF")
        .maybeSingle(),
    ]);
    const jadwal = jadwalAktif as {
      tanggal_kontrol: string;
      faskes_rs_id: string | null;
      faskes_puskesmas_id: string | null;
      rs: { nama_rs: string } | null;
      pusk: { nama_puskesmas: string } | null;
    } | null;
    const [d1, d2, d3] = await dekripsiBanyak(admin, [baris?.diagnosis_sebelum_pulang ?? null, baris?.diagnosis_perawatan ?? null, baris?.rekomendasi_perawatan_rumah ?? null]);
    after(() =>
      antrekanPenugasan(admin, {
        id, token_kunjungan: r.token_kunjungan, deadline_sla: baris?.deadline_sla ?? "", puskesmas_id: r.puskesmas_id, bidan_kelurahan_id: r.bidan_kelurahan_id, rs_asal_id: baris?.rs_asal_id ?? null, puskesmas_asal_id: baris?.puskesmas_asal_id ?? null, rs_kunjungan_ulang_id: jadwal ? jadwal.faskes_rs_id : (baris?.rs_kunjungan_ulang_id ?? null),
        nama_ibu: v.nama_ibu, nik: v.nik, alamat_lengkap: v.alamat_lengkap, no_whatsapp_ibu: v.no_whatsapp_ibu,
        diagnosis_sebelum_pulang: d1, diagnosis_perawatan: d2, rekomendasi_perawatan_rumah: d3,
        jadwal_kunjungan_ulang: jadwal?.tanggal_kontrol ?? baris?.jadwal_kunjungan_ulang ?? "-",
        faskes_kunjungan_ulang: jadwal ? (jadwal.faskes_rs_id ? "RS" : "PUSKESMAS") : (baris?.faskes_kunjungan_ulang ?? "-"),
        nama_faskes_tujuan: jadwal ? (jadwal.rs?.nama_rs ?? jadwal.pusk?.nama_puskesmas ?? "-") : (baris?.jadwal_kunjungan_ulang ? undefined : "-"),
      }).then(() => prosesAntreanWa()).catch((e) => console.error("antrean penugasan WA", e)),
    );
  }
  revalidatePath(`/dashboard/pasien/${id}`);
  redirect(`/dashboard/pasien/${id}?pesan=edit-ok`);
}

async function hapusPasien(formData: FormData) {
  "use server";
  const id = String(formData.get("id"));
  const alasan = String(formData.get("alasan") || "").trim();
  if (alasan.length < 5) redirect(`/dashboard/pasien/${id}?pesan=hapus-gagal`);
  const { error } = await (await createClient()).rpc("hapus_pasien", { p_id: id, p_alasan: alasan });
  revalidatePath(`/dashboard/pasien/${id}`);
  redirect(`/dashboard/pasien/${id}?pesan=${error ? "hapus-gagal" : "hapus-ok"}`);
}

async function pulihkanPasien(formData: FormData) {
  "use server";
  const id = String(formData.get("id"));
  const { error } = await (await createClient()).rpc("pulihkan_pasien", { p_id: id });
  revalidatePath(`/dashboard/pasien/${id}`);
  redirect(`/dashboard/pasien/${id}?pesan=${error ? "pulih-gagal" : "pulih-ok"}`);
}

async function hapusPermanen(formData: FormData) {
  "use server";
  const id = String(formData.get("id"));
  const alasan = String(formData.get("alasan") || "").trim();
  if (String(formData.get("konfirmasi") || "") !== "HAPUS" || alasan.length < 5) redirect(`/dashboard/pasien/${id}?pesan=hard-gagal`);
  const { error } = await (await createClient()).rpc("hapus_permanen_pasien", { p_id: id, p_alasan: alasan });
  if (error) redirect(`/dashboard/pasien/${id}?pesan=hard-gagal`);
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

const PESAN: Record<string, { teks: string; ok: boolean }> = {
  "status-ok": { teks: "Kondisi ibu tersimpan.", ok: true },
  "status-gagal": { teks: "Kondisi ibu gagal disimpan. Pastikan Anda berwenang atas pasien ini, lalu coba lagi.", ok: false },
  "alert-ok": { teks: "Peringatan ditandai sudah ditangani.", ok: true },
  "alert-gagal": { teks: "Peringatan gagal ditutup. Mungkin sudah ditutup petugas lain; muat ulang halaman.", ok: false },
  "edit-ok": { teks: "Data ibu tersimpan.", ok: true },
  "jadwal-ok": { teks: "Jadwal kontrol berikutnya tersimpan. WhatsApp sedang dikirim ke ibu.", ok: true },
  "jadwal-koreksi-ok": { teks: "Koreksi jadwal tersimpan. WhatsApp koreksi sedang dikirim ke ibu.", ok: true },
  "jadwal-tutup-ok": { teks: "Jadwal kontrol berikutnya ditutup. Tidak ada WhatsApp yang dikirim.", ok: true },
  "jadwal-gagal": { teks: "Jadwal kontrol gagal disimpan. Pastikan tanggal setelah hari ini, faskes dikenal, dan Anda berwenang.", ok: false },
  "edit-lintas": { teks: "Pindah kelurahan ke puskesmas lain hanya dapat dilakukan Superadmin Dinkes.", ok: false },
  "edit-gagal": { teks: "Perubahan ditolak. Pastikan Anda berwenang atas pasien ini dan alasan terisi, lalu coba lagi.", ok: false },
  "hapus-ok": { teks: "Data ibu dihapus dari daftar tampil.", ok: true },
  "hapus-gagal": { teks: "Data ibu gagal dihapus. Pastikan Anda berwenang, lalu coba lagi.", ok: false },
  "pulih-ok": { teks: "Data ibu dipulihkan.", ok: true },
  "pulih-gagal": { teks: "Data ibu gagal dipulihkan.", ok: false },
  "hard-gagal": { teks: "Hapus permanen gagal. Hanya Superadmin dan hanya untuk data yang sudah dihapus nonaktif.", ok: false },
};

// Petunjuk saat batas 48 jam sudah lewat dan belum ada laporan kunjungan.
const LANGKAH_LEWAT_BATAS: Record<string, string> = {
  BIDAN_KELURAHAN: "Batas 48 jam sudah lewat. Segera kunjungi ibu di rumah, lalu isi laporan kunjungannya.",
  BIDAN_RS: "Batas 48 jam sudah lewat dan bidan puskesmas belum melaporkan kunjungan. Hubungi ibu untuk menanyakan kondisinya dan mengingatkan jadwal kontrol.",
};
const LANGKAH_LEWAT_BATAS_PENGAWAS = "Batas 48 jam sudah lewat. Hubungi bidan kelurahan agar ibu segera dikunjungi dan laporannya diisi.";

// Petunjuk saat bidan sudah datang tetapi belum bertemu ibu.
const LANGKAH_BELUM_BERTEMU: Record<string, string> = {
  BIDAN_KELURAHAN: "Ibu belum berhasil ditemui. Hubungi ibu untuk membuat janji, lalu ulangi kunjungan.",
  BIDAN_RS: "Bidan sudah datang tetapi belum bertemu ibu. Hubungi ibu, lalu sampaikan alamat yang benar ke puskesmas.",
};
const LANGKAH_BELUM_BERTEMU_PENGAWAS = "Bidan sudah datang tetapi belum bertemu ibu. Pastikan alamat dan nomornya benar, lalu atur kunjungan ulang.";

type StatusWa = { template_id: string; peran_penerima: string; status_pengiriman: string; kode_error: string | null; jumlah_percobaan: number; created_at: string };

const NAMA_TEMPLATE: Record<string, string> = {
  "WA-ASSIGN-01": "Penugasan kunjungan",
  "WA-EDU-PASIEN": "Edukasi ibu",
  "WA-REMIND-24H": "Pengingat 24 jam",
  "WA-ALERT-48H": "Eskalasi 48 jam",
  "WA-EMERGENCY": "Peringatan darurat",
  "WA-PASIEN-GAGAL": "Nomor ibu bermasalah",
};
const NAMA_PENERIMA: Record<string, string> = { IBU_NIFAS: "Ibu", BIDAN_KELURAHAN: "Bidan kelurahan", BIDAN_KOORDINATOR: "Bidan koordinator", KEPALA_PUSKESMAS: "Kepala Puskesmas" };
const STATUS_WA: Record<string, { label: string; kelas: string }> = {
  QUEUED: { label: "Dalam antrean", kelas: "text-tinta-redup" },
  SENT: { label: "Terkirim", kelas: "text-info" },
  DELIVERED: { label: "Diterima", kelas: "text-aman" },
  READ: { label: "Dibaca", kelas: "text-aman" },
  FAILED: { label: "Gagal", kelas: "text-bahaya font-bold" },
};

type Alert = { id: string; jenis_masalah: string; waktu_laporan: string; is_resolved: boolean; catatan_tindakan: string | null; resolved_at: string | null; penangan: { nama_lengkap: string } | null };
type RiwayatKoreksi = {
  id: number;
  waktu: string;
  aktor: string;
  aktor_role: string;
  alasan: string | null;
  setelah_kunjungan: boolean | null;
  kelurahan_lama: string | null;
  kelurahan_lama_nama: string | null;
  puskesmas_lama: string | null;
  puskesmas_lama_nama: string | null;
  kelurahan_baru: string | null;
  kelurahan_baru_nama: string | null;
  puskesmas_baru: string | null;
  puskesmas_baru_nama: string | null;
  lengkap: boolean;
};
const NAMA_PERAN: Record<string, string> = {
  SUPERADMIN_DINKES: "Superadmin Dinkes",
  KEPALA_PUSKESMAS: "Kepala Puskesmas",
  BIDAN_KOORDINATOR: "Bidan Koordinator",
  BIDAN_KELURAHAN: "Bidan Kelurahan",
  BIDAN_RS: "Bidan RS",
};

export default async function DetailPasien({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pesan?: string }>;
}) {
  const [{ id }, { pesan }] = await Promise.all([params, searchParams]);
  const info = pesan ? PESAN[pesan] : undefined;
  const db = await createClient();

  const [profil, { data: d }, { data: daftarKelurahan }, { data: daftarPuskesmas }, { data: daftarRs }] = await Promise.all([
    wajibLogin(),
    db
    .from("tr_discharge")
    .select(
      `*, kelurahan:m_kelurahan(nama_kelurahan, kecamatan), puskesmas:m_puskesmas!tr_discharge_puskesmas_id_fkey(nama_puskesmas),
       rs:m_rumah_sakit!tr_discharge_rs_asal_id_fkey(nama_rs), pusk_asal:m_puskesmas!tr_discharge_puskesmas_asal_id_fkey(nama_puskesmas),
       rs_tujuan:m_rumah_sakit!tr_discharge_rs_kunjungan_ulang_id_fkey(nama_rs),
       penginput:users!tr_discharge_bidan_rs_id_fkey(nama_lengkap, role),
       laporan:tr_home_visit(*, pelaksana:users!tr_home_visit_bidan_pelaksana_id_fkey(nama_lengkap)),
       alerts:tr_emergency_alert(id, jenis_masalah, waktu_laporan, is_resolved, catatan_tindakan, resolved_at, penangan:users!tr_emergency_alert_resolved_by_fkey(nama_lengkap))`,
    )
    .eq("id", id)
    .maybeSingle(),
    db.from("m_kelurahan").select("id, nama_kelurahan, kecamatan, puskesmas_id").eq("aktif", true).order("nama_kelurahan"),
    db.from("m_puskesmas").select("id, nama_puskesmas"),
    db.from("m_rumah_sakit").select("id, nama_rs").order("nama_rs"),
  ]);
  const namaPuskesmas = new Map((daftarPuskesmas ?? []).map((p) => [p.id, p.nama_puskesmas]));
  if (!d) notFound();
  const kelurahanPilihan = (daftarKelurahan ?? []).filter(
    (k) => profil.role === "SUPERADMIN_DINKES" || k.puskesmas_id === d.puskesmas_id || k.id === d.kelurahan_id,
  );
  after(() => catatAkses(d.id, profil.id, "LIHAT"));

  const laporan = d.laporan as Record<string, string | number | boolean | null> | null;
  const alerts = ((d.alerts ?? []) as Alert[]).sort((a, b) => Number(a.is_resolved) - Number(b.is_resolved));
  const nakes =
    PERAN_NAKES.includes(profil.role) &&
    (profil.role === "BIDAN_KELURAHAN" || profil.role === "SUPERADMIN_DINKES" || d.puskesmas_id === profil.puskesmas_id);
  const dihapus = !!d.dihapus_pada;
  const bolehKelola =
    profil.role === "SUPERADMIN_DINKES" ||
    ((profil.role === "KEPALA_PUSKESMAS" || profil.role === "BIDAN_KOORDINATOR") && profil.puskesmas_id === d.puskesmas_id);
  const bolehKlinis = profil.role === "SUPERADMIN_DINKES" || (!laporan && (profil.id === d.bidan_rs_id || (profil.role === "KEPALA_PUSKESMAS" && d.penginput?.role === "BIDAN_KOORDINATOR")));
  const sudahDikunjungi = !!laporan;
  const kelurahanTerkunci = sudahDikunjungi && profil.role !== "SUPERADMIN_DINKES";
  const [{ data: dataWa }, { data: dataRiwayat }, riwayatJadwal, [nik, waIbu, diagnosisSebelum, diagnosisPerawatan, rekomendasi, catatan, anamnesis, pemeriksaan, tatalaksana], upaya] = await Promise.all([
    db.rpc("status_wa_pasien", { p_discharge: d.id }),
    db.rpc("riwayat_koreksi_pasien", { p_id: d.id }),
    ambilRiwayatJadwal(db, d.id),
    dekripsiBanyak(db, [
      d.nik,
      d.no_whatsapp_ibu,
      d.diagnosis_sebelum_pulang,
      d.diagnosis_perawatan,
      d.rekomendasi_perawatan_rumah,
      laporan?.catatan_kebidanan ? String(laporan.catatan_kebidanan) : null,
      laporan?.hasil_anamnesis ? String(laporan.hasil_anamnesis) : null,
      laporan?.hasil_pemeriksaan ? String(laporan.hasil_pemeriksaan) : null,
      laporan?.tata_laksana ? String(laporan.tata_laksana) : null,
    ]),
    ambilUpayaPasien(db, d.id),
  ]);
  const riwayatWa = dataWa as StatusWa[] | null;
  const riwayatKoreksi = (Array.isArray(dataRiwayat) ? dataRiwayat : []) as RiwayatKoreksi[];
  const legacyJadwal = {
    jadwal_kunjungan_ulang: d.jadwal_kunjungan_ulang,
    faskes_kunjungan_ulang: d.faskes_kunjungan_ulang,
    rs_kunjungan_ulang_id: d.rs_kunjungan_ulang_id,
    rs_asal_id: d.rs_asal_id,
    puskesmas_id: d.puskesmas_id,
    rs_tujuan: d.rs_tujuan,
    rs: d.rs,
    puskesmas: d.puskesmas,
  };
  const jadwalAktif = pilihJadwalAktif(riwayatJadwal, legacyJadwal);
  const riwayatJadwalTampil = riwayatUntukTampilan(riwayatJadwal, legacyJadwal);
  const opsiFaskes = [
    ...((daftarRs ?? []) as { id: string; nama_rs: string }[]).map((r) => ({
      value: `RS:${r.id}`,
      label: r.nama_rs,
      hint: "Rumah sakit",
    })),
    ...((daftarPuskesmas ?? []) as { id: string; nama_puskesmas: string }[]).map((p) => ({
      value: `PUSKESMAS:${p.id}`,
      label: p.nama_puskesmas,
      hint: "Puskesmas",
    })),
  ].sort((a, b) => a.label.localeCompare(b.label, "id"));
  const faskesPetugas =
    profil.role === "BIDAN_RS" && profil.rumah_sakit_id
      ? `RS:${profil.rumah_sakit_id}`
      : (profil.role === "BIDAN_KOORDINATOR" || profil.role === "KEPALA_PUSKESMAS") && profil.puskesmas_id
        ? `PUSKESMAS:${profil.puskesmas_id}`
        : "";
  const defaultFaskes = jadwalAktif ? `${jadwalAktif.faskes_jenis}:${jadwalAktif.faskes_id}` : faskesPetugas;
  const bolehCatatJadwal = !dihapus && (profil.role === "BIDAN_RS" || profil.role === "BIDAN_KOORDINATOR");
  const bolehKoreksiJadwal =
    !dihapus && !!jadwalAktif && ["BIDAN_RS", "BIDAN_KOORDINATOR", "KEPALA_PUSKESMAS", "SUPERADMIN_DINKES"].includes(profil.role);
  const belumDikunjungi = d.status_kunjungan === "PENDING" || d.status_kunjungan === "NOT_VISITED";
  const lewatBatas = new Date(d.deadline_sla) < new Date();

  return (
    <>
      <Header profil={profil} aktif="dashboard" />
      <main id="isi" className="mx-auto max-w-5xl space-y-5 px-4 pb-28 pt-6 sm:pb-12">
        <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-selat hover:text-selat-tua">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke dashboard
        </Link>

        {info && (
          <p role={info.ok ? "status" : "alert"} className={`rounded-2xl px-4 py-3 text-sm font-semibold ${info.ok ? "bg-aman-50 text-aman" : "bg-bahaya-50 text-bahaya"}`}>
            {info.teks}
          </p>
        )}

        {dihapus && (
          <section role="alert" className="rounded-2xl bg-bahaya-50 px-4 py-3 text-sm font-semibold text-bahaya">
            Data ibu ini sudah dihapus dari daftar tampil{d.alasan_dihapus ? `: ${d.alasan_dihapus}` : ""} pada {formatWaktu(d.dihapus_pada)}.
          </section>
        )}

        {alerts.length > 0 && (
          <section className="space-y-2">
            {alerts.map((a) =>
              a.is_resolved ? (
                <div key={a.id} className="flex items-start gap-3 rounded-2xl bg-aman-50 p-4 text-sm text-tinta">
                  <UserRoundCheck className="mt-0.5 size-5 shrink-0 text-aman" aria-hidden="true" />
                  <p>
                    <span className="font-semibold">{a.jenis_masalah}</span> sudah ditangani {a.resolved_at && formatWaktu(a.resolved_at)}
                    {a.penangan && ` oleh ${a.penangan.nama_lengkap}`}
                    {a.catatan_tindakan && <span className="block text-tinta-redup">{a.catatan_tindakan}</span>}
                  </p>
                </div>
              ) : (
                <div key={a.id} role="alert" className="rounded-[var(--radius-kaca)] bg-bahaya p-5 text-white sm:p-6">
                  <div className="flex items-start gap-3">
                    <Siren className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-lg font-bold">{a.jenis_masalah}</p>
                      <p className="text-sm text-white/80">Dilaporkan {formatWaktu(a.waktu_laporan)}</p>
                    </div>
                  </div>
                  {nakes && (
                    <form action={selesaikanAlert} className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="alert_id" value={a.id} />
                      <label className="sr-only" htmlFor={`tindakan-${a.id}`}>
                        Tindakan yang dilakukan
                      </label>
                      <input id={`tindakan-${a.id}`} name="catatan_tindakan" required minLength={5} placeholder="Tindakan yang dilakukan, mis. dirujuk ke IGD RSUD Dr. Soetomo" className="input flex-1 text-sm text-tinta" />
                      <button className="inline-flex min-h-11 items-center justify-center rounded-xl bg-white px-4 text-sm font-bold text-bahaya transition-colors hover:bg-bahaya-50">Tandai sudah ditangani</button>
                    </form>
                  )}
                </div>
              ),
            )}
          </section>
        )}

        <section className="panel rounded-[var(--radius-kaca)] p-5 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <SlaRing waktuKrs={d.waktu_krs} deadline={d.deadline_sla} statusKunjungan={d.status_kunjungan} durasiJam={laporan?.durasi_jam_sejak_krs as number | undefined} />
            <div className="min-w-0 flex-1">
              <h1 className="text-3xl font-extrabold tracking-tight text-tinta">{d.nama_ibu}</h1>
              <p className="text-sm tabular-nums text-tinta-redup">NIK {nik}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge status={d.status_kesehatan} />
                <Badge status={d.status_kunjungan} />
                {d.is_readmission && <span className="rounded-full bg-info-50 px-2.5 py-1 text-xs font-semibold text-info ring-1 ring-inset ring-info/25">Perawatan berulang</span>}
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              {profil.role === "BIDAN_KELURAHAN" && belumDikunjungi && (
                <Link href={`/visit/${d.token_kunjungan}`} className="btn-primary">
                  <ClipboardList className="size-4" aria-hidden="true" />
                  Isi laporan kunjungan
                </Link>
              )}
              <a href={tautanWaIbu(waIbu, d.nama_ibu)} className={profil.role === "BIDAN_KELURAHAN" && belumDikunjungi ? "btn-secondary" : "btn-primary"}>
                <MessageCircle className="size-4" aria-hidden="true" />
                Hubungi ibu lewat WhatsApp
              </a>
              <span className="text-sm tabular-nums text-tinta-redup">{waIbu}</span>
            </div>
          </div>
          <p className="mt-5 flex items-center gap-2 rounded-2xl bg-kapas px-4 py-3 text-sm font-semibold text-tinta">
            <span className={`size-2.5 shrink-0 rounded-full ${alerts.some((a) => !a.is_resolved) ? "bg-bahaya" : belumDikunjungi ? "bg-kunyit" : "bg-aman"}`} aria-hidden="true" />
            {alerts.some((a) => !a.is_resolved)
              ? "Langkah berikutnya: tangani tanda bahaya di atas, lalu catat tindakannya."
              : belumDikunjungi
                ? upaya.length
                  ? (LANGKAH_BELUM_BERTEMU[profil.role] ?? LANGKAH_BELUM_BERTEMU_PENGAWAS)
                  : lewatBatas
                    ? (LANGKAH_LEWAT_BATAS[profil.role] ?? LANGKAH_LEWAT_BATAS_PENGAWAS)
                    : profil.role === "BIDAN_KELURAHAN"
                      ? "Langkah berikutnya: kunjungi ibu di rumah sebelum batas 48 jam habis."
                      : "Langkah berikutnya: pastikan kunjungan rumah dilakukan sebelum batas 48 jam habis."
                : jadwalAktif
                  ? `Kunjungan rumah selesai. Pantau sampai kontrol ulang ${formatTanggal(jadwalAktif.tanggal_kontrol)}.`
                  : "Kunjungan rumah selesai. Tidak ada jadwal kontrol berikutnya."}
          </p>
          <Linimasa
            krs={d.waktu_krs}
            deadline={d.deadline_sla}
            kunjungan={laporan ? String(laporan.waktu_kunjungan) : null}
            kontrol={jadwalAktif?.tanggal_kontrol ?? null}
          />
        </section>

        <section className="panel rounded-[var(--radius-kaca)] p-5 sm:p-7" aria-labelledby="judul-kontrol-berikutnya">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 id="judul-kontrol-berikutnya" className="text-lg font-extrabold text-tinta">Kontrol berikutnya</h2>
              <p className="text-sm text-tinta-redup">Jadwal aktif dan riwayat perubahan.</p>
            </div>
            {(bolehCatatJadwal || bolehKoreksiJadwal) && (
              <AksiJadwalKontrol
                id={d.id}
                punyaAktif={!!jadwalAktif}
                defaultTanggal={jadwalAktif?.tanggal_kontrol ?? ""}
                defaultFaskes={defaultFaskes}
                opsiFaskes={opsiFaskes}
                bolehCatat={bolehCatatJadwal}
                bolehKoreksi={bolehKoreksiJadwal}
              />
            )}
          </div>

          {jadwalAktif ? (
            <div className="mt-5 rounded-2xl bg-selat-50 p-4 sm:p-5">
              <p className="text-xs font-bold text-selat-tua">Jadwal aktif</p>
              <p className="mt-1 text-2xl font-extrabold tracking-tight text-tinta">{formatTanggal(jadwalAktif.tanggal_kontrol)}</p>
              <p className="text-base font-medium text-tinta">di {jadwalAktif.faskes_nama}</p>
              <p className="mt-1 text-xs text-tinta-redup">
                {jadwalAktif.legacy
                  ? "Jadwal dari data lama sebelum riwayat jadwal tersedia."
                  : `${LABEL_SUMBER[jadwalAktif.sumber]}${jadwalAktif.petugas ? `, ${jadwalAktif.petugas.nama_lengkap}` : ""}, ${formatWaktu(jadwalAktif.dibuat_pada)}`}
              </p>
            </div>
          ) : (
            <p className="mt-5 rounded-2xl bg-kapas px-4 py-3 text-sm font-semibold text-tinta">Tidak ada jadwal kontrol berikutnya.</p>
          )}

          <div className="mt-5">
            <h3 className="text-sm font-bold text-tinta">Riwayat jadwal</h3>
            {riwayatJadwalTampil.length ? (
              <ul className="mt-2 divide-y divide-garis text-sm">
                {riwayatJadwalTampil.map((j, i) => (
                  <li key={j.id ?? `legacy-${i}`} className="py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-tinta">
                          {j.status === "DITUTUP" ? "Jadwal kontrol berikutnya ditutup" : `${formatTanggal(j.tanggal_kontrol ?? "")} · ${j.faskes_nama}`}
                        </p>
                        <p className="text-xs text-tinta-redup">
                          {LABEL_SUMBER[j.sumber]}
                          {j.petugas ? ` · ${j.petugas.nama_lengkap}` : ""}
                          {j.dibuat_pada ? ` · ${formatWaktu(j.dibuat_pada)}` : ""}
                          {j.legacy ? " · data lama" : ""}
                        </p>
                        {j.alasan_koreksi && <p className="mt-1 text-xs text-tinta-redup">Alasan koreksi: {j.alasan_koreksi}</p>}
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${j.status === "AKTIF" ? "bg-aman-50 text-aman" : "bg-kapas text-tinta-redup"}`}>
                        {LABEL_STATUS[j.status]}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-tinta-redup">Belum ada riwayat jadwal kontrol.</p>
            )}
          </div>
          <p className="mt-4 text-xs text-tinta-redup">
            Jadwal terbaru menjadi jadwal aktif. Ganti faskes hanya jika ibu dirujuk atau memilih faskes lain. Data lama tanpa riwayat memakai jadwal dari kolom sebelumnya sampai ada jadwal baru.
          </p>
        </section>

        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel ikon={<ClipboardList className="size-4.5" />} judul="Laporan kunjungan rumah" buka>
            {laporan ? (
              <>
                <Item label="Waktu kunjungan">
                  {formatWaktu(String(laporan.waktu_kunjungan))}, {Number(laporan.durasi_jam_sejak_krs).toFixed(1).replace(".", ",")} jam setelah pulang
                </Item>
                <Item label="Suhu tubuh">{String(laporan.suhu_tubuh).replace(".", ",")} °C</Item>
                <Item label="Tanda bahaya">
                  {[
                    laporan.perdarahan_abnormal && "Perdarahan banyak",
                    laporan.nyeri_perut_hebat && "Nyeri perut hebat",
                    laporan.luka_berbau_infeksi && "Luka berbau/infeksi",
                    laporan.pusing_muntah_lemas && "Pusing/muntah/lemas",
                  ]
                    .filter(Boolean)
                    .join(", ") || "Tidak ditemukan"}
                </Item>
                <Item label="Hasil">{laporan.status_hasil === "BAIK" ? "Baik" : "Ada masalah"}</Item>
                {anamnesis && <Item label="Hasil anamnesis">{anamnesis}</Item>}
                {pemeriksaan && <Item label="Hasil pemeriksaan">{pemeriksaan}</Item>}
                {tatalaksana && <Item label="Tata laksana">{tatalaksana}</Item>}
                {catatan && <Item label="Catatan lain">{catatan}</Item>}
              </>
            ) : (
              <div className="py-2 text-center">
                <IlustrasiRumah className="mx-auto w-40" />
                <p className="mt-1 text-sm text-tinta-redup">{belumDikunjungi ? "Bidan belum mengirim laporan kunjungan." : "Belum ada laporan."}</p>
              </div>
            )}
            {upaya.length > 0 && (
              <div className="border-t border-garis pt-3">
                <dt className="text-xs text-tinta-redup">Kunjungan yang belum bertemu ibu</dt>
                {upaya.map((u) => (
                  <dd key={u.id} className="mt-2">
                    <span className="font-medium text-tinta">{ALASAN_GAGAL[u.alasan]}</span>
                    {u.catatan && <span className="block text-tinta">{u.catatan}</span>}
                    <span className="block text-xs text-tinta-redup">
                      {formatWaktu(u.created_at)}
                      {u.pelapor ? `, ${u.pelapor.nama_lengkap}` : !u.pelapor_id && ", lewat tautan WhatsApp"}
                    </span>
                  </dd>
                ))}
              </div>
            )}
          </Panel>

          {riwayatKoreksi.length > 0 && (
            <Panel
              ikon={<History className="size-4.5" />}
              judul="Riwayat kunjungan & wilayah"
              buka
              lencana={
                <span className="rounded-full bg-waspada-50 px-2.5 py-1 text-xs font-semibold text-waspada ring-1 ring-inset ring-waspada/30">
                  Dikoreksi
                </span>
              }
            >
              <RiwayatKunjungan
                riwayat={riwayatKoreksi}
                laporan={laporan}
                statusKunjungan={d.status_kunjungan}
                kelurahanSaatIni={d.kelurahan?.nama_kelurahan ?? null}
                puskesmasSaatIni={d.puskesmas?.nama_puskesmas ?? null}
              />
            </Panel>
          )}

          <Panel ikon={<Stethoscope className="size-4.5" />} judul="Kondisi ibu" buka>
            {nakes ? (
              <form action={ubahStatus} className="space-y-2 pt-1">
                <input type="hidden" name="id" value={d.id} />
                <label htmlFor="status_kesehatan" className="block text-xs text-tinta-redup">
                  Perbarui kondisi ibu bila dirawat inap ulang atau untuk audit maternal (AMP)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select id="status_kesehatan" name="status_kesehatan" defaultValue={d.status_kesehatan} className="input">
                    {STATUS_LANJUTAN.map((s) => (
                      <option key={s} value={s}>
                        {labelStatus(s)}
                      </option>
                    ))}
                  </select>
                  <button className="btn-primary shrink-0">Simpan kondisi</button>
                </div>
              </form>
            ) : (
              <Item label="Kondisi saat ini">{labelStatus(d.status_kesehatan)}</Item>
            )}
          </Panel>

          <Panel ikon={<House className="size-4.5" />} judul="Alamat & pendamping">
            <Item label="Alamat">
              {d.alamat_lengkap}, Kel. {d.kelurahan?.nama_kelurahan}, Kec. {d.kelurahan?.kecamatan}
            </Item>
            <Item label="Puskesmas pembina">{d.puskesmas?.nama_puskesmas}</Item>
            <Item label="Bidan penanggung jawab">{d.bidan ? `${d.bidan.nama_lengkap}, ${d.bidan.no_whatsapp}` : "Belum ada bidan kelurahan aktif di puskesmas ini"}</Item>
          </Panel>

          <Panel
            ikon={<MessageCircle className="size-4.5" />}
            judul={`Pesan WhatsApp${riwayatWa?.some((w) => w.status_pengiriman === "FAILED") ? " (ada yang gagal)" : ""}`}
            buka={riwayatWa?.some((w) => w.status_pengiriman === "FAILED")}
          >
            {riwayatWa?.length ? (
              <ul className="divide-y divide-garis text-sm">
                {riwayatWa.map((w, i) => (
                  <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                    <span>
                      <span className="font-semibold">{NAMA_TEMPLATE[w.template_id] ?? w.template_id}</span>
                      <span className="text-tinta-redup"> ke {NAMA_PENERIMA[w.peran_penerima] ?? w.peran_penerima}, {formatWaktu(w.created_at)}</span>
                    </span>
                    <span className={STATUS_WA[w.status_pengiriman]?.kelas}>
                      {STATUS_WA[w.status_pengiriman]?.label ?? w.status_pengiriman}
                      {w.status_pengiriman === "FAILED" && w.kode_error
                        ? ` (kode ${w.kode_error}${artiKodeMeta(w.kode_error) ? `: ${artiKodeMeta(w.kode_error)}` : ""})`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-tinta-redup">Belum ada pesan WhatsApp untuk pasien ini.</p>
            )}
            {riwayatWa?.some((w) => w.status_pengiriman === "FAILED" && w.peran_penerima !== "IBU_NIFAS") && (
              <p className="mt-2 text-sm text-bahaya">Pesan ke petugas gagal. Hubungi Bidan Kelurahan, Kepala Puskesmas, atau Bidan Koordinator secara langsung agar tugas ini tidak terlewat.</p>
            )}
          </Panel>

          <Panel ikon={<Stethoscope className="size-4.5" />} judul={`Dari ${d.rs?.nama_rs ?? d.pusk_asal?.nama_puskesmas ?? "faskes asal"}`}>
            <Item label="Pulang">{formatWaktu(d.waktu_krs)}</Item>
            <Item label="Diagnosis sebelum pulang">{diagnosisSebelum}</Item>
            <Item label="Diagnosis perawatan">{diagnosisPerawatan}</Item>
            <Item label="Anjuran perawatan di rumah">{rekomendasi}</Item>
          </Panel>

          {bolehKelola && !dihapus && (
            <Panel ikon={<Pencil className="size-4.5" />} judul="Ubah data ibu" buka>
              <form action={ubahDataIbu} className="space-y-3">
                <input type="hidden" name="id" value={d.id} />
                <div>
                  <label htmlFor="edit-nama" className="block text-xs text-tinta-redup">Nama ibu</label>
                  <input id="edit-nama" name="nama_ibu" required defaultValue={d.nama_ibu} className="input" />
                </div>
                <div>
                  <label htmlFor="edit-nik" className="block text-xs text-tinta-redup">NIK</label>
                  <input id="edit-nik" name="nik" required defaultValue={nik} className="input" />
                </div>
                <div>
                  <label htmlFor="edit-wa" className="block text-xs text-tinta-redup">Nomor WhatsApp ibu</label>
                  <input id="edit-wa" name="no_whatsapp_ibu" required defaultValue={waIbu} className="input" />
                </div>
                <div>
                  <label htmlFor="edit-alamat" className="block text-xs text-tinta-redup">Alamat lengkap</label>
                  <input id="edit-alamat" name="alamat_lengkap" required defaultValue={d.alamat_lengkap} className="input" />
                </div>
                <div>
                  <label htmlFor="edit-kelurahan" className="block text-xs text-tinta-redup">Kelurahan (sesuai KTP/KK)</label>
                  <PilihCari
                    name="kelurahan_id"
                    defaultValue={d.kelurahan_id}
                    disabled={kelurahanTerkunci}
                    options={kelurahanPilihan.map((k) => ({
                      value: k.id,
                      label: k.nama_kelurahan,
                      hint: `Kec. ${k.kecamatan} · ${namaPuskesmas.get(k.puskesmas_id) ?? "-"}`,
                    }))}
                    placeholder="Cari kelurahan…"
                    panelStatis
                    ariaLabel="Kelurahan"
                  />
                  <p className="mt-1 text-xs text-tinta-redup">
                    Pilih kelurahan administratif, bukan nama jalan/kampung. Mengubah kelurahan memindahkan pasien ke puskesmas dan bidan kelurahan baru.
                    {sudahDikunjungi && profil.role === "SUPERADMIN_DINKES" && " Pasien sudah dikunjungi: laporan kunjungan dan token tidak diubah, dan WA penugasan tidak dikirim ulang."}
                    {profil.role !== "SUPERADMIN_DINKES" && " Pindah ke kelurahan puskesmas lain hanya melalui Superadmin Dinkes."}
                  </p>
                  {kelurahanTerkunci && <p className="mt-1 text-xs text-tinta-redup">Kelurahan terkunci setelah laporan kunjungan masuk. Hanya Superadmin Dinkes yang dapat mengoreksi.</p>}
                </div>
                {bolehKlinis ? (
                  <>
                    <div>
                      <label htmlFor="edit-diag-sebelum" className="block text-xs text-tinta-redup">Diagnosis sebelum pulang</label>
                      <textarea id="edit-diag-sebelum" name="diagnosis_sebelum_pulang" defaultValue={diagnosisSebelum} rows={2} className="input" />
                    </div>
                    <div>
                      <label htmlFor="edit-diag-rawat" className="block text-xs text-tinta-redup">Diagnosis perawatan</label>
                      <textarea id="edit-diag-rawat" name="diagnosis_perawatan" defaultValue={diagnosisPerawatan} rows={2} className="input" />
                    </div>
                    <div>
                      <label htmlFor="edit-rekomendasi" className="block text-xs text-tinta-redup">Rekomendasi perawatan di rumah</label>
                      <textarea id="edit-rekomendasi" name="rekomendasi_perawatan_rumah" defaultValue={rekomendasi} rows={2} className="input" />
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-tinta-redup">Field klinis hanya dapat dikoreksi penginput sebelum laporan kunjungan masuk.</p>
                )}
                <div>
                  <label htmlFor="edit-alasan" className="block text-xs text-tinta-redup">Alasan perubahan</label>
                  <input id="edit-alasan" name="alasan" required minLength={5} placeholder="Mis. salah tulis nama dari berkas RS" className="input" />
                </div>
                <button className="btn-primary">Simpan perubahan</button>
              </form>
            </Panel>
          )}

          {((bolehKelola && !dihapus) || (profil.role === "SUPERADMIN_DINKES" && dihapus)) && (
            <Panel ikon={<Trash2 className="size-4.5" />} judul="Hapus data ibu">
              {bolehKelola && !dihapus && (
                <form action={hapusPasien} className="space-y-2">
                  <input type="hidden" name="id" value={d.id} />
                  <p className="text-sm text-tinta-redup">Data hilang dari daftar tampil dan laporan, tetapi masih dapat dipulihkan Superadmin.</p>
                  <label htmlFor="hapus-alasan" className="block text-xs text-tinta-redup">Alasan penghapusan</label>
                  <input id="hapus-alasan" name="alasan" required minLength={5} placeholder="Mis. pasien dobel dengan data lain" className="input" />
                  <button className="btn-primary bg-bahaya">Hapus dari daftar tampil</button>
                </form>
              )}
              {profil.role === "SUPERADMIN_DINKES" && dihapus && (
                <div className="space-y-4">
                  <form action={pulihkanPasien} className="space-y-2">
                    <input type="hidden" name="id" value={d.id} />
                    <button className="btn-primary">Pulihkan data</button>
                  </form>
                  <form action={hapusPermanen} className="space-y-2 border-t border-garis pt-3">
                    <input type="hidden" name="id" value={d.id} />
                    <p className="text-sm text-bahaya">Hapus permanen tidak dapat dibatalkan.</p>
                    <label htmlFor="hard-alasan" className="block text-xs text-tinta-redup">Alasan hapus permanen</label>
                    <input id="hard-alasan" name="alasan" required minLength={5} className="input" />
                    <label htmlFor="hard-konfirmasi" className="block text-xs text-tinta-redup">Konfirmasi</label>
                    <input id="hard-konfirmasi" name="konfirmasi" required placeholder="Ketik HAPUS" className="input" />
                    <button className="btn-primary bg-bahaya">Hapus permanen</button>
                  </form>
                </div>
              )}
            </Panel>
          )}
        </div>
      </main>
    </>
  );
}

// Lipat agar halaman tidak memusingkan: yang penting terbuka, sisanya satu ketukan.
function Panel({ ikon, judul, buka, lencana, children }: { ikon: React.ReactNode; judul: string; buka?: boolean; lencana?: React.ReactNode; children: React.ReactNode }) {
  return (
    <details open={buka} className="group panel rounded-[var(--radius-kaca)]">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2.5 rounded-[var(--radius-kaca)] p-5 text-lg font-bold text-tinta sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 place-items-center rounded-lg bg-selat-50 text-selat" aria-hidden="true">
          {ikon}
        </span>
        <span className="flex-1">{judul}</span>
        {lencana}
        <ChevronDown className="size-5 text-tinta-redup transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <dl className="space-y-3 px-5 pb-5 text-sm sm:px-6 sm:pb-6">{children}</dl>
    </details>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-tinta-redup">{label}</dt>
      <dd className="font-medium text-tinta">{children}</dd>
    </div>
  );
}

function RiwayatKunjungan({
  riwayat,
  laporan,
  statusKunjungan,
  kelurahanSaatIni,
  puskesmasSaatIni,
}: {
  riwayat: RiwayatKoreksi[];
  laporan: Record<string, string | number | boolean | null> | null;
  statusKunjungan: string;
  kelurahanSaatIni: string | null;
  puskesmasSaatIni: string | null;
}) {
  const waktuKunjungan = laporan?.waktu_kunjungan ? String(laporan.waktu_kunjungan) : null;
  const koreksiSetelahKunjungan = riwayat.find(
    (k) =>
      k.setelah_kunjungan === true ||
      (k.setelah_kunjungan === null && !!waktuKunjungan && new Date(k.waktu).getTime() >= new Date(waktuKunjungan).getTime()),
  );
  const adaKoreksiSetelahKunjungan = !!koreksiSetelahKunjungan;
  const wilayahKunjungan = koreksiSetelahKunjungan
    ? {
        kelurahan: koreksiSetelahKunjungan.kelurahan_lama_nama,
        puskesmas: koreksiSetelahKunjungan.puskesmas_lama_nama,
        lengkap: koreksiSetelahKunjungan.lengkap && !!koreksiSetelahKunjungan.kelurahan_lama_nama && !!koreksiSetelahKunjungan.puskesmas_lama_nama,
      }
    : { kelurahan: kelurahanSaatIni, puskesmas: puskesmasSaatIni, lengkap: !!kelurahanSaatIni && !!puskesmasSaatIni };

  const pelaksana = (laporan as { pelaksana?: { nama_lengkap: string } | null } | null)?.pelaksana?.nama_lengkap ?? "Bidan pelaksana tidak tercatat";
  const durasi =
    laporan?.durasi_jam_sejak_krs != null && Number.isFinite(Number(laporan.durasi_jam_sejak_krs))
      ? `${Number(laporan.durasi_jam_sejak_krs).toFixed(1).replace(".", ",")} jam setelah pulang`
      : null;
  const statusTepatWaktu =
    statusKunjungan === "VISITED_ON_TIME"
      ? { label: "Tepat waktu (≤ 48 jam)", kelas: "bg-aman-50 text-aman ring-aman/25" }
      : statusKunjungan === "VISITED_LATE"
        ? { label: "Terlambat (> 48 jam)", kelas: "bg-waspada-50 text-waspada ring-waspada/30" }
        : { label: labelStatus(statusKunjungan), kelas: "bg-white text-tinta-redup ring-garis" };

  const peristiwa = [
    ...(waktuKunjungan ? [{ jenis: "kunjungan" as const, waktu: waktuKunjungan, data: null as RiwayatKoreksi | null }] : []),
    ...riwayat.map((k) => ({ jenis: "koreksi" as const, waktu: k.waktu, data: k })),
  ].sort((a, b) => new Date(a.waktu).getTime() - new Date(b.waktu).getTime());

  return (
    <>
      <ol className="space-y-4">
        {peristiwa.map((p, i) => (
          <li key={p.jenis === "kunjungan" ? "kunjungan" : `koreksi-${p.data!.id}`} className="relative flex gap-3">
            {i < peristiwa.length - 1 && <span className="absolute left-[7px] top-5 h-[calc(100%+0.25rem)] w-0.5 bg-garis" aria-hidden="true" />}
            <span
              className={`relative z-10 mt-1 block size-4 shrink-0 rounded-full border-[3px] ${
                p.jenis === "kunjungan" ? "border-selat bg-selat" : "border-kunyit bg-kunyit"
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs tabular-nums text-tinta-redup">{formatWaktu(p.waktu)}</p>
              {p.jenis === "kunjungan" ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-tinta">Kunjungan rumah selesai</p>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusTepatWaktu.kelas}`}>
                      {statusTepatWaktu.label}
                    </span>
                  </div>
                  <p className="text-sm text-tinta">{pelaksana}</p>
                  <p className="text-sm text-tinta-redup">
                    {wilayahKunjungan.lengkap
                      ? `Kel. ${wilayahKunjungan.kelurahan} · ${wilayahKunjungan.puskesmas}`
                      : "Wilayah saat kunjungan tidak tercatat di audit lama."}
                  </p>
                  {durasi && <p className="text-xs text-tinta-redup">{durasi}</p>}
                </>
              ) : (
                <>
                  <p className="font-semibold text-tinta">Koreksi wilayah oleh {p.data!.aktor}</p>
                  <p className="text-xs text-tinta-redup">{NAMA_PERAN[p.data!.aktor_role] ?? p.data!.aktor_role}</p>
                  {p.data!.lengkap && p.data!.kelurahan_lama_nama && p.data!.kelurahan_baru_nama ? (
                    <>
                      <p className="text-sm text-tinta">
                        Kel. {p.data!.kelurahan_lama_nama} → Kel. {p.data!.kelurahan_baru_nama}
                      </p>
                      <p className="text-sm text-tinta">
                        {p.data!.puskesmas_lama_nama ?? "-"} → {p.data!.puskesmas_baru_nama ?? "-"}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-tinta-redup">Wilayah sebelumnya tidak tercatat di audit lama.</p>
                  )}
                  {p.data!.alasan && (
                    <p className="text-sm text-tinta-redup">
                      <span className="font-semibold text-tinta">Alasan:</span> {p.data!.alasan}
                    </p>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
      <p className="rounded-2xl bg-selat-50 px-4 py-3 text-xs font-semibold text-selat-tua">
        {adaKoreksiSetelahKunjungan
          ? "Laporan kunjungan dan token dipertahankan. WA penugasan tidak dikirim ulang setelah koreksi."
          : "Koreksi dilakukan sebelum kunjungan. Pasien dipindahkan ke wilayah baru untuk penugasan kunjungan."}
      </p>
    </>
  );
}

// Perjalanan ibu setelah pulang: titik yang sudah lewat terisi, batas 48 jam berwarna fajar.
function Linimasa({ krs, deadline, kunjungan, kontrol }: { krs: string; deadline: string; kunjungan: string | null; kontrol: string | null }) {
  const titik = [
    { label: "Pulang dari RS", waktu: formatWaktu(krs), selesai: true },
    { label: "Batas kunjungan 48 jam", waktu: formatWaktu(deadline), selesai: !!kunjungan || new Date(deadline) < new Date(), waktuSla: true },
    { label: "Kunjungan rumah", waktu: kunjungan ? formatWaktu(kunjungan) : "Belum", selesai: !!kunjungan },
    { label: "Kontrol ulang", waktu: kontrol ? formatTanggal(kontrol) : "Tidak ada jadwal", selesai: kontrol ? new Date(kontrol) < new Date() : false },
  ];
  return (
    <ol className="mt-6 grid gap-4 border-t border-garis pt-5 sm:grid-cols-4 sm:gap-2" aria-label="Perjalanan ibu setelah pulang">
      {titik.map((t, i) => (
        <li key={t.label} className="relative flex gap-3 sm:block">
          {i < titik.length - 1 && <span className="absolute left-[7px] top-5 h-full w-0.5 bg-garis sm:left-5 sm:top-[7px] sm:h-0.5 sm:w-full" aria-hidden="true" />}
          <span
            className={`relative z-10 mt-0.5 block size-4 shrink-0 rounded-full border-[3px] ${t.selesai ? (t.waktuSla ? "border-kunyit bg-kunyit" : "border-selat bg-selat") : "border-garis bg-white"}`}
            aria-hidden="true"
          />
          <span className="block sm:mt-2.5">
            <span className="block text-sm font-semibold text-tinta">{t.label}</span>
            <span className="block text-sm tabular-nums text-tinta-redup" suppressHydrationWarning>{t.waktu}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
