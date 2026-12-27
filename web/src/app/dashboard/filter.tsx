"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, Search } from "lucide-react";
import { PilihPeriode } from "@/components/pilih-periode";
import type { Kategori, Metrics } from "@/lib/data/dashboard";
import { LABEL_PERIODE, formatTanggal, periodeAktif } from "@/lib/periode";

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

  const pkmAktif = params.get("puskesmas_id") ?? "";
  const kelAktif = params.get("kelurahan_id") ?? "";
  const kelurahanTampil = kelurahan?.filter((k) => !pkmAktif || k.puskesmas_id === pkmAktif) ?? [];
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

  function hapusFilter() {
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
              placeholder="Cari nama, alamat, atau wilayah"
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

        {memuat && <LoaderCircle className="mb-2.5 size-5 animate-spin text-selat" aria-label="Memuat data" />}

        <PilihPeriode
          mulai={mulai}
          selesai={selesai}
          className="flex flex-col gap-1 text-sm font-semibold text-tinta-redup sm:flex-row sm:items-center sm:gap-2"
          panelClassName="w-full"
          onUbah={(rentang) =>
            ubah(
              rentang
                ? { start_date: rentang.mulai, end_date: rentang.selesai }
                : { start_date: undefined, end_date: undefined },
            )
          }
        />
      </div>

      {adaFilter && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-tinta-redup">
          {ringkasan.length > 0 && <span>Menampilkan: <strong className="text-tinta">{ringkasan.join(" · ")}</strong></span>}
          <button type="button" onClick={hapusFilter} className="btn-secondary min-h-11 px-3 py-1.5 text-sm">
            Hapus filter
          </button>
        </div>
      )}
    </div>
  );
}
