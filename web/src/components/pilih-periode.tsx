"use client";

import { useEffect, useState } from "react";
import { HARI, LABEL_PERIODE, PRESET_PERIODE, periodeAktif, rentangPeriode } from "@/lib/periode";

// Kontrol periode KRS reusable: preset + rentang kustom. Mengirim null untuk
// preset default (30 hari terakhir) agar URL tidak menyimpan tanggal usang.
export function PilihPeriode({
  mulai,
  selesai,
  onUbah,
  id = "filter-periode",
  className = "",
  panelClassName = "",
}: {
  mulai: string;
  selesai: string;
  onUbah: (rentang: { mulai: string; selesai: string } | null) => void;
  id?: string;
  className?: string;
  panelClassName?: string;
}) {
  const aktif = periodeAktif(mulai, selesai);
  const [kustomBuka, setKustomBuka] = useState(aktif === "custom");
  const [dari, setDari] = useState(mulai);
  const [sampai, setSampai] = useState(selesai);
  const [galat, setGalat] = useState("");

  useEffect(() => {
    setDari(mulai);
    setSampai(selesai);
    if (periodeAktif(mulai, selesai) !== "custom") setKustomBuka(false);
  }, [mulai, selesai]);

  const tampilKustom = kustomBuka || aktif === "custom";
  const nilaiPeriode = tampilKustom ? "custom" : aktif;

  function pilih(nilai: string) {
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
    onUbah(preset === "30" ? null : rentangPeriode(preset));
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
    onUbah({ mulai: dari, selesai: sampai });
  }

  function batalkanTanggal() {
    setDari(mulai);
    setSampai(selesai);
    setGalat("");
    setKustomBuka(false);
  }

  return (
    <>
      <div className={className || "flex flex-col gap-1 text-sm font-semibold text-tinta-redup"}>
        <label htmlFor={id}>Periode KRS</label>
        <select
          id={id}
          value={nilaiPeriode}
          onChange={(e) => pilih(e.target.value)}
          className="input min-h-11 w-auto max-w-full py-2 text-base"
        >
          {PRESET_PERIODE.map((p) => (
            <option key={p} value={p}>{LABEL_PERIODE[p]}</option>
          ))}
          <option value="custom">Pilih tanggal...</option>
        </select>
      </div>

      {tampilKustom && (
        <div className={`flex flex-wrap items-end gap-3 rounded-2xl border border-garis bg-white p-3 ${panelClassName}`}>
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
    </>
  );
}
