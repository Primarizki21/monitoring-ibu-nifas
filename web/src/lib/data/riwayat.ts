// Tipe dan agregasi halaman Riwayat aktivitas bidan. Murni (tanpa Supabase)
// agar bisa dipakai server component dan diuji terpisah.

export type StatusKunjungan = "PENDING" | "VISITED_ON_TIME" | "VISITED_LATE" | "NOT_VISITED";

export const OPSI_STATUS_KUNJUNGAN: { nilai: StatusKunjungan; label: string }[] = [
  { nilai: "PENDING", label: "Menunggu kunjungan" },
  { nilai: "VISITED_ON_TIME", label: "Dikunjungi ≤ 48 jam" },
  { nilai: "VISITED_LATE", label: "Dikunjungi > 48 jam" },
  { nilai: "NOT_VISITED", label: "Tidak dikunjungi" },
];

export type StatusKesehatan = "SEHAT" | "KOMPLIKASI" | "TANDA_BAHAYA" | "DIRAWAT_KEMBALI" | "MENINGGAL";

export const OPSI_STATUS_KESEHATAN: { nilai: StatusKesehatan; label: string }[] = [
  { nilai: "SEHAT", label: "Sehat" },
  { nilai: "KOMPLIKASI", label: "Komplikasi" },
  { nilai: "TANDA_BAHAYA", label: "Tanda bahaya" },
  { nilai: "DIRAWAT_KEMBALI", label: "Dirawat kembali" },
  { nilai: "MENINGGAL", label: "Meninggal" },
];

export const URUTAN_BIDAN = ["perhatian", "nama", "ditugaskan", "terlambat", "tepat"] as const;
export type UrutanBidan = (typeof URUTAN_BIDAN)[number];

export const OPSI_URUTAN_BIDAN: { nilai: UrutanBidan; label: string }[] = [
  { nilai: "perhatian", label: "Perlu perhatian" },
  { nilai: "nama", label: "Nama bidan" },
  { nilai: "ditugaskan", label: "Ditugaskan terbanyak" },
  { nilai: "terlambat", label: "Terlambat terbanyak" },
  { nilai: "tepat", label: "Tepat waktu tertinggi" },
];

export const LABEL_STATUS_KUNJUNGAN: Record<StatusKunjungan, string> = {
  PENDING: "Menunggu kunjungan",
  VISITED_ON_TIME: "Dikunjungi ≤ 48 jam",
  VISITED_LATE: "Dikunjungi > 48 jam",
  NOT_VISITED: "Tidak dikunjungi",
};

export const LABEL_STATUS_KESEHATAN: Record<StatusKesehatan, string> = {
  SEHAT: "Sehat",
  KOMPLIKASI: "Komplikasi",
  TANDA_BAHAYA: "Tanda bahaya",
  DIRAWAT_KEMBALI: "Dirawat kembali",
  MENINGGAL: "Meninggal",
};

export type BarisRiwayat = {
  id: string;
  nama_ibu: string;
  waktu_krs: string;
  deadline_sla: string;
  status_kunjungan: string;
  status_kesehatan: string;
  bidan_kelurahan_id: string | null;
  bidan: { nama_lengkap: string } | null;
  kelurahan: { nama_kelurahan: string } | null;
  laporan: {
    waktu_kunjungan: string;
    durasi_jam_sejak_krs: number | null;
    perdarahan_abnormal: boolean;
    nyeri_perut_hebat: boolean;
    luka_berbau_infeksi: boolean;
    pusing_muntah_lemas: boolean;
  } | null;
};

export type RingkasanBidan = {
  kunci: string;
  bidanId: string | null;
  nama: string;
  total: number;
  tepat: number;
  terlambat: number;
  menunggu: number;
  tidak: number;
  bahaya: number;
  selesai: number;
  persenTepat: number | null;
  rataRespons: number | null;
};

// Durasi respons (KRS -> kunjungan) dalam jam. Utamakan kolom tersimpan,
// fallback ke selisih waktu bila laporan lama belum mengisi durasi.
export function durasiResponsJam(r: BarisRiwayat): number | null {
  if (!r.laporan) return null;
  if (r.laporan.durasi_jam_sejak_krs != null) {
    const n = Number(r.laporan.durasi_jam_sejak_krs);
    return Number.isFinite(n) ? n : null;
  }
  const selisih = (Date.parse(r.laporan.waktu_kunjungan) - Date.parse(r.waktu_krs)) / 3_600_000;
  return Number.isFinite(selisih) ? selisih : null;
}

export function ringkasBidan(rows: BarisRiwayat[], kunci: string, bidanId: string | null, nama: string): RingkasanBidan {
  let tepat = 0;
  let terlambat = 0;
  let menunggu = 0;
  let tidak = 0;
  let bahaya = 0;
  let jumlahRespons = 0;
  let totalRespons = 0;
  for (const r of rows) {
    if (r.status_kunjungan === "VISITED_ON_TIME") tepat++;
    else if (r.status_kunjungan === "VISITED_LATE") terlambat++;
    else if (r.status_kunjungan === "PENDING") menunggu++;
    else if (r.status_kunjungan === "NOT_VISITED") tidak++;
    if (r.status_kesehatan === "TANDA_BAHAYA") bahaya++;
    const durasi = durasiResponsJam(r);
    if (durasi != null && durasi >= 0) {
      jumlahRespons++;
      totalRespons += durasi;
    }
  }
  const selesai = tepat + terlambat;
  return {
    kunci,
    bidanId,
    nama,
    total: rows.length,
    tepat,
    terlambat,
    menunggu,
    tidak,
    bahaya,
    selesai,
    persenTepat: selesai ? Math.round((tepat / selesai) * 100) : null,
    rataRespons: jumlahRespons ? totalRespons / jumlahRespons : null,
  };
}

export function kelompokkanBidan(rows: BarisRiwayat[]): RingkasanBidan[] {
  const perBidan = new Map<string, BarisRiwayat[]>();
  for (const r of rows) {
    const kunci = r.bidan_kelurahan_id ?? `tanpa-bidan:${r.bidan?.nama_lengkap ?? "Belum ada bidan"}`;
    const daftar = perBidan.get(kunci) ?? [];
    daftar.push(r);
    perBidan.set(kunci, daftar);
  }
  return [...perBidan.entries()].map(([kunci, daftar]) =>
    ringkasBidan(
      daftar,
      kunci,
      daftar[0].bidan_kelurahan_id,
      daftar[0].bidan?.nama_lengkap ?? "Belum ada bidan",
    ),
  );
}

export function urutkanBidan(daftar: RingkasanBidan[], urutan: UrutanBidan): RingkasanBidan[] {
  const hasil = [...daftar];
  const nama = (a: RingkasanBidan, b: RingkasanBidan) => a.nama.localeCompare(b.nama, "id");
  if (urutan === "nama") return hasil.sort(nama);
  if (urutan === "ditugaskan") return hasil.sort((a, b) => b.total - a.total || nama(a, b));
  if (urutan === "terlambat") return hasil.sort((a, b) => b.terlambat - a.terlambat || b.tidak - a.tidak || nama(a, b));
  if (urutan === "tepat") {
    return hasil.sort((a, b) => {
      if (a.persenTepat == null && b.persenTepat == null) return nama(a, b);
      if (a.persenTepat == null) return 1;
      if (b.persenTepat == null) return -1;
      return b.persenTepat - a.persenTepat || b.selesai - a.selesai || nama(a, b);
    });
  }
  return hasil.sort(
    (a, b) => b.tidak - a.tidak || b.terlambat - a.terlambat || b.bahaya - a.bahaya || b.total - a.total || nama(a, b),
  );
}

export function ringkasTotal(rows: BarisRiwayat[]): RingkasanBidan {
  return ringkasBidan(rows, "total", null, "Total");
}
