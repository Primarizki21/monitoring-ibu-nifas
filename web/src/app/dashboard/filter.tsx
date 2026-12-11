"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { PilihCari } from "@/components/pilih-cari";

type Opsi = { id: string; nama: string };

// Filter satu baris di atas dashboard. Mengubah URL -> server merender ulang data tanpa muat ulang halaman.
export function FilterDashboard({
  mulai,
  selesai,
  puskesmas,
  kelurahan,
}: {
  mulai: string;
  selesai: string;
  puskesmas: Opsi[] | null;
  kelurahan: (Opsi & { puskesmas_id: string })[] | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [memuat, startTransition] = useTransition();

  const pkmAktif = params.get("puskesmas_id") ?? "";
  const kelAktif = params.get("kelurahan_id") ?? "";

  function ubah(nilai: Record<string, string>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(nilai)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    p.delete("page");
    startTransition(() => router.replace(`${pathname}?${p}`, { scroll: false }));
  }

  const kelurahanTampil = kelurahan?.filter((k) => !pkmAktif || k.puskesmas_id === pkmAktif) ?? [];

  return (
    <div className="flex flex-wrap items-end gap-2.5" aria-busy={memuat}>
      <label className="text-xs font-semibold text-tinta-redup">
        Dari
        <input type="date" value={mulai} max={selesai} onChange={(e) => ubah({ start_date: e.target.value })} className="input mt-1 min-h-11 py-2 text-sm" />
      </label>
      <label className="text-xs font-semibold text-tinta-redup">
        Sampai
        <input type="date" value={selesai} min={mulai} onChange={(e) => ubah({ end_date: e.target.value })} className="input mt-1 min-h-11 py-2 text-sm" />
      </label>
      {puskesmas && (
        <label className="text-xs font-semibold text-tinta-redup">
          Puskesmas
          <PilihCari
            options={puskesmas.map((p) => ({ value: p.id, label: p.nama }))}
            value={pkmAktif}
            onChange={(v) => ubah({ puskesmas_id: v, kelurahan_id: "" })}
            allowEmpty
            kosongLabel="Semua"
            placeholder="Semua"
            ariaLabel="Puskesmas"
            className="input mt-1 min-h-11 w-full py-2 text-sm"
          />
        </label>
      )}
      {kelurahan && (
        <label className="text-xs font-semibold text-tinta-redup">
          Kelurahan
          <PilihCari
            options={kelurahanTampil.map((k) => ({ value: k.id, label: k.nama }))}
            value={kelAktif}
            onChange={(v) => ubah({ kelurahan_id: v })}
            allowEmpty
            kosongLabel="Semua"
            placeholder="Semua"
            ariaLabel="Kelurahan"
            className="input mt-1 min-h-11 w-full py-2 text-sm"
          />
        </label>
      )}
      {memuat && <LoaderCircle className="mb-2.5 size-5 animate-spin text-selat" aria-label="Memuat data" />}
    </div>
  );
}
