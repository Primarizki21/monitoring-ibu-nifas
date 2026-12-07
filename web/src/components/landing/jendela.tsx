"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { BarChart3, ClipboardPlus, ListChecks, MessageCircle, Pause, Play, Users } from "lucide-react";
import { LogoMark } from "@/components/aset/logo";
import { PEGAS } from "@/components/gerak";

type Baris = { nama: string; alamat: string; sisa: number };

const ANTRE: Baris[] = [
  { nama: "Dian Handayani", alamat: "Jl. Kalibutuh Gg. III", sisa: 21 },
  { nama: "Nanda Lestari", alamat: "Jl. Demak Gg. I", sisa: 9 },
];
const BARU: Baris = { nama: "Agustina Handayani", alamat: "Jl. Gundih Lebar Gg. II", sisa: 47 };

// Jendela aplikasi SI-NIFA (layar "Hari ini" bidan kelurahan) dalam HTML hidup.
// Lingkaran gerak: tampil selesai, lalu tugas baru masuk ulang. Bisa dijeda; diam bila gerak dikurangi.
export function JendelaAplikasi() {
  const tenang = useReducedMotion();
  const [jeda, setJeda] = useState(false);
  const [fase, setFase] = useState<"selesai" | "kosong" | "notif" | "masuk">("selesai");

  useEffect(() => {
    if (tenang || jeda) return;
    const lanjut: Record<typeof fase, [typeof fase, number]> = {
      selesai: ["kosong", 3200],
      kosong: ["notif", 900],
      notif: ["masuk", 1400],
      masuk: ["selesai", 600],
    };
    const [berikut, ms] = lanjut[fase];
    const t = setTimeout(() => setFase(berikut), ms);
    return () => clearTimeout(t);
  }, [fase, jeda, tenang]);

  const daftar = fase === "selesai" || fase === "masuk" ? [BARU, ...ANTRE] : ANTRE;

  return (
    <div className="@container relative overflow-hidden rounded-2xl bg-white text-left shadow-[0_1px_2px_rgb(14_42_47/0.06),0_30px_60px_-30px_rgb(14_42_47/0.35)] ring-1 ring-garis">
      {/* Bilah aplikasi */}
      <div className="flex h-14 items-center gap-2.5 border-b border-garis px-4">
        <LogoMark className="size-6" />
        <span className="text-sm font-bold text-tinta" translate="no">SI-NIFA</span>
        <span className="ml-auto text-xs text-tinta-redup">Kel. Gundih</span>
        <span className="grid size-7 place-items-center rounded-full bg-selat-50 text-[11px] font-bold text-selat-tua">SM</span>
        {!tenang && (
          <button
            type="button"
            onClick={() => setJeda((j) => !j)}
            aria-label={jeda ? "Putar animasi contoh" : "Jeda animasi contoh"}
            className="-mr-2 grid size-11 place-items-center rounded-full text-tinta-redup transition-colors hover:bg-kapas hover:text-tinta"
          >
            {jeda ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
          </button>
        )}
      </div>

      <div className="grid @xl:grid-cols-[11rem_1fr] @4xl:grid-cols-[11rem_1fr_15rem]">
        <nav aria-hidden="true" className="hidden flex-col gap-1 border-r border-garis p-3 text-[13px] font-semibold text-tinta-redup @xl:flex">
          {[
            [ListChecks, "Hari ini"],
            [Users, "Data ibu nifas"],
            [BarChart3, "Laporan"],
            [ClipboardPlus, "Pulangkan pasien"],
          ].map(([Ikon, label], i) => {
            const I = Ikon as typeof ListChecks;
            return (
              <span key={label as string} className={`flex items-center gap-2 rounded-lg px-2.5 py-2 ${i === 0 ? "bg-selat-50 text-selat-tua" : ""}`}>
                <I className="size-4" aria-hidden="true" />
                {label as string}
              </span>
            );
          })}
        </nav>

        <div className="relative min-h-[17rem] min-w-0 p-4 @md:p-5">
          <p className="text-[15px] font-bold text-tinta">Selamat pagi, Siti Mariyam</p>
          <p className="text-[13px] text-tinta-redup">
            Ada <span className="font-semibold text-tinta">{daftar.length} ibu</span> yang perlu Anda kunjungi.
          </p>

          <AnimatePresence>
            {fase === "notif" && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={PEGAS.lembut}
                className="absolute inset-x-4 top-3 z-10 flex items-center gap-2.5 rounded-xl bg-tinta px-3 py-2.5 text-[13px] text-white shadow-lg @md:inset-x-5"
              >
                <MessageCircle className="size-4 shrink-0 text-kunyit" aria-hidden="true" />
                <span>
                  <span className="font-semibold">Tugas baru:</span> {BARU.nama} pulang dari RSUD Dr. Soetomo
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          <ul className="mt-3 divide-y divide-garis">
            <AnimatePresence initial={false}>
              {daftar.map((b) => (
                <motion.li
                  key={b.nama}
                  layout
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={PEGAS.lembut}
                  className="overflow-hidden"
                >
                  <div className="flex items-center gap-3 py-2.5">
                    <Cincin sisa={b.sisa} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-tinta">{b.nama}</p>
                      <p className="truncate text-[12px] text-tinta-redup">{b.alamat}</p>
                    </div>
                    <span className="hidden rounded-lg bg-selat px-3 py-1.5 text-[12px] font-bold text-white @md:inline">Isi laporan</span>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>

        <aside aria-hidden="true" className="hidden space-y-5 border-l border-garis p-5 @4xl:block">
          <div>
            <p className="text-[12px] font-semibold text-selat-tua">Dikunjungi dalam 48 jam</p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight text-tinta">
              26<span className="text-base font-bold text-tinta-redup"> dari 29 ibu</span>
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-selat-50">
              <div className="h-full w-[90%] rounded-full bg-selat" />
            </div>
          </div>
          <div className="border-t border-garis pt-4">
            <p className="text-[12px] font-semibold text-tinta">Kontrol ulang minggu ini</p>
            <p className="mt-1 text-[12px] text-tinta-redup">4 ibu di Puskesmas Gundih, 2 ibu di rumah sakit</p>
          </div>
        </aside>
      </div>

    </div>
  );
}

function Cincin({ sisa }: { sisa: number }) {
  const keliling = 2 * Math.PI * 15;
  const mendesak = sisa < 12;
  return (
    <span className="flex w-[7.5rem] shrink-0 items-center gap-2.5">
      <svg viewBox="0 0 36 36" className="size-7 shrink-0 -rotate-90" aria-hidden="true">
        <circle cx="18" cy="18" r="15" fill="none" stroke="#e3ebe8" strokeWidth="4.5" />
        <circle cx="18" cy="18" r="15" fill="none" stroke={mendesak ? "#e8952b" : "#0a6b5d"} strokeWidth="4.5" strokeLinecap="round"
          strokeDasharray={keliling} strokeDashoffset={keliling * (1 - sisa / 48)} />
      </svg>
      <span className={`text-[13px] font-semibold tabular-nums ${mendesak ? "text-[#8a520a]" : "text-selat-tua"}`}>{sisa} jam lagi</span>
    </span>
  );
}
