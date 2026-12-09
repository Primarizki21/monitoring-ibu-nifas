"use client";

import { useEffect, useRef, useState } from "react";
import { tautanWaIbu } from "@/lib/wa/tautan";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Phone, Siren, Volume2, VolumeX } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { AlertAktif } from "@/lib/data/dashboard";
import { formatWaktu } from "@/lib/wa/template";
import { butir, daftar } from "@/components/gerak";

// Nada pendek untuk alert baru. Dibuat saat dipanggil agar tidak ada aset audio
// dan tidak menahan AudioContext saat tidak ada alert.
function bunyiAlarm() {
  if (typeof window === "undefined") return;
  const Ctor = window.AudioContext;
  if (!Ctor) return;
  const ctx = new Ctor();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
  osc.connect(gain).connect(ctx.destination);
  void ctx
    .resume()
    .then(() => {
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    })
    .catch(() => undefined)
    .finally(() => ctx.close());
}

// Berlangganan Supabase Realtime: alert baru atau status discharge berubah -> data dashboard dimuat ulang.
export function useDataLangsung() {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    const kanal = supabase
      .channel("dashboard-nifas")
      .on("postgres_changes", { event: "*", schema: "public", table: "tr_emergency_alert" }, () => router.refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "tr_discharge" }, () => router.refresh())
      .subscribe();
    return () => {
      supabase.removeChannel(kanal);
    };
  }, [router]);
}

// Kartu merah di atas halaman "Hari ini" (PRD 3, Tahap 5).
export function RedAlert({ alerts }: { alerts: AlertAktif[] }) {
  const [bunyiAktif, setBunyiAktif] = useState(true);
  const jumlahSebelumnya = useRef(alerts.length);

  useEffect(() => {
    if (alerts.length > jumlahSebelumnya.current && bunyiAktif) bunyiAlarm();
    jumlahSebelumnya.current = alerts.length;
  }, [alerts.length, bunyiAktif]);

  if (!alerts.length) return null;
  return (
    <section id="red-alert" role="alert" aria-atomic="true" className="scroll-mt-24 overflow-hidden rounded-[1.75rem] bg-bahaya p-5 text-white sm:p-7">
      <div className="flex items-center gap-4">
        <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-white/15">
          <span className="absolute inset-0 rounded-2xl bg-white/25 motion-safe:animate-[denyut_1.6s_ease-in-out_infinite]" aria-hidden="true" />
          <Siren className="relative size-6" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-xl font-extrabold leading-tight sm:text-2xl">
            {alerts.length} ibu dengan tanda bahaya perlu ditindaklanjuti
          </h2>
          <p className="text-white/85">Hubungi ibu sekarang, lalu dampingi rujukan ke IGD terdekat.</p>
        </div>
        <button
          type="button"
          aria-pressed={bunyiAktif}
          onClick={() => {
            const berikutnya = !bunyiAktif;
            setBunyiAktif(berikutnya);
            if (berikutnya) bunyiAlarm();
          }}
          className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold ring-1 ring-white/25 hover:bg-white/25 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
          title={bunyiAktif ? "Matikan alarm suara" : "Aktifkan alarm suara"}
        >
          {bunyiAktif ? <Volume2 className="size-4" aria-hidden="true" /> : <VolumeX className="size-4" aria-hidden="true" />}
          <span className="hidden sm:inline">Alarm {bunyiAktif ? "aktif" : "mati"}</span>
        </button>
      </div>
      <motion.ul variants={daftar} initial="awal" animate="tampil" className="mt-5 grid gap-3 md:grid-cols-2">
        {alerts.slice(0, 4).map((a) => (
          <motion.li variants={butir} key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 text-tinta">
            <div className="min-w-0 flex-1">
              <p className="font-bold">{a.discharge?.nama_ibu}</p>
              <p className="text-sm font-medium text-bahaya">{a.jenis_masalah}</p>
              <p className="text-xs text-tinta-redup">{formatWaktu(a.waktu_laporan)}</p>
            </div>
            {a.discharge && (
              <div className="flex gap-2">
                <a
                  href={tautanWaIbu(a.discharge.no_whatsapp_ibu, a.discharge.nama_ibu)}
                  className="grid size-11 place-items-center rounded-xl bg-bahaya-50 text-bahaya transition-colors hover:bg-bahaya hover:text-white"
                  aria-label={`Hubungi ${a.discharge.nama_ibu} lewat WhatsApp`}
                >
                  <Phone className="size-4.5" aria-hidden="true" />
                </a>
                <Link href={`/dashboard/pasien/${a.discharge.id}`} className="inline-flex min-h-11 items-center rounded-xl bg-bahaya px-4 text-sm font-bold text-white transition-transform hover:-translate-y-px active:scale-[0.97]">
                  Tindak lanjut
                </Link>
              </div>
            )}
          </motion.li>
        ))}
      </motion.ul>
      {alerts.length > 4 && <p className="mt-3 text-sm text-white/85">dan {alerts.length - 4} ibu lainnya</p>}
    </section>
  );
}

// Penanda mengambang di tab lain, supaya peringatan tidak terlupa saat membaca data.
export function PilBahaya({ jumlah, href }: { jumlah: number; href: string }) {
  return (
    <AnimatePresence>
      {jumlah > 0 && (
        <motion.a
          href={href}
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          className="fixed bottom-20 right-4 z-30 inline-flex min-h-11 items-center gap-2 rounded-full bg-bahaya py-2.5 pl-3 pr-4 text-sm font-bold text-white shadow-[0_12px_28px_-10px_rgb(196_43_60/0.7)] sm:bottom-6"
        >
          <Siren className="size-4.5" aria-hidden="true" />
          {jumlah} tanda bahaya
        </motion.a>
      )}
    </AnimatePresence>
  );
}
