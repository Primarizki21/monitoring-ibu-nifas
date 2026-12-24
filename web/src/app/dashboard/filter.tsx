"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, Search } from "lucide-react";
import type { Kategori, Metrics } from "@/lib/data/dashboard";

type Opsi = { id: string; nama: string };

export const OPSI_KATEGORI: { kategori?: Kategori; label: string; kunci: keyof Metrics }[] = [
  { label: "Semua kategori", kunci: "total_dipulangkan" },
  { kategori: "menunggu", label: "Menunggu kunjungan", kunci: "menunggu_kunjungan" },
  { kategori: "tepat_waktu", label: "Dikunjungi dalam 48 jam", kunci: "kunjungan_tepat_waktu" },
  { kategori: "terlambat", label: "Dikunjungi lewat 48 jam", kunci: "kunjungan_terlambat" },
  { kategori: "tidak_dikunjungi", label: "Tidak dikunjungi", kunci: "tidak_dikunjungi" },
  { kategori: "tanda_bahaya", label: "Tanda bahaya", kunci: "tanda_bahaya" },
  { kategori: "komplikasi", label: "Komplikasi", kunci: "komplikasi" },
  { kategori: "dirawat_kembali", label: "Dirawat kembali", kunci: "dirawat_kembali" },
  { kategori: "meninggal", label: "Meninggal", kunci: "meninggal" },
  { kategori: "sehat", label: "Sehat", kunci: "sehat" },
];

const PRESET_PERIODE = ["7", "30", "bulan_ini", "bulan_lalu"] as const;
type PresetPeriode = (typeof PRESET_PERIODE)[number];

const LABEL_PERIODE: Record<PresetPeriode, string> = {
  "7": "7 hari terakhir",
  "30": "30 hari terakhir",
  bulan_ini: "Bulan ini",
  bulan_lalu: "Bulan lalu",
};

const HARI = 86_400_000;

function tanggalHariIniWIB() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

function tanggalBergeser(tanggal: string, jumlahHari: number) {
  const [tahun, bulan, hari] = tanggal.split("-").map(Number);
  return new Date(Date.UTC(tahun, bulan - 1, hari + jumlahHari)).toISOString().slice(0, 10);
}

function rentangPeriode(periode: PresetPeriode) {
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

function periodeAktif(mulai: string, selesai: string): PresetPeriode | "custom" {
  const preset = PRESET_PERIODE.find((p) => {
    const r = rentangPeriode(p);
    return r.mulai === mulai && r.selesai === selesai;
  });
  return preset ?? "custom";
}

function formatTanggal(tanggal: string) {
  return new Date(`${tanggal}T00:00:00+07:00`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

// Filter satu baris di atas dashboard. Mengubah URL -> server merender ulang data tanpa muat ulang halaman.
export function FilterDashboard({
  mulai,
  selesai,
  puskesmas,
  kelurahan,
  kategori,
  metrics,
  cari,
  onCari,
}: {
  mulai: string;
  selesai: string;
  puskesmas: Opsi[] | null;
  kelurahan: (Opsi & { puskesmas_id: string })[] | null;
  kategori?: Kategori;
  metrics?: Metrics;
   cari?: string;
   onCari?: (nilai: string) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [memuat, startTransition] = useTransition();
  const aktif = periodeAktif(mulai, selesai);
  const [kustomBuka, setKustomBuka] = useState(aktif === "custom");
  const [dari, setDari] = useState(mulai);
  const [sampai, setSampai] = useState(selesai);
  const [galat, setGalat] = useState("");

  useEffect(() => {
    setDari(mulai);
    setSampai(selesai);
  }, [mulai, selesai]);

  const pkmAktif = params.get("puskesmas_id") ?? "";
  const kelAktif = params.get("kelurahan_id") ?? "";
  const kelurahanTampil = kelurahan?.filter((k) => !pkmAktif || k.puskesmas_id === pkmAktif) ?? [];
  const tampilKustom = kustomBuka || aktif === "custom";
  const nilaiPeriode = tampilKustom ? "custom" : aktif;
  const cariAktif = cari?.trim() ?? "";
  const adaFilter = Boolean(kategori || pkmAktif || kelAktif || params.has("start_date") || params.has("end_date") || cariAktif);

  function ubah(nilai: Record<string, string | undefined>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(nilai)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    p.delete("page");
    startTransition(() => router.replace(`${pathname}?${p}`, { scroll: false }));
  }

  function pilihPeriode(nilai: string) {
    setGalat("");
    if (nilai === "custom") {
      setDari(mulai);
      setSampai(selesai);
      setKustomBuka(true);
      return;
    }
    const preset = PRESET_PERIODE.find((p) => p === nilai);
    if (!preset) return;
    setKustomBuka(false);
    const r = rentangPeriode(preset);
    // 30 hari terakhir adalah default: hapus parameter agar rentangnya mengikuti hari ini.
    ubah(preset === "30" ? { start_date: undefined, end_date: undefined } : { start_date: r.mulai, end_date: r.selesai });
  }

  function terapkanTanggal() {
    if (!dari || !sampai) {
      setGalat("Isi tanggal Dari dan Sampai.");
      return;
    }
    if (dari > sampai) {
      setGalat("Tanggal Dari tidak boleh setelah tanggal Sampai.");
      return;
    }
    const selisih = (Date.parse(sampai) - Date.parse(dari)) / HARI;
    if (selisih > 366) {
      setGalat("Rentang maksimal 366 hari.");
      return;
    }
    setGalat("");
    setKustomBuka(true);
    ubah({ start_date: dari, end_date: sampai });
  }

  function batalkanTanggal() {
    setDari(mulai);
    setSampai(selesai);
    setGalat("");
    setKustomBuka(false);
  }

  function hapusFilter() {
    setGalat("");
    setKustomBuka(false);
    onCari?.("");
    ubah({
      start_date: undefined,
      end_date: undefined,
      puskesmas_id: undefined,
      kelurahan_id: undefined,
      kategori: undefined,
    });
  }

  const kategoriAktif = OPSI_KATEGORI.find((k) => k.kategori === kategori);
  const wilayahAktif = kelAktif
    ? kelurahan?.find((k) => k.id === kelAktif)?.nama
    : pkmAktif
      ? puskesmas?.find((p) => p.id === pkmAktif)?.nama
      : undefined;
  const periodeTercatat = aktif === "custom"
    ? `${formatTanggal(mulai)} sampai ${formatTanggal(selesai)}`
    : LABEL_PERIODE[aktif];
  const ringkasan = [
    kategoriAktif?.kategori ? kategoriAktif.label : undefined,
    wilayahAktif,
    aktif !== "30" || params.has("start_date") || params.has("end_date") ? periodeTercatat : undefined,
    cariAktif ? `pencarian “${cariAktif}”` : undefined,
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-2" aria-busy={memuat}>
      <div className="flex flex-wrap items-end gap-3">
        {onCari && (
          <label className="relative min-w-56 flex-1 sm:max-w-72">
            <span className="sr-only">Cari ibu nifas</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-redup" aria-hidden="true" />
            <input
              type="search"
              value={cari ?? ""}
              onChange={(e) => onCari(e.target.value)}
              placeholder="Cari nama atau alamat"
              className="input min-h-11 py-2 pl-9 text-base"
            />
          </label>
        )}

        {onCari && metrics && (
          <div className="flex flex-col gap-1 text-sm font-semibold text-tinta-redup sm:flex-row sm:items-center sm:gap-2">
            <label htmlFor="filter-kategori">Kategori</label>
            <select
              id="filter-kategori"
              value={kategori ?? ""}
              onChange={(e) => ubah({ kategori: e.target.value || undefined })}
              className="input min-h-11 w-auto max-w-full py-2 text-base"
            >
              {OPSI_KATEGORI.map((opsi) => (
                <option key={opsi.label} value={opsi.kategori ?? ""}>
                  {opsi.kategori ? `${opsi.label} (${metrics[opsi.kunci]})` : opsi.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {puskesmas && (
          <div className="flex flex-col gap-1 text-sm font-semibold text-tinta-redup sm:flex-row sm:items-center sm:gap-2">
            <label htmlFor="filter-puskesmas">Puskesmas</label>
            <select
              id="filter-puskesmas"
              value={pkmAktif}
              onChange={(e) => ubah({ puskesmas_id: e.target.value || undefined, kelurahan_id: undefined })}
              className="input min-h-11 w-auto max-w-full py-2 text-base"
            >
              <option value="">Semua puskesmas</option>
              {puskesmas.map((p) => (
                <option key={p.id} value={p.id}>{p.nama}</option>
              ))}
            </select>
          </div>
        )}

        {kelurahan && (
          <div className="flex flex-col gap-1 text-sm font-semibold text-tinta-redup sm:flex-row sm:items-center sm:gap-2">
            <label htmlFor="filter-kelurahan">Kelurahan</label>
            <select
              id="filter-kelurahan"
              value={kelAktif}
              onChange={(e) => ubah({ kelurahan_id: e.target.value || undefined })}
              className="input min-h-11 w-auto max-w-full py-2 text-base"
            >
              <option value="">Semua kelurahan</option>
              {kelurahanTampil.map((k) => (
                <option key={k.id} value={k.id}>{k.nama}</option>
              ))}
            </select>
          </div>
        )}

        <div className="flex flex-col gap-1 text-sm font-semibold text-tinta-redup sm:flex-row sm:items-center sm:gap-2">
          <label htmlFor="filter-periode">Periode KRS</label>
          <select
            id="filter-periode"
            value={nilaiPeriode}
            onChange={(e) => pilihPeriode(e.target.value)}
            className="input min-h-11 w-auto max-w-full py-2 text-base"
          >
            {PRESET_PERIODE.map((p) => (
              <option key={p} value={p}>{LABEL_PERIODE[p]}</option>
            ))}
            <option value="custom">Pilih tanggal...</option>
          </select>
        </div>

        {memuat && <LoaderCircle className="mb-2.5 size-5 animate-spin text-selat" aria-label="Memuat data" />}
      </div>

      {tampilKustom && (
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-garis bg-white p-3">
          <label className="flex flex-col gap-1 text-sm font-semibold text-tinta-redup">
            Dari tanggal
            <input
              type="date"
              value={dari}
              max={sampai || undefined}
              onChange={(e) => setDari(e.target.value)}
              className="input min-h-11 w-auto py-2 text-base"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-tinta-redup">
            Sampai tanggal
            <input
              type="date"
              value={sampai}
              min={dari || undefined}
              onChange={(e) => setSampai(e.target.value)}
              className="input min-h-11 w-auto py-2 text-base"
            />
          </label>
          <button type="button" onClick={terapkanTanggal} className="btn-primary min-h-11 px-5 py-2 text-base">
            Tampilkan
          </button>
          {aktif !== "custom" && (
            <button type="button" onClick={batalkanTanggal} className="min-h-11 rounded-xl px-2 text-sm font-semibold text-selat underline">
              Batalkan
            </button>
          )}
          {galat && <p role="alert" className="w-full text-sm font-medium text-bahaya">{galat}</p>}
        </div>
      )}

      {adaFilter && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-tinta-redup">
          {ringkasan.length > 0 && <span>Menampilkan: <strong className="text-tinta">{ringkasan.join(" · ")}</strong></span>}
          <button type="button" onClick={hapusFilter} className="min-h-11 rounded-xl px-2 text-sm font-semibold text-selat underline">
            Hapus filter
          </button>
        </div>
      )}
    </div>
  );
}
