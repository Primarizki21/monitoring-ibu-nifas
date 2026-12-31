import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { bidanBerwenang } from "@/lib/data/kunjungan";
import { createAdminClient } from "@/lib/supabase/server";
import { galat } from "@/lib/http";
import { kunjunganSchema } from "@/lib/validasi";
import { waEmergency } from "@/lib/wa/template";
import { antrekanWaJadwalKontrol } from "@/lib/wa/jadwal";
import { prosesAntreanWa } from "@/lib/wa/worker";
import { dekripsi } from "@/lib/kripto";

// PRD 9.3 — simpan laporan kunjungan rumah. Status SLA & triase dihitung trigger database.
export async function POST(req: NextRequest) {
  const parsed = kunjunganSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return galat(422, "validation_error", "Data tidak valid.", { errors: z.flattenError(parsed.error).fieldErrors });
  }
  const { token_kunjungan, ...laporan } = parsed.data;
  const db = createAdminClient();

  const { data: d } = await db
    .from("tr_discharge")
    .select("id, nama_ibu, alamat_lengkap, no_whatsapp_ibu, puskesmas_id, bidan_kelurahan_id, token_expires_at, jadwal_kunjungan_ulang, faskes_kunjungan_ulang, rs_kunjungan_ulang_id, rs_asal_id")
    .eq("token_kunjungan", token_kunjungan)
    .maybeSingle();
  if (!d) return galat(404, "not_found", "Tautan kunjungan tidak ditemukan.");
  if (new Date(d.token_expires_at) < new Date() && !(await bidanBerwenang(token_kunjungan))) {
    return galat(410, "gone", "Tautan kunjungan sudah kadaluarsa (lebih dari 7 hari). Masuk sebagai bidan kelurahan untuk tetap melapor.");
  }
  const { data: jadwalSebelum } = await db
    .from("tr_jadwal_kontrol")
    .select("status, tanggal_kontrol")
    .eq("discharge_id", d.id);
  const aktifSebelum = (jadwalSebelum ?? []).find((j) => j.status === "AKTIF");
  const adaRiwayat = Boolean(jadwalSebelum?.length);
  const tanggalSebelum = aktifSebelum?.tanggal_kontrol ?? (adaRiwayat ? null : d.jadwal_kunjungan_ulang);
  const tanggalBaru = String(laporan.konfirmasi_jadwal_kontrol).slice(0, 10);
  const jadwalBerubah = tanggalSebelum ? tanggalBaru !== String(tanggalSebelum).slice(0, 10) : true;

  // Token hanya bisa dipakai submit sekali: discharge_id unik di tr_home_visit (PRD 7.3).
  const { error } = await db.from("tr_home_visit").insert({ discharge_id: d.id, ...laporan });
  if (error?.code === "23505") return galat(409, "conflict", "Laporan kunjungan untuk pasien ini sudah pernah dikirim.");
  if (error) {
    console.error("insert tr_home_visit", error);
    return galat(500, "internal_error", "Gagal menyimpan laporan kunjungan.");
  }

  const { data: hasil } = await db
    .from("tr_discharge")
    .select("status_kunjungan, status_kesehatan, is_emergency")
    .eq("id", d.id)
    .single();

  // WA darurat/koreksi jadwal diantrekan setelah respons dikirim; status sudah final dari trigger database.
  if (hasil?.is_emergency) after(() => antrekanDarurat(db, d).catch((e) => console.error("WA darurat", e)));
  if (jadwalBerubah) {
    after(() =>
      antrekanKoreksiJadwal(db, {
        id: d.id,
        nama_ibu: d.nama_ibu,
        no_whatsapp_ibu: d.no_whatsapp_ibu,
        puskesmas_id: d.puskesmas_id,
        bidan_kelurahan_id: d.bidan_kelurahan_id,
        faskes_kunjungan_ulang: d.faskes_kunjungan_ulang,
        rs_kunjungan_ulang_id: d.rs_kunjungan_ulang_id,
        rs_asal_id: d.rs_asal_id,
        tanggal: laporan.konfirmasi_jadwal_kontrol,
      }).catch((e) => console.error("WA koreksi jadwal", e)),
    );
  }

  return NextResponse.json({
    success: true,
    message: hasil?.is_emergency
      ? "Laporan kunjungan berhasil terekam. Sistem mendeteksi tanda bahaya nifas. Notifikasi darurat telah dipicu."
      : "Laporan kunjungan berhasil terekam.",
    data: {
      status_sla: hasil?.status_kunjungan,
      status_kesehatan: hasil?.status_kesehatan,
      is_emergency_triggered: Boolean(hasil?.is_emergency),
    },
  }, { headers: { "cache-control": "no-store" } });
}

type Db = ReturnType<typeof createAdminClient>;
type DischargeDarurat = { id: string; nama_ibu: string; alamat_lengkap: string; no_whatsapp_ibu: string; puskesmas_id: string; bidan_kelurahan_id: string | null };

async function antrekanKoreksiJadwal(
  db: Db,
  d: {
    id: string;
    nama_ibu: string;
    no_whatsapp_ibu: string;
    puskesmas_id: string;
    bidan_kelurahan_id: string | null;
    faskes_kunjungan_ulang: string;
    rs_kunjungan_ulang_id: string | null;
    rs_asal_id: string | null;
    tanggal: string;
  },
) {
  const { data: aktif } = await db
    .from("tr_jadwal_kontrol")
    .select("faskes_rs_id, faskes_puskesmas_id")
    .eq("discharge_id", d.id)
    .eq("status", "AKTIF")
    .maybeSingle();
  if (!aktif) return;
  const faskesRs = aktif.faskes_rs_id;
  const faskesPusk = aktif.faskes_puskesmas_id;
  const faskesId = faskesRs ?? faskesPusk;
  if (!faskesId) return;
  const waIbu = await dekripsi(db, d.no_whatsapp_ibu);
  await antrekanWaJadwalKontrol(db, {
    discharge_id: d.id,
    nama_ibu: d.nama_ibu,
    no_whatsapp_ibu: waIbu,
    puskesmas_id: d.puskesmas_id,
    bidan_kelurahan_id: d.bidan_kelurahan_id,
    tanggal: d.tanggal,
    faskes_jenis: faskesRs ? "RS" : "PUSKESMAS",
    faskes_id: faskesId,
  });
  await prosesAntreanWa();
}

async function antrekanDarurat(db: Db, d: DischargeDarurat) {
  const waIbu = await dekripsi(db, d.no_whatsapp_ibu);
  const { data: alert } = await db
    .from("tr_emergency_alert")
    .select("jenis_masalah, waktu_laporan")
    .eq("discharge_id", d.id)
    .order("waktu_laporan", { ascending: false })
    .limit(1)
    .single();
  const { data: nakes } = await db
    .from("users")
    .select("no_whatsapp, role")
    .eq("is_active", true)
    .or(`id.eq.${d.bidan_kelurahan_id ?? "00000000-0000-0000-0000-000000000000"},and(role.eq.KEPALA_PUSKESMAS,puskesmas_id.eq.${d.puskesmas_id}),and(role.eq.BIDAN_KOORDINATOR,puskesmas_id.eq.${d.puskesmas_id})`);

  const pesan = waEmergency({
    nama_ibu: d.nama_ibu,
    alamat_lengkap: d.alamat_lengkap,
    no_whatsapp: waIbu,
    deskripsi_gejala_bahaya: alert?.jenis_masalah ?? "-",
    timestamp_laporan: alert?.waktu_laporan ?? new Date().toISOString(),
  });
  const sekarang = new Date().toISOString();
  await db.from("log_notifikasi_wa").insert(
    (nakes ?? []).map((n) => ({
      discharge_id: d.id,
      nomor_tujuan: n.no_whatsapp,
      peran_penerima: n.role,
      template_id: "WA-EMERGENCY",
      prioritas: "URGENT",
      pesan_terkirim: pesan.teks,
      parameter_template: JSON.stringify(pesan.parameter),
      next_retry_at: sekarang,
    })),
  );
  await prosesAntreanWa();
}

