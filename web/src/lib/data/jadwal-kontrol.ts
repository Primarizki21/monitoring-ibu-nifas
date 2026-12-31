import type { SupabaseClient } from "@supabase/supabase-js";

export type JenisFaskes = "RS" | "PUSKESMAS";
export type SumberJadwal = "KRS" | "KUNJUNGAN_RUMAH" | "POLI" | "KOREKSI" | "PENUTUPAN";
export type StatusJadwal = "AKTIF" | "DIGANTI" | "DITUTUP";

export type PetugasJadwal = { nama_lengkap: string; role: string };

export type RiwayatJadwal = {
  id: string | null;
  tanggal_kontrol: string | null;
  faskes_jenis: JenisFaskes | null;
  faskes_id: string | null;
  faskes_nama: string;
  sumber: SumberJadwal;
  status: StatusJadwal;
  alasan_koreksi: string | null;
  dibuat_pada: string;
  petugas: PetugasJadwal | null;
  legacy?: boolean;
};

export type JadwalAktif = RiwayatJadwal & {
  status: "AKTIF";
  tanggal_kontrol: string;
  faskes_jenis: JenisFaskes;
  faskes_id: string;
};

type BarisJadwal = {
  id: string;
  discharge_id: string;
  tanggal_kontrol: string | null;
  faskes_rs_id: string | null;
  faskes_puskesmas_id: string | null;
  sumber: SumberJadwal;
  status: StatusJadwal;
  alasan_koreksi: string | null;
  dibuat_pada: string;
  petugas: PetugasJadwal | PetugasJadwal[] | null;
  rs: { nama_rs: string } | { nama_rs: string }[] | null;
  pusk: { nama_puskesmas: string } | { nama_puskesmas: string }[] | null;
};

const KOLOM_JADWAL =
  "id, discharge_id, tanggal_kontrol, faskes_rs_id, faskes_puskesmas_id, sumber, status, alasan_koreksi, dibuat_pada, petugas:users!tr_jadwal_kontrol_petugas_id_fkey(nama_lengkap, role), rs:m_rumah_sakit!tr_jadwal_kontrol_faskes_rs_id_fkey(nama_rs), pusk:m_puskesmas!tr_jadwal_kontrol_faskes_puskesmas_id_fkey(nama_puskesmas)";

const satu = <T>(nilai: T | T[] | null): T | null => (Array.isArray(nilai) ? (nilai[0] ?? null) : nilai);

function petakanJadwal(r: BarisJadwal): RiwayatJadwal {
  const rs = satu(r.rs);
  const pusk = satu(r.pusk);
  return {
    id: r.id,
    tanggal_kontrol: r.tanggal_kontrol,
    faskes_jenis: r.faskes_rs_id ? "RS" : r.faskes_puskesmas_id ? "PUSKESMAS" : null,
    faskes_id: r.faskes_rs_id ?? r.faskes_puskesmas_id ?? null,
    faskes_nama: rs?.nama_rs ?? pusk?.nama_puskesmas ?? "-",
    sumber: r.sumber,
    status: r.status,
    alasan_koreksi: r.alasan_koreksi,
    dibuat_pada: r.dibuat_pada,
    petugas: satu(r.petugas),
  };
}

export async function ambilRiwayatJadwal(db: SupabaseClient, dischargeId: string): Promise<RiwayatJadwal[]> {
  const { data, error } = await db
    .from("tr_jadwal_kontrol")
    .select(KOLOM_JADWAL)
    .eq("discharge_id", dischargeId)
    .order("dibuat_pada", { ascending: false })
    .order("id", { ascending: false })
    .returns<BarisJadwal[]>();
  if (error) throw error;
  return (data ?? []).map(petakanJadwal);
}

export type JadwalBanyak = {
  aktif: Map<string, JadwalAktif>;
  berriwayat: Set<string>;
};

export async function ambilJadwalBanyak(db: SupabaseClient, dischargeIds: string[]): Promise<JadwalBanyak> {
  const aktif = new Map<string, JadwalAktif>();
  const berriwayat = new Set<string>();
  if (!dischargeIds.length) return { aktif, berriwayat };
  const { data, error } = await db
    .from("tr_jadwal_kontrol")
    .select(KOLOM_JADWAL)
    .in("discharge_id", dischargeIds)
    .returns<BarisJadwal[]>();
  if (error) throw error;
  for (const r of data ?? []) {
    berriwayat.add(r.discharge_id);
    const j = petakanJadwal(r);
    if (j.status === "AKTIF" && j.tanggal_kontrol && j.faskes_jenis && j.faskes_id) {
      aktif.set(r.discharge_id, j as JadwalAktif);
    }
  }
  return { aktif, berriwayat };
}

export type DataLegacyJadwal = {
  jadwal_kunjungan_ulang: string | null;
  faskes_kunjungan_ulang: string | null;
  rs_kunjungan_ulang_id?: string | null;
  rs_asal_id?: string | null;
  puskesmas_id?: string | null;
  rs_tujuan?: { nama_rs: string } | null;
  rs?: { nama_rs: string } | null;
  puskesmas?: { nama_puskesmas: string } | null;
};

export function jadwalDariLegacy(d: DataLegacyJadwal): JadwalAktif | null {
  if (!d.jadwal_kunjungan_ulang) return null;
  if (d.faskes_kunjungan_ulang === "RS") {
    const id = d.rs_kunjungan_ulang_id ?? d.rs_asal_id ?? null;
    if (!id) return null;
    return {
      id: null,
      tanggal_kontrol: String(d.jadwal_kunjungan_ulang).slice(0, 10),
      faskes_jenis: "RS",
      faskes_id: id,
      faskes_nama: d.rs_tujuan?.nama_rs ?? d.rs?.nama_rs ?? "Rumah sakit",
      sumber: "KRS",
      status: "AKTIF",
      alasan_koreksi: null,
      dibuat_pada: "",
      petugas: null,
      legacy: true,
    };
  }
  const id = d.puskesmas_id ?? null;
  if (!id) return null;
  return {
    id: null,
    tanggal_kontrol: String(d.jadwal_kunjungan_ulang).slice(0, 10),
    faskes_jenis: "PUSKESMAS",
    faskes_id: id,
    faskes_nama: d.puskesmas?.nama_puskesmas ?? "Puskesmas",
    sumber: "KRS",
    status: "AKTIF",
    alasan_koreksi: null,
    dibuat_pada: "",
    petugas: null,
    legacy: true,
  };
}

export function pilihJadwalAktif(riwayat: RiwayatJadwal[], legacy: DataLegacyJadwal): JadwalAktif | null {
  if (riwayat.length) {
    const aktif = riwayat.find((j) => j.status === "AKTIF");
    return aktif && aktif.tanggal_kontrol && aktif.faskes_jenis && aktif.faskes_id ? (aktif as JadwalAktif) : null;
  }
  return jadwalDariLegacy(legacy);
}

export function riwayatUntukTampilan(riwayat: RiwayatJadwal[], legacy: DataLegacyJadwal): RiwayatJadwal[] {
  if (riwayat.length) return riwayat;
  const fallback = jadwalDariLegacy(legacy);
  return fallback ? [fallback] : [];
}

export const LABEL_SUMBER: Record<SumberJadwal, string> = {
  KRS: "KRS",
  KUNJUNGAN_RUMAH: "Kunjungan rumah",
  POLI: "Poli",
  KOREKSI: "Koreksi",
  PENUTUPAN: "Penutupan jadwal",
};

export const LABEL_STATUS: Record<StatusJadwal, string> = {
  AKTIF: "Aktif",
  DIGANTI: "Diganti",
  DITUTUP: "Ditutup",
};

export type FaskesSaya = { jenis: JenisFaskes; id: string } | null;

export function faskesSayaDariProfil(
  profil: { role: string; rumah_sakit_id: string | null; puskesmas_id: string | null; kelurahan_id: string | null },
  puskesmasKelurahan: string | null | undefined,
): FaskesSaya {
  if (profil.role === "BIDAN_RS") return profil.rumah_sakit_id ? { jenis: "RS", id: profil.rumah_sakit_id } : null;
  if (profil.role === "BIDAN_KOORDINATOR" || profil.role === "KEPALA_PUSKESMAS") {
    return profil.puskesmas_id ? { jenis: "PUSKESMAS", id: profil.puskesmas_id } : null;
  }
  if (profil.role === "BIDAN_KELURAHAN") {
    return puskesmasKelurahan ? { jenis: "PUSKESMAS", id: puskesmasKelurahan } : null;
  }
  return null;
}

export function faskesAsalPasien(d: {
  rs_asal_id?: string | null;
  puskesmas_asal_id?: string | null;
  puskesmas_id?: string | null;
}): { jenis: JenisFaskes; id: string } | null {
  if (d.rs_asal_id) return { jenis: "RS", id: d.rs_asal_id };
  const id = d.puskesmas_asal_id ?? d.puskesmas_id ?? null;
  return id ? { jenis: "PUSKESMAS", id } : null;
}

export function kontrolDiFaskesIni(
  p: {
    rs_asal_id?: string | null;
    puskesmas_asal_id?: string | null;
    puskesmas_id?: string | null;
    jadwal_kontrol?: Pick<JadwalAktif, "faskes_jenis" | "faskes_id"> | null;
  },
  faskesSaya: FaskesSaya,
): boolean {
  if (!faskesSaya || !p.jadwal_kontrol) return false;
  const asal = faskesAsalPasien(p);
  if (!asal) return false;
  if (asal.jenis === faskesSaya.jenis && asal.id === faskesSaya.id) return false;
  return p.jadwal_kontrol.faskes_jenis === faskesSaya.jenis && p.jadwal_kontrol.faskes_id === faskesSaya.id;
}
