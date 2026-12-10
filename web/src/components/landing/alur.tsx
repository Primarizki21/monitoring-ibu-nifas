"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import { Check, CheckCheck, ShieldCheck } from "lucide-react";

const LANGKAH = [
  {
    judul: "Bidan rumah sakit mencatat kepulangan ibu",
    isi: "Empat langkah singkat di ponsel: identitas, alamat, data klinis, dan jadwal kontrol. Sekitar dua menit.",
    Gambar: GambarKrs,
  },
  {
    judul: "Bidan kelurahan menerima tugas di WhatsApp",
    isi: "Lengkap dengan alamat, diagnosis, anjuran perawatan, dan batas waktu kunjungannya.",
    Gambar: GambarTugas,
  },
  {
    judul: "Ibu tahu kapan kontrol dan tanda yang perlu diwaspadai",
    isi: "Pesan untuk ibu dikirim ke nomornya sendiri, dengan nama bidan yang akan datang.",
    Gambar: GambarIbu,
  },
  {
    judul: "Bidan berkunjung dan melapor dari rumah ibu",
    isi: "Suhu, tanda bahaya, dan hasil kunjungan. Bila ada tanda bahaya, Kepala Puskesmas dan Bidan Koordinator langsung mendapat peringatan.",
    Gambar: GambarLaporan,
  },
] as const;

// Momen "pinned-chapters": langkah dibuka satu per satu di kiri, satu bingkai di kanan berganti gambar.
// Di ponsel dan saat gerak dikurangi: daftar diam, tiap langkah dengan gambarnya.
export function AlurKerja() {
  const tenang = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [aktif, setAktif] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (p) => setAktif(Math.min(LANGKAH.length - 1, Math.floor(p * LANGKAH.length))));

  function lompat(i: number) {
    const el = ref.current;
    if (!el) return;
    const jarak = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: el.offsetTop + jarak * ((i + 0.5) / LANGKAH.length), behavior: "smooth" });
  }

  const Gambar = LANGKAH[aktif].Gambar;

  return (
    <>
      {/* Desktop: dipin selama dua layar scroll */}
      {!tenang && (
        <div ref={ref} className="relative hidden h-[300svh] lg:block">
          <div className="sticky top-16 grid h-[calc(100svh-4rem)] grid-cols-2 items-center gap-16">
            <ol className="space-y-2">
              {LANGKAH.map((l, i) => (
                <li key={l.judul}>
                  <button
                    type="button"
                    onClick={() => lompat(i)}
                    aria-current={i === aktif ? "step" : undefined}
                    className={`group flex w-full gap-4 rounded-2xl p-4 text-left transition-colors ${i === aktif ? "bg-white shadow-[0_12px_30px_-20px_rgb(14_42_47/0.4)]" : "hover:bg-white/60"}`}
                  >
                    <span className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums transition-colors ${i === aktif ? "bg-selat text-white" : i < aktif ? "bg-selat-50 text-selat" : "bg-white text-tinta-redup ring-1 ring-garis"}`}>
                      {i < aktif ? <Check className="size-4" aria-hidden="true" /> : i + 1}
                    </span>
                    <span className="flex-1">
                      <span className={`block text-lg font-bold leading-snug transition-colors ${i === aktif ? "text-tinta" : "text-tinta-redup"}`}>{l.judul}</span>
                      <motion.span
                        initial={false}
                        animate={{ height: i === aktif ? "auto" : 0, opacity: i === aktif ? 1 : 0 }}
                        transition={{ type: "spring", stiffness: 260, damping: 32 }}
                        className="block overflow-hidden"
                      >
                        <span className="block pt-1.5 text-tinta-redup">{l.isi}</span>
                      </motion.span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="relative grid aspect-[5/4] place-items-center rounded-[2rem] bg-[#fbeee2] p-10">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={aktif} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="w-full max-w-sm">
                  <Gambar />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      )}

      {/* Ponsel, atau gerak dikurangi */}
      <ol className={`space-y-10 ${tenang ? "" : "lg:hidden"}`}>
        {LANGKAH.map((l, i) => (
          <li key={l.judul} className="grid gap-5 sm:grid-cols-2 sm:items-center sm:gap-10">
            <div className="flex gap-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-selat text-sm font-bold text-white">{i + 1}</span>
              <div>
                <h3 className="text-lg font-bold leading-snug text-tinta">{l.judul}</h3>
                <p className="mt-1.5 text-tinta-redup">{l.isi}</p>
              </div>
            </div>
            <div className="rounded-3xl bg-[#fbeee2] p-6">
              <l.Gambar />
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

// ---- Gambar tiap langkah: potongan antarmuka sungguhan, bukan ilustrasi ----

function GambarKrs() {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-[0_20px_40px_-24px_rgb(14_42_47/0.45)]">
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 1, 1, 0].map((p, i) => (
          <span key={i} className={`h-1.5 rounded-full ${p ? "bg-selat" : "bg-garis"}`} />
        ))}
      </div>
      <p className="mt-4 text-xs font-semibold text-tinta-redup">Langkah 4 dari 4</p>
      <p className="text-lg font-bold text-tinta">Kontrol ulang</p>
      <p className="mt-4 text-sm font-semibold text-tinta">Kontrol dalam</p>
      <div className="mt-2 flex gap-2 text-sm font-semibold">
        <span className="rounded-full border border-garis px-3 py-1.5 text-tinta">3 hari</span>
        <span className="rounded-full bg-selat px-3 py-1.5 text-white">7 hari</span>
        <span className="rounded-full border border-garis px-3 py-1.5 text-tinta">14 hari</span>
      </div>
      <div className="mt-5 rounded-xl bg-selat py-3 text-center text-sm font-bold text-white">Simpan & pulangkan pasien</div>
    </div>
  );
}

function Gelembung({ children, waktu }: { children: React.ReactNode; waktu: string }) {
  return (
    <div className="mr-6 rounded-2xl rounded-tl-sm bg-white p-4 text-sm leading-relaxed text-tinta shadow-[0_20px_40px_-24px_rgb(14_42_47/0.45)]">
      <p className="mb-2 text-xs font-bold text-selat" translate="no">SI-NIFA Surabaya</p>
      {children}
      <p className="mt-1 flex items-center justify-end gap-1 text-[11px] text-tinta-redup">
        {waktu} <CheckCheck className="size-3.5 text-info" aria-hidden="true" />
      </p>
    </div>
  );
}

function GambarTugas() {
  return (
    <Gelembung waktu="07.42">
      <p className="font-bold">Tugas kunjungan nifas</p>
      <p className="mt-1">Ibu Agustina Handayani pulang dari RSUD Dr. Soetomo pukul 07.40.</p>
      <p className="mt-1">Alamat: Jl. Gundih Lebar Gg. II, Kel. Gundih.</p>
      <p className="mt-1">Kunjungi sebelum <span className="font-semibold">Rabu, 07.40</span>.</p>
      <p className="mt-2 font-semibold text-selat">Buka formulir laporan</p>
    </Gelembung>
  );
}

function GambarIbu() {
  return (
    <Gelembung waktu="07.43">
      <p>Selamat, Ibu Agustina. Bidan Siti Mariyam dari Puskesmas Gundih akan berkunjung dalam 2 hari ini.</p>
      <p className="mt-2">Kontrol ulang: <span className="font-semibold">Selasa, 15 Desember</span> di Puskesmas Gundih.</p>
      <p className="mt-2">Segera hubungi bidan bila demam, perdarahan banyak, atau pusing berat.</p>
    </Gelembung>
  );
}

function GambarLaporan() {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-[0_20px_40px_-24px_rgb(14_42_47/0.45)]">
      <div className="flex items-center gap-3 rounded-xl bg-aman px-4 py-3 text-white">
        <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
        <p className="text-sm font-bold">Belum ada tanda bahaya</p>
      </div>
      <p className="mt-4 text-sm font-semibold text-tinta">Suhu tubuh (°C)</p>
      <div className="mt-1.5 flex items-center justify-between rounded-xl border border-garis px-4 py-2.5">
        <span className="text-2xl font-extrabold tabular-nums text-tinta">36,7</span>
        <span className="rounded-full bg-aman-50 px-2.5 py-1 text-xs font-bold text-aman">Normal</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm font-bold">
        <span className="rounded-xl bg-aman py-2.5 text-center text-white">Baik</span>
        <span className="rounded-xl border border-garis py-2.5 text-center text-tinta">Ada masalah</span>
      </div>
    </div>
  );
}
