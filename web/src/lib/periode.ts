// Perhitungan periode KRS dipakai bersama Dashboard dan Riwayat.
// Tanggal selalu tanggal WIB (YYYY-MM-DD).

export const PRESET_PERIODE = ["7", "30", "bulan_ini", "bulan_lalu"] as const;
export type PresetPeriode = (typeof PRESET_PERIODE)[number];

export const LABEL_PERIODE: Record<PresetPeriode, string> = {
  "7": "7 hari terakhir",
  "30": "30 hari terakhir",
  bulan_ini: "Bulan ini",
  bulan_lalu: "Bulan lalu",
};

const HARI = 86_400_000;

export function tanggalHariIniWIB() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

export function tanggalBergeser(tanggal: string, jumlahHari: number) {
  const [tahun, bulan, hari] = tanggal.split("-").map(Number);
  return new Date(Date.UTC(tahun, bulan - 1, hari + jumlahHari)).toISOString().slice(0, 10);
}

export function rentangPeriode(periode: PresetPeriode) {
  const hariIni = tanggalHariIniWIB();
  if (periode === "7") return { mulai: tanggalBergeser(hariIni, -6), selesai: hariIni };
  if (periode === "30") return { mulai: tanggalBergeser(hariIni, -29), selesai: hariIni };
  const [tahun, bulan] = hariIni.split("-").map(Number);
  if (periode === "bulan_ini") {
    return { mulai: `${tahun}-${String(bulan).padStart(2, "0")}-01`, selesai: hariIni };
  }
  const awalLalu = new Date(Date.UTC(tahun, bulan - 2, 1)).toISOString().slice(0, 10);
  const akhirLalu = new Date(Date.UTC(tahun, bulan - 1, 0)).toISOString().slice(0, 10);
  return { mulai: awalLalu, selesai: akhirLalu };
}

export function periodeAktif(mulai: string, selesai: string): PresetPeriode | "custom" {
  const preset = PRESET_PERIODE.find((p) => {
    const r = rentangPeriode(p);
    return r.mulai === mulai && r.selesai === selesai;
  });
  return preset ?? "custom";
}

export function formatTanggal(tanggal: string) {
  return new Date(`${tanggal}T00:00:00+07:00`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

// Teks periode aktif untuk judul/ringkasan; rentang kustom ditulis eksplisit.
export function labelPeriode(mulai: string, selesai: string) {
  const aktif = periodeAktif(mulai, selesai);
  return aktif === "custom" ? `${formatTanggal(mulai)} – ${formatTanggal(selesai)}` : LABEL_PERIODE[aktif];
}

export { HARI };
