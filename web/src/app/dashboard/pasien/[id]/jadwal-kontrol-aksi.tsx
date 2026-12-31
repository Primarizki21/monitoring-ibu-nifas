"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { CalendarPlus, X } from "lucide-react";
import { Field } from "@/components/form";
import { PilihCari, type OpsiPilih } from "@/components/pilih-cari";
import { formatTanggal } from "@/lib/wa/template";
import { simpanJadwalKontrolAction } from "./jadwal-actions";

type Mode = "catat" | "koreksi";

const LABEL_SUMBER_FASKES: Record<string, string> = { RS: "Rumah sakit", PUSKESMAS: "Puskesmas" };

function TombolSimpan({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary min-h-11 px-4 py-2 text-sm">
      {pending ? "Menyimpan..." : label}
    </button>
  );
}

export function AksiJadwalKontrol({
  id,
  punyaAktif,
  defaultTanggal,
  defaultFaskes,
  opsiFaskes,
  bolehCatat,
  bolehKoreksi,
}: {
  id: string;
  punyaAktif: boolean;
  defaultTanggal: string;
  defaultFaskes: string;
  opsiFaskes: OpsiPilih[];
  bolehCatat: boolean;
  bolehKoreksi: boolean;
}) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [tanggal, setTanggal] = useState("");
  const [faskes, setFaskes] = useState(defaultFaskes);
  const [gantiFaskes, setGantiFaskes] = useState(false);
  const [tanpaJadwal, setTanpaJadwal] = useState(false);
  const [konfirmasi, setKonfirmasi] = useState(false);
  const besok = new Date(Date.now() + 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const labelFaskes = opsiFaskes.find((o) => o.value === faskes)?.label ?? "faskes tujuan";
  const labelDefault = opsiFaskes.find((o) => o.value === defaultFaskes)?.label ?? "faskes sebelumnya";

  function buka(m: Mode) {
    setMode(m);
    setTanggal(m === "koreksi" ? defaultTanggal : "");
    setFaskes(defaultFaskes);
    setGantiFaskes(!defaultFaskes);
    setTanpaJadwal(false);
    setKonfirmasi(false);
  }

  useEffect(() => {
    if (!mode) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMode(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  if (!mode) {
    return (
      <div className="flex flex-wrap gap-2">
        {bolehCatat && (
          <button type="button" onClick={() => buka("catat")} className="btn-primary min-h-11 px-4 py-2 text-sm">
            <CalendarPlus className="size-4" aria-hidden="true" />
            Catat jadwal kontrol berikutnya
          </button>
        )}
        {bolehKoreksi && punyaAktif && (
          <button type="button" onClick={() => buka("koreksi")} className="btn-secondary min-h-11 px-4 py-2 text-sm">
            Koreksi jadwal
          </button>
        )}
      </div>
    );
  }

  const koreksi = mode === "koreksi";
  const judul = koreksi ? "Koreksi jadwal kontrol" : "Catat jadwal kontrol berikutnya";
  const labelSimpan = koreksi
    ? "Simpan koreksi & kirim WA"
    : tanpaJadwal
      ? "Tutup jadwal aktif"
      : "Simpan jadwal & kirim WA ke ibu";
  const ganti = faskes !== defaultFaskes && !tanpaJadwal;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-tinta/45 p-4 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setMode(null);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-jadwal-kontrol"
        className="my-auto w-full max-w-[560px] rounded-[var(--radius-kaca)] border border-garis bg-white"
      >
        <form
          action={simpanJadwalKontrolAction}
          onSubmit={(e) => {
            if (ganti && !konfirmasi) {
              e.preventDefault();
              setKonfirmasi(true);
            }
          }}
          className="flex max-h-[calc(100dvh-2rem)] flex-col"
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="mode" value={mode} />
          <div className="flex items-start justify-between gap-4 border-b border-garis px-5 py-4 sm:px-6">
            <div>
              <h2 id="judul-jadwal-kontrol" className="font-display text-lg font-semibold text-selat-tua">
                {judul}
              </h2>
              <p className="mt-0.5 text-xs text-tinta-redup">Jadwal sebelumnya tetap tersimpan di riwayat.</p>
            </div>
            <button type="button" onClick={() => setMode(null)} aria-label="Tutup" className="grid size-9 shrink-0 place-items-center rounded-lg text-tinta-redup transition-colors hover:bg-kapas hover:text-tinta">
              <X className="size-4.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
            {konfirmasi && (
              <div role="alertdialog" aria-labelledby="judul-konfirmasi-faskes" className="rounded-2xl bg-waspada-50 p-4 text-sm text-tinta">
                <h3 id="judul-konfirmasi-faskes" className="text-base font-bold">Konfirmasi ganti faskes</h3>
                <p className="mt-2">
                  Kontrol berikutnya dijadwalkan di <strong>{labelFaskes}</strong> pada <strong>{formatTanggal(tanggal)}</strong>. Ibu akan menerima WhatsApp dengan lokasi ini.
                </p>
                <p className="mt-1 text-tinta-redup">Pastikan sesuai rujukan atau pilihan ibu.</p>
                <p className="mt-3 rounded-xl bg-white/70 px-3 py-2 text-xs font-semibold text-waspada">
                  Faskes diubah dari {labelDefault} ke {labelFaskes}.
                </p>
              </div>
            )}
            <div className={konfirmasi ? "hidden" : "space-y-4"}>
                <Field label="Tanggal kontrol berikutnya" wajib hint="Pilih tanggal setelah hari ini.">
                  <input
                    type="date"
                    name="tanggal"
                    required={!tanpaJadwal}
                    disabled={tanpaJadwal}
                    min={besok}
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="input"
                  />
                </Field>

                <div>
                  <Field label="Faskes kontrol berikutnya" wajib hint="Terisi otomatis dengan faskes ini. Ganti hanya jika ibu dirujuk atau memilih faskes lain.">
                    {gantiFaskes ? (
                      <PilihCari
                        options={opsiFaskes}
                        value={faskes}
                        onChange={setFaskes}
                        placeholder="Cari rumah sakit atau puskesmas…"
                        ariaLabel="Faskes kontrol berikutnya"
                        panelStatis
                      />
                    ) : (
                      <div className="rounded-xl border border-garis bg-kapas px-3 py-2.5 text-sm font-medium text-tinta">{labelFaskes}</div>
                    )}
                    <input type="hidden" name="faskes" value={faskes} />
                  </Field>
                  {!gantiFaskes && (
                    <button type="button" onClick={() => setGantiFaskes(true)} className="btn-secondary mt-2 min-h-10 px-3 py-1.5 text-xs">
                      Ganti faskes tujuan
                    </button>
                  )}
                  {gantiFaskes && (
                    <p className="mt-1.5 text-xs text-tinta-redup">
                      {LABEL_SUMBER_FASKES[faskes.split(":")[0]] ?? "Faskes"} dipilih.
                    </p>
                  )}
                </div>

                {koreksi && (
                  <Field label="Alasan koreksi" wajib hint="Wajib diisi. Alasan tersimpan di riwayat jadwal.">
                    <input name="alasan" required minLength={5} placeholder="Tulis alasan koreksi" className="input" />
                  </Field>
                )}

                {!koreksi && punyaAktif && (
                  <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border border-garis px-3 py-2.5 text-sm font-semibold text-tinta">
                    <input
                      type="checkbox"
                      name="tanpa_jadwal"
                      value="1"
                      checked={tanpaJadwal}
                      onChange={(e) => {
                        setTanpaJadwal(e.target.checked);
                        setKonfirmasi(false);
                      }}
                      className="mt-0.5 size-4 shrink-0 accent-teal-700"
                    />
                    <span>
                      Tidak ada jadwal kontrol berikutnya
                      {tanpaJadwal && <span className="mt-1 block text-xs font-normal text-tinta-redup">Jadwal aktif akan ditutup dan tidak ada WhatsApp yang dikirim ke ibu.</span>}
                    </span>
                  </label>
                )}

                <p className="text-xs text-tinta-redup">
                  {tanpaJadwal ? "Jadwal aktif ditutup tanpa mengirim WhatsApp." : "Ibu menerima satu pesan WhatsApp berisi tanggal dan lokasi ini."}
                </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-garis px-5 py-4 sm:px-6">
            {konfirmasi ? (
              <>
                <button type="button" onClick={() => setKonfirmasi(false)} className="btn-secondary min-h-11 px-4 py-2 text-sm">
                  Periksa lagi
                </button>
                <TombolSimpan label="Simpan & kirim WA" />
              </>
            ) : (
              <>
                <button type="button" onClick={() => setMode(null)} className="btn-secondary min-h-11 px-4 py-2 text-sm">
                  Batal
                </button>
                <TombolSimpan label={labelSimpan} />
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
