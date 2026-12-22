"use client";

import { useState } from "react";
import { tautanWaIbu } from "@/lib/wa/tautan";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  Ban,
  BarChart3,
  BedDouble,
  CalendarRange,
  ChevronDown,
  ClipboardPlus,
  Clock4,
  FileText,
  HeartCrack,
  HeartPulse,
  Hospital,
  House,
  ListChecks,
  MessageCircle,
  PartyPopper,
  TriangleAlert,
  Users,
  type LucideIcon,
} from "lucide-react";
import { IlustrasiRumah } from "@/components/aset/ilustrasi";
import { Badge } from "@/components/badge";
import { Angka, butir, daftar } from "@/components/gerak";
import { SlaRing } from "@/components/sla-ring";
import type { Role } from "@/lib/auth";
import { KATEGORI, type AlertAktif, type BarisPasien, type Kategori, type Metrics, type TitikGrafik } from "@/lib/data/dashboard";
import { formatWaktu } from "@/lib/wa/template";
import { FilterDashboard } from "./filter";
import { PilBahaya, RedAlert, useDataLangsung } from "./red-alert";

// Recharts (~200 kB) dimuat setelah halaman interaktif, jadi tab & tombol bisa langsung diklik.
const GrafikTren = dynamic(() => import("./grafik").then((m) => m.GrafikTren), { ssr: false });
const GrafikStatus = dynamic(() => import("./grafik").then((m) => m.GrafikStatus), { ssr: false, loading: () => <div className="h-44" /> });

type Opsi = { id: string; nama: string };

export type DataTampilan = {
  nama: string;
  salam: string;
  role: Role;
  idSaya: string;
  cakupan: string;
  diperbarui: string;
  filter: { mulai: string; selesai: string };
  metrics: Metrics;
  chart_series: TitikGrafik[];
  pasien: BarisPasien[];
  totalPasien: number;
  antrean: BarisPasien[];
  alerts: AlertAktif[];
  puskesmas: Opsi[] | null;
  kelurahan: (Opsi & { puskesmas_id: string })[] | null;
};

const TARGET_CAKUPAN = 95; // KPI PRD 1.4
const JAM = 3_600_000;

// Warna ikon kartu mengikuti token status; angka tetap berwarna tinta agar kontras.
const WARNA = {
  info: "bg-info-50 text-info",
  aman: "bg-aman-50 text-aman",
  bahaya: "bg-bahaya-50 text-bahaya",
  waspada: "bg-waspada-50 text-waspada",
  abu: "bg-kapas text-tinta-redup",
} as const;

// 10 indikator PRD 8.1, urutan mengikuti PRD.
function daftarIndikator(m: Metrics) {
  return [
    { judul: "Dipulangkan RS", nilai: m.total_dipulangkan, ikon: Hospital, warna: "info" },
    { judul: "Kunjungan ≤ 48 jam", nilai: m.kunjungan_tepat_waktu, ikon: House, warna: "aman", kategori: "tepat_waktu" },
    { judul: "Tidak dikunjungi", nilai: m.tidak_dikunjungi, ikon: Ban, warna: "bahaya", kategori: "tidak_dikunjungi" },
    { judul: "Kunjungan > 48 jam", nilai: m.kunjungan_terlambat, ikon: Clock4, warna: "waspada", kategori: "terlambat" },
    { judul: "Komplikasi", nilai: m.komplikasi, ikon: Activity, warna: "waspada", kategori: "komplikasi" },
    { judul: "Tanda bahaya nifas", nilai: m.tanda_bahaya, ikon: TriangleAlert, warna: "bahaya", kategori: "tanda_bahaya" },
    { judul: "Meninggal", nilai: m.meninggal, ikon: HeartCrack, warna: "abu", kategori: "meninggal" },
    { judul: "Sehat", nilai: m.sehat, ikon: HeartPulse, warna: "aman", kategori: "sehat" },
    { judul: "Dirawat kembali", nilai: m.dirawat_kembali, ikon: BedDouble, warna: "info", kategori: "dirawat_kembali" },
  ] as { judul: string; nilai: number; ikon: LucideIcon; warna: keyof typeof WARNA; kategori?: Kategori }[];
}

// Tautan yang mempertahankan filter tanggal/wilayah saat pindah tab atau kategori.
function tautan(params: Record<string, string>, ubah: Record<string, string | undefined>) {
  const p = new URLSearchParams(params);
  for (const [k, v] of Object.entries(ubah)) {
    if (v) p.set(k, v);
    else p.delete(k);
  }
  const s = p.toString();
  return s ? `/dashboard?${s}` : "/dashboard";
}

function persen(n: number, total: number) {
  return total ? `${((n / total) * 100).toFixed(1).replace(".", ",")}%` : "–";
}

// Tab & kategori hanya mengubah URL lewat history.pushState: tanpa request ke server, jadi instan.
function Pindah({ href, ...props }: React.ComponentProps<"a"> & { href: string }) {
  return (
    <a
      href={href}
      {...props}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        window.history.pushState(null, "", href);
      }}
    />
  );
}

type Tab = "hari-ini" | "data" | "laporan";
type Tampil = DataTampilan & { tab: Tab; kategori?: Kategori; params: Record<string, string> };


export function TampilanDashboard(data: DataTampilan) {
  useDataLangsung();
  const sp = useSearchParams();
  const t = sp.get("tab");
  const tab: Tab = t === "data" || t === "laporan" ? t : "hari-ini";
  const k = sp.get("kategori");
  const kategori = tab === "data" && k && k in KATEGORI ? (k as Kategori) : undefined;
  // shortcut: kategori disaring di browser dari maksimal 500 pasien terbaru; pindahkan ke server bila data periode > 500.
  const pasien = kategori ? data.pasien.filter((p) => p[KATEGORI[kategori][0]] === KATEGORI[kategori][1]) : data.pasien;
  const d: Tampil = { ...data, tab, kategori, pasien, params: Object.fromEntries(sp) };

  return (
    <main id="isi" className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:pb-16 sm:pt-10">
      <header>
        <p className="text-sm font-semibold text-selat">{d.cakupan}</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-tinta sm:text-4xl">
          {d.salam}, {d.nama}
        </h1>
      </header>

      <nav className="mt-6 flex gap-1 overflow-x-auto border-b border-garis sm:gap-4" aria-label="Tampilan dashboard">
        <TabLink href={tautan(d.params, { tab: undefined, kategori: undefined })} aktif={tab === "hari-ini"} ikon={ListChecks}>
          Hari ini
        </TabLink>
        <TabLink href={tautan(d.params, { tab: "data" })} aktif={tab === "data"} ikon={Users}>
          Data ibu nifas
        </TabLink>
        <TabLink href={tautan(d.params, { tab: "laporan", kategori: undefined })} aktif={tab === "laporan"} ikon={BarChart3}>
          Laporan
        </TabLink>
      </nav>

      {tab !== "hari-ini" && <FilterLipat {...d} />}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
          exit={{ opacity: 0, transition: { duration: 0 } }}
          className="mt-6 space-y-6"
        >
          {tab === "hari-ini" ? <HariIni {...d} /> : tab === "data" ? <TabData {...d} /> : <Laporan {...d} />}
        </motion.div>
      </AnimatePresence>

      {tab !== "hari-ini" && (
        <PilBahaya
          jumlah={d.alerts.length}
          href={`${tautan(d.params, { tab: undefined, kategori: undefined })}#red-alert`}
        />
      )}
    </main>
  );
}

function TabLink({ href, aktif, ikon: Ikon, children }: { href: string; aktif: boolean; ikon: LucideIcon; children: React.ReactNode }) {
  return (
    <Pindah
      href={href}
      aria-current={aktif ? "page" : undefined}
      className="relative -mb-px inline-flex min-h-12 shrink-0 items-center gap-2 px-3 pb-3 pt-1 text-[15px] font-bold text-tinta-redup transition-colors hover:text-tinta aria-[current=page]:text-selat"
    >
      <Ikon className="size-4.5" aria-hidden="true" />
      {children}
      {aktif && <motion.span layoutId="garis-tab" className="absolute inset-x-1 bottom-0 h-[3px] rounded-t-full bg-selat" aria-hidden="true" />}
    </Pindah>
  );
}

// Filter periode & wilayah disembunyikan di balik satu tombol supaya layar tidak penuh kontrol.
function FilterLipat(d: Tampil) {
  const [buka, setBuka] = useState(false);
  const tgl = (s: string) => new Date(`${s}T00:00:00+07:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
  const wilayah = d.params.kelurahan_id
    ? d.kelurahan?.find((k) => k.id === d.params.kelurahan_id)?.nama
    : d.params.puskesmas_id
      ? d.puskesmas?.find((p) => p.id === d.params.puskesmas_id)?.nama
      : undefined;
  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={() => setBuka((b) => !b)}
        aria-expanded={buka}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-garis bg-white px-4 text-sm font-semibold text-tinta transition-colors hover:border-selat/40"
      >
        <CalendarRange className="size-4 text-selat" aria-hidden="true" />
        {tgl(d.filter.mulai)} sampai {tgl(d.filter.selesai)}
        {wilayah && <span className="text-tinta-redup">, {wilayah}</span>}
        <motion.span animate={{ rotate: buka ? 180 : 0 }} className="inline-grid">
          <ChevronDown className="size-4" aria-hidden="true" />
        </motion.span>
        <span className="sr-only">{buka ? "Tutup filter" : "Ubah filter"}</span>
      </button>
      <AnimatePresence initial={false}>
        {buka && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="pt-3">
              <FilterDashboard mulai={d.filter.mulai} selesai={d.filter.selesai} puskesmas={d.puskesmas} kelurahan={d.kelurahan} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// "Hari ini": hanya yang perlu dikerjakan sekarang, paling mendesak di atas.
function HariIni(d: Tampil) {
  const sekarang = Date.now();
  const bidanKel = d.role === "BIDAN_KELURAHAN";
  // Bidan kelurahan: hanya ibu yang ditugaskan kepadanya; ibu lain di puskesmas ditangani rekannya.
  const antrean = bidanKel ? d.antrean.filter((p) => p.bidan_kelurahan_id === d.idSaya) : d.antrean;
  const milikRekan = d.antrean.length - antrean.length;
  const mendesak = antrean.filter((p) => new Date(p.deadline_sla).getTime() - sekarang < 12 * JAM).length;
  const jumlah = d.alerts.length + mendesak;
  const bolehKrs = d.role === "BIDAN_RS" || d.role === "BIDAN_KOORDINATOR";

  return (
    <>
      <p className="max-w-[48ch] text-xl font-semibold text-tinta sm:text-2xl" suppressHydrationWarning>
        {jumlah > 0 ? (
          <>
            Ada <span className="text-bahaya">{jumlah} hal</span> yang perlu Anda tangani sekarang.
          </>
        ) : antrean.length ? (
          `Tidak ada yang mendesak. ${antrean.length} ibu masih menunggu kunjungan, semuanya masih dalam batas waktu.`
        ) : (
          "Semua ibu sudah dikunjungi. Tidak ada tugas yang tertunda."
        )}
      </p>

      {bolehKrs && <KartuKrs susulan={d.role === "BIDAN_KOORDINATOR"} />}

      {!bidanKel && antrean.some((p) => !p.bidan_kelurahan_id) && (
        <p role="alert" className="rounded-2xl bg-waspada-50 px-4 py-3 text-sm text-tinta">
          <span className="font-bold">{antrean.filter((p) => !p.bidan_kelurahan_id).length} ibu belum punya bidan penanggung jawab</span> karena puskesmasnya belum punya bidan kelurahan aktif, jadi tugas kunjungannya belum ada yang menjalankan.
          {d.role === "SUPERADMIN_DINKES" ? (
            <> Buat atau aktifkan akun bidan kelurahan di puskesmasnya lewat <Link href="/admin" className="tautan font-semibold">Master & akun</Link>; ibu ini akan langsung ditugaskan.</>
          ) : (
            " Minta Superadmin Dinkes menambahkan bidan kelurahan untuk puskesmasnya, dan atur kunjungan secara langsung sementara itu."
          )}
        </p>
      )}

      <RedAlert alerts={d.alerts} />

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr] lg:items-start">
        <section className="panel rounded-[1.75rem] p-5 sm:p-7" aria-labelledby="judul-antrean">
          <h2 id="judul-antrean" className="text-xl font-extrabold text-tinta">
            {bidanKel ? "Ibu yang harus Anda kunjungi" : "Menunggu kunjungan rumah"}
          </h2>
          {antrean.length > 0 && (
            <p className="text-sm text-tinta-redup">{antrean.length} ibu, diurutkan dari batas waktu terdekat.</p>
          )}
          {bidanKel && milikRekan > 0 && (
            <p className="text-sm text-tinta-redup">
              {milikRekan} ibu lain di puskesmas Anda sedang ditangani rekan bidan.{" "}
              <Pindah href={tautan(d.params, { tab: "data", kategori: "menunggu" })} className="tautan">
                Lihat semua
              </Pindah>
            </p>
          )}

          {antrean.length ? (
            <motion.ul variants={daftar} initial="awal" animate="tampil" className="mt-3 divide-y divide-garis">
              {antrean.slice(0, 6).map((p) => (
                <motion.li
                  variants={butir}
                  key={p.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4 sm:flex-nowrap"
                >
                  <SlaRing waktuKrs={p.waktu_krs} deadline={p.deadline_sla} statusKunjungan={p.status_kunjungan} ukuran="sedang" />
                  <div className="order-first w-full min-w-0 sm:order-none sm:w-auto sm:flex-1">
                    <p className="truncate text-base font-bold text-tinta">{p.nama_ibu}</p>
                    <p className="truncate text-sm text-tinta-redup">
                      {p.kelurahan ? `Kel. ${p.kelurahan.nama_kelurahan}, ` : ""}
                      {p.alamat_lengkap}
                    </p>
                    {!bidanKel && <p className="truncate text-sm text-tinta-redup">Bidan: {p.bidan?.nama_lengkap ?? "belum ada"}</p>}
                  </div>
                  <div className="flex flex-1 justify-end gap-2 sm:flex-none">
                    <a
                      href={tautanWaIbu(p.no_whatsapp_ibu, p.nama_ibu)}
                      className="grid size-11 shrink-0 place-items-center rounded-full text-selat transition-colors hover:bg-selat-50"
                      aria-label={`Hubungi ${p.nama_ibu} lewat WhatsApp`}
                    >
                      <MessageCircle className="size-4.5" aria-hidden="true" />
                    </a>
                    <Link
                      href={bidanKel ? `/visit/${p.token_kunjungan}` : `/dashboard/pasien/${p.id}`}
                      className={`${bidanKel ? "btn-primary" : "btn-secondary"} min-h-11 flex-1 px-4 text-sm sm:flex-none`}
                    >
                      {bidanKel ? "Isi laporan" : "Lihat"}
                      <span className="sr-only"> {p.nama_ibu}</span>
                    </Link>
                  </div>
                </motion.li>
              ))}
            </motion.ul>
          ) : (
            <div className="mt-6 flex items-center gap-4 rounded-2xl bg-aman-50 p-5 text-aman">
              <PartyPopper className="size-8 shrink-0" aria-hidden="true" />
              <p className="font-semibold">Tidak ada ibu yang menunggu kunjungan pada 30 hari terakhir.</p>
            </div>
          )}
          {antrean.length > 6 && (
            <Pindah href={tautan(d.params, { tab: "data", kategori: "menunggu" })} className="tautan mt-4 inline-flex min-h-11 items-center">
              Lihat {antrean.length - 6} ibu lainnya yang menunggu
            </Pindah>
          )}
        </section>

        <div className="space-y-6">
          <Cakupan m={d.metrics} href={tautan(d.params, { tab: "laporan" })} />
        </div>
      </div>
    </>
  );
}

function KartuKrs({ susulan }: { susulan: boolean }) {
  return (
    <Link
      href="/krs"
      className="group flex items-center gap-4 rounded-[1.75rem] bg-selat p-5 text-white transition-[background-color,transform] hover:-translate-y-0.5 hover:bg-selat-tua active:scale-[0.99] sm:p-6"
    >
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 transition-transform group-hover:rotate-[-6deg] group-hover:scale-105" aria-hidden="true">
        <ClipboardPlus className="size-7" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xl font-extrabold">Pulangkan pasien</span>
        <span className="block text-sm text-white/80">
          {susulan ? "Catat ibu yang belum tercatat oleh bidan RS. Bidan kelurahan langsung mendapat tugas." : "Isi data saat ibu keluar rumah sakit. Bidan kelurahan langsung mendapat tugas."}
        </span>
      </span>
    </Link>
  );
}

// Cakupan kunjungan ≤ 48 jam: KPI utama program.
function Cakupan({ m, href, besar }: { m: Metrics; href?: string; besar?: boolean }) {
  const t = m.total_dipulangkan;
  const cakupan = t ? (m.kunjungan_tepat_waktu / t) * 100 : 0;
  const kurang = Math.max(0, Math.ceil((TARGET_CAKUPAN / 100) * t - m.kunjungan_tepat_waktu));
  const isi = (
    <>
      <h2 className="font-bold text-white/80">Cakupan kunjungan ≤ 48 jam</h2>
      <p className={`mt-3 font-extrabold tracking-tight ${besar ? "text-7xl" : "text-6xl"}`}>
        {t ? <Angka nilai={Number(cakupan.toFixed(1))} desimal={1} /> : "–"}
        <span className="text-3xl text-white/60">%</span>
      </p>
      <div className="relative mt-4 h-3 overflow-hidden rounded-full bg-white/15" role="img" aria-label={`Cakupan ${cakupan.toFixed(1)} persen dari target ${TARGET_CAKUPAN} persen`}>
        <motion.div className="h-full rounded-full bg-kunyit" initial={{ width: 0 }} animate={{ width: `${Math.min(cakupan, 100)}%` }} transition={{ type: "spring", stiffness: 60, damping: 18 }} />
        <span className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${TARGET_CAKUPAN}%` }} aria-hidden="true" />
      </div>
      <p className="mt-3 text-sm tabular-nums text-white/75">
        {m.kunjungan_tepat_waktu} dari {t} ibu dikunjungi tepat waktu. Target {TARGET_CAKUPAN}%.
        {t > 0 && kurang > 0 && ` Kurang ${kurang} kunjungan.`}
      </p>
    </>
  );
  const kelas = "block rounded-[1.75rem] bg-[#07191c] p-6 text-white sm:p-7";
  return href ? (
    <Pindah href={href} className={`${kelas} transition-transform hover:-translate-y-0.5`}>
      {isi}
      <span className="mt-4 inline-block text-sm font-bold text-kunyit">Buka laporan lengkap</span>
    </Pindah>
  ) : (
    <section className={kelas}>{isi}</section>
  );
}

// Tab Laporan: semua angka & grafik untuk evaluasi program.
function Laporan(d: Tampil) {
  const m = d.metrics;
  const t = m.total_dipulangkan;
  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Cakupan m={m} besar />
        <section className="panel rounded-[1.75rem] p-5 sm:p-7">
          <h2 className="text-lg font-extrabold text-tinta">Status kesehatan ibu nifas</h2>
          <div className="mt-5">
            <GrafikStatus metrics={m} />
          </div>
        </section>
      </div>

      <motion.section variants={daftar} initial="awal" animate="tampil" aria-label="Indikator utama" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {daftarIndikator(m).map((k, i) => (
          <motion.div variants={butir} key={k.judul} whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }}>
            <Pindah href={tautan(d.params, { tab: "data", kategori: k.kategori })} className="panel flex h-full flex-col rounded-2xl p-4">
              <span className={`grid size-9 place-items-center rounded-xl ${WARNA[k.warna]}`} aria-hidden="true">
                <k.ikon className="size-5" />
              </span>
              <p className="mt-3 min-h-[2.5rem] text-sm font-semibold leading-tight text-tinta">{k.judul}</p>
              <p className="mt-1 text-3xl font-extrabold tracking-tight text-tinta">
                <Angka nilai={k.nilai} />
                <span className="ml-1 text-sm font-medium text-tinta-redup">orang</span>
              </p>
              <p className="text-xs tabular-nums text-tinta-redup">{i === 0 ? "pada periode ini" : `${persen(k.nilai, t)} dari yang dipulangkan`}</p>
            </Pindah>
          </motion.div>
        ))}
        <motion.div variants={butir} whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }}>
          <Pindah href={tautan(d.params, { tab: "data", kategori: undefined })} className="flex h-full flex-col rounded-2xl bg-tinta p-4 text-white">
            <span className="grid size-9 place-items-center rounded-xl bg-white/10" aria-hidden="true">
              <FileText className="size-5" />
            </span>
            <p className="mt-3 min-h-[2.5rem] text-sm font-semibold leading-tight">Data lengkap ibu nifas</p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight">
              <Angka nilai={t} />
              <span className="ml-1 text-sm font-medium text-white/70">orang</span>
            </p>
            <p className="text-xs font-semibold text-kunyit">Buka semua data</p>
          </Pindah>
        </motion.div>
      </motion.section>

      <section className="panel rounded-[1.75rem] p-5 sm:p-7">
        <h2 className="text-lg font-extrabold text-tinta">Tren harian</h2>
        <p className="text-sm text-tinta-redup">Menurut tanggal pasien pulang dari rumah sakit. Diperbarui {d.diperbarui} WIB.</p>
        <div className="mt-4 h-72">
          <GrafikTren data={d.chart_series} />
        </div>
      </section>
    </>
  );
}

const CHIP: { kategori?: Kategori; label: string; kunci: keyof Metrics }[] = [
  { label: "Semua", kunci: "total_dipulangkan" },
  { kategori: "menunggu", label: "Menunggu kunjungan", kunci: "menunggu_kunjungan" },
  { kategori: "tepat_waktu", label: "≤ 48 jam", kunci: "kunjungan_tepat_waktu" },
  { kategori: "terlambat", label: "> 48 jam", kunci: "kunjungan_terlambat" },
  { kategori: "tidak_dikunjungi", label: "Tidak dikunjungi", kunci: "tidak_dikunjungi" },
  { kategori: "tanda_bahaya", label: "Tanda bahaya", kunci: "tanda_bahaya" },
  { kategori: "komplikasi", label: "Komplikasi", kunci: "komplikasi" },
  { kategori: "dirawat_kembali", label: "Dirawat kembali", kunci: "dirawat_kembali" },
  { kategori: "meninggal", label: "Meninggal", kunci: "meninggal" },
  { kategori: "sehat", label: "Sehat", kunci: "sehat" },
];

// Tab data: seluruh ibu nifas, bisa dipersempit per kategori.
function TabData(d: Tampil) {
  const aktif = CHIP.find((c) => c.kategori === d.kategori) ?? CHIP[0];
  return (
    <>
      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Kategori data">
        {CHIP.map((c) => (
          <Pindah
            key={c.label}
            href={tautan(d.params, { tab: "data", kategori: c.kategori })}
            aria-current={c === aktif ? "true" : undefined}
            className="relative inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-garis bg-white px-4 text-sm font-semibold text-tinta transition-colors hover:border-selat/40 aria-[current=true]:border-transparent aria-[current=true]:text-white"
          >
            {c === aktif && <motion.span layoutId="chip-aktif" className="absolute inset-0 -z-0 rounded-full bg-selat" aria-hidden="true" />}
            <span className="relative">{c.label}</span>
            <span className="relative rounded-full bg-black/5 px-1.5 text-xs font-bold tabular-nums">{d.metrics[c.kunci]}</span>
          </Pindah>
        ))}
      </nav>
      <DaftarPasien
        pasien={d.pasien}
        role={d.role}
        idSaya={d.idSaya}
        judul={aktif.kategori ? `Ibu nifas: ${aktif.label.toLowerCase()}` : "Semua data ibu nifas"}
        sub={d.totalPasien > d.pasien.length && !d.kategori ? `${d.pasien.length} dari ${d.totalPasien} ibu terbaru; persempit rentang tanggal atau unduh CSV untuk semuanya` : `${d.pasien.length} ibu, kepulangan terbaru di atas`}
        aksi={
          <a href={`/api/v1/dashboard/export?${new URLSearchParams(d.params)}`} className="btn-secondary min-h-11 text-sm">
            Unduh CSV
          </a>
        }
      />
    </>
  );
}

type PropsDaftar = { pasien: BarisPasien[]; role: Role; idSaya: string; judul: string; sub: string; aksi?: React.ReactNode };

function DaftarPasien(props: PropsDaftar) {
  // key = judul: batas tampilan kembali ke awal saat kategori berganti
  return <DaftarBertahap key={props.judul} {...props} />;
}

const PER_HALAMAN = 50;

const namaBidan = (p: BarisPasien, idSaya: string) => (p.bidan_kelurahan_id === idSaya ? "Anda" : (p.bidan?.nama_lengkap ?? "Belum ada"));

// Menggambar 50 baris dulu: 500 baris sekaligus membuat pindah tab terasa lambat.
function DaftarBertahap({ pasien: daftar, role, idSaya, judul, sub, aksi }: PropsDaftar) {
  const [batas, setBatas] = useState(PER_HALAMAN);
  const [cari, setCari] = useState("");
  const kata = cari.trim().toLowerCase();
  const semua = kata
    ? daftar.filter((p) => `${p.nama_ibu} ${p.alamat_lengkap} ${p.kelurahan?.nama_kelurahan ?? ""} ${p.bidan?.nama_lengkap ?? ""}`.toLowerCase().includes(kata))
    : daftar;
  const pasien = semua.slice(0, batas);
  const sisa = semua.length - pasien.length;
  return (
    <section id="data-pasien" className="panel overflow-hidden rounded-[var(--radius-kaca)]">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:p-6">
        <div>
          <h2 className="text-lg font-bold text-tinta">{judul}</h2>
          <p className="text-sm text-tinta-redup">{sub}</p>
        </div>
        {aksi}
        {daftar.length > 5 && (
          <label className="w-full sm:w-64">
            <span className="sr-only">Cari nama, alamat, kelurahan, atau bidan</span>
            <input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama atau alamat ibu" className="input text-sm" />
          </label>
        )}
      </div>
      {semua.length === 0 ? (
        <div className="px-6 pb-10 text-center">
          <IlustrasiRumah className="mx-auto w-44" />
          <p className="mt-2 text-lg font-bold">Tidak ada ibu nifas pada pilihan ini</p>
          <p className="text-sm text-tinta-redup">Ubah rentang tanggal atau pilih kategori lain.</p>
        </div>
      ) : (
        <>
          {/* Ponsel: kartu per ibu, tombol utama selebar jari */}
          <ul className="divide-y divide-garis border-t border-garis md:hidden">
            {pasien.map((p) => {
              const belum = p.status_kunjungan === "PENDING" || p.status_kunjungan === "NOT_VISITED";
              return (
                <li key={p.id} className="space-y-3 px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-tinta">{p.nama_ibu}</p>
                      <p className="text-sm text-tinta-redup">
                        {p.kelurahan ? `Kel. ${p.kelurahan.nama_kelurahan}` : p.alamat_lengkap}. Pulang {formatWaktu(p.waktu_krs)}
                      </p>
                      <p className="text-sm text-tinta-redup">Bidan: {namaBidan(p, idSaya)}</p>
                    </div>
                    {belum && <SlaRing waktuKrs={p.waktu_krs} deadline={p.deadline_sla} statusKunjungan={p.status_kunjungan} ukuran="kecil" />}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {!belum && <Badge status={p.status_kunjungan} />}
                    <Badge status={p.status_kesehatan} />
                  </div>
                  <div className="flex gap-2">
                    {role === "BIDAN_KELURAHAN" && belum && p.bidan_kelurahan_id === idSaya && (
                      <Link href={`/visit/${p.token_kunjungan}`} className="btn-primary min-h-11 flex-1 text-sm">
                        Isi laporan
                      </Link>
                    )}
                    <Link href={`/dashboard/pasien/${p.id}`} className="btn-secondary min-h-11 flex-1 text-sm">
                      Detail
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-y border-garis bg-kapas text-xs text-tinta-redup">
                <tr>
                  <th className="px-5 py-3 font-semibold">Nama ibu</th>
                  <th className="px-4 py-3 font-semibold">Alamat</th>
                  <th className="px-4 py-3 font-semibold">Bidan penanggung jawab</th>
                  <th className="hidden px-4 py-3 font-semibold xl:table-cell">WhatsApp</th>
                  <th className="px-4 py-3 font-semibold">Pulang dari RS</th>
                  <th className="px-4 py-3 font-semibold">Kunjungan</th>
                  <th className="px-4 py-3 font-semibold">Kondisi</th>
                  <th className="px-5 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-garis">
                {pasien.map((p) => {
                  const belum = p.status_kunjungan === "PENDING" || p.status_kunjungan === "NOT_VISITED";
                  return (
                    <tr key={p.id} className="transition-colors hover:bg-kapas/70">
                      <td className="px-5 py-3 font-semibold text-tinta">{p.nama_ibu}</td>
                      <td className="max-w-56 px-4 py-3">
                        <span className="line-clamp-2">
                          {p.alamat_lengkap}
                          {p.kelurahan && <span className="text-tinta-redup">, {p.kelurahan.nama_kelurahan}</span>}
                        </span>
                      </td>
                      <td className="px-4 py-3">{namaBidan(p, idSaya)}</td>
                      <td className="hidden px-4 py-3 tabular-nums xl:table-cell">{p.no_whatsapp_ibu}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-tinta-redup">{formatWaktu(p.waktu_krs)}</td>
                      <td className="px-4 py-3">
                        {belum ? (
                          <SlaRing waktuKrs={p.waktu_krs} deadline={p.deadline_sla} statusKunjungan={p.status_kunjungan} ukuran="kecil" />
                        ) : (
                          <Badge status={p.status_kunjungan} />
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge status={p.status_kesehatan} />
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          {role === "BIDAN_KELURAHAN" && belum && p.bidan_kelurahan_id === idSaya && (
                            <Link href={`/visit/${p.token_kunjungan}`} className="rounded-lg bg-selat px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-selat-tua">
                              Isi laporan
                            </Link>
                          )}
                          <Link href={`/dashboard/pasien/${p.id}`} className="rounded-lg border border-garis bg-white px-3 py-2 text-xs font-bold text-selat transition-colors hover:border-selat/40">
                            Detail
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {sisa > 0 && (
            <div className="border-t border-garis p-4 text-center">
              <button type="button" onClick={() => setBatas((b) => b + PER_HALAMAN)} className="btn-secondary min-h-11 text-sm">
                Tampilkan {Math.min(sisa, PER_HALAMAN)} lagi
                <span className="font-normal text-tinta-redup">dari sisa {sisa}</span>
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
