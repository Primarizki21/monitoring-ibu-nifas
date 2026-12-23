"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { PilihCari } from "@/components/pilih-cari";
import { LABEL_AKSI, LABEL_TARGET } from "@/lib/admin-labels";

export function TindakanToolbar({ aktorOptions }: { aktorOptions: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const aqAwal = (searchParams.get("aq") ?? "").trim().slice(0, 100).replace(/[%_]/g, " ");
  const [cari, setCari] = useState(aqAwal);
  const lewatiCariRef = useRef(false);
  const ketikRef = useRef(0);

  function gantiParam(kunci: string, nilai: string) {
    const p = new URLSearchParams(searchParams.toString());
    if (nilai) p.set(kunci, nilai);
    else p.delete(kunci);
    p.delete("apage");
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  useEffect(() => {
    const diUrl = (searchParams.get("aq") ?? "").trim().slice(0, 100).replace(/[%_]/g, " ");
    if (diUrl === cari) return;
    if (Date.now() - ketikRef.current < 600) return;
    setCari(diUrl);
  }, [searchParams, cari]);

  useEffect(() => {
    if (lewatiCariRef.current) {
      lewatiCariRef.current = false;
      return;
    }
    if (cari === (searchParams.get("aq") ?? "")) return;
    const t = setTimeout(() => {
      const p = new URLSearchParams(searchParams.toString());
      if (cari) p.set("aq", cari);
      else p.delete("aq");
      if (p.toString() !== searchParams.toString()) {
        p.delete("apage");
        const qs = p.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      }
    }, 300);
    return () => clearTimeout(t);
  }, [cari, pathname, router, searchParams]);

  const opsiAdmin = useMemo(() => aktorOptions.map((nama) => ({ value: nama, label: nama })), [aktorOptions]);
  const aaktor = searchParams.get("aaktor") ?? "";
  const aaksi = searchParams.get("aaksi") ?? "";
  const atarget = searchParams.get("atarget") ?? "";
  const adaFilter = Boolean(cari || aaktor || aaksi || atarget);

  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="relative min-w-56 flex-1 sm:max-w-72">
        <span className="sr-only">Cari nama admin</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-redup" aria-hidden="true" />
        <input
          value={cari}
          onChange={(e) => {
            ketikRef.current = Date.now();
            setCari(e.target.value);
          }}
          placeholder="Cari nama admin"
          className="input min-h-11 py-2 pl-9 text-sm"
        />
      </label>
      <div className="flex items-center gap-2 text-xs font-semibold text-tinta-redup">
        <span>Admin</span>
        <div className="w-52">
          <PilihCari
            options={opsiAdmin}
            value={aaktor}
            onChange={(v) => gantiParam("aaktor", v)}
            allowEmpty
            kosongLabel="Semua admin"
            placeholder="Semua admin"
            ariaLabel="Filter admin"
            className="input min-h-11 py-2 text-sm font-normal"
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-xs font-semibold text-tinta-redup">
        Tindakan
        <select
          aria-label="Filter tindakan"
          value={aaksi}
          onChange={(e) => gantiParam("aaksi", e.target.value)}
          className="input min-h-11 w-auto py-2 pr-8 text-sm font-normal"
        >
          <option value="">Semua tindakan</option>
          {Object.entries(LABEL_AKSI).map(([nilai, label]) => (
            <option key={nilai} value={nilai}>{label}</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-xs font-semibold text-tinta-redup">
        Target
        <select
          aria-label="Filter target"
          value={atarget}
          onChange={(e) => gantiParam("atarget", e.target.value)}
          className="input min-h-11 w-auto py-2 pr-8 text-sm font-normal"
        >
          <option value="">Semua target</option>
          {Object.entries(LABEL_TARGET).map(([nilai, label]) => (
            <option key={nilai} value={nilai}>{label}</option>
          ))}
        </select>
      </label>
      {adaFilter && (
        <button
          type="button"
          onClick={() => {
            lewatiCariRef.current = true;
            setCari("");
            const p = new URLSearchParams(searchParams.toString());
            ["aq", "aaktor", "aaksi", "atarget", "apage"].forEach((k) => p.delete(k));
            const qs = p.toString();
            router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
          }}
          className="min-h-11 rounded-xl px-2 text-xs font-semibold text-selat underline"
        >
          Hapus filter
        </button>
      )}
    </div>
  );
}
