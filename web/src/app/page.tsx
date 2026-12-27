import Link from "next/link";
import { ArrowDown, LogIn, Siren } from "lucide-react";
import { Logo, LogoMark } from "@/components/aset/logo";
import { Gerak } from "@/components/gerak";
import { AlurKerja } from "@/components/landing/alur";
import { IkonTandaBahaya } from "@/components/landing/ilustrasi-landing";
import { JendelaAplikasi } from "@/components/landing/jendela";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: { absolute: "SI-NIFA: kunjungan rumah ibu nifas Surabaya dalam 48 jam" },
  description: "Sistem Informasi Monitoring Nifas. Rumah sakit, Puskesmas, dan bidan kelurahan di Surabaya memantau ibu nifas dari hari kepulangan sampai kontrol ulang.",
};

const TANDA = [
  { tanda: "demam", label: "Demam lebih dari 38 °C" },
  { tanda: "perdarahan", label: "Perdarahan banyak dari jalan lahir" },
  { tanda: "nyeri-perut", label: "Nyeri hebat di perut" },
  { tanda: "luka", label: "Luka jahitan berbau atau bernanah" },
  { tanda: "pusing", label: "Pusing berat, muntah, atau lemas" },
] as const;

// Yang pertama dilihat tiap peran setelah masuk, dengan potongan layar aslinya.
const PERAN = [
  { nama: "Bidan rumah sakit", Potongan: PotonganKrs, lihat: "Formulir pemulangan pasien, langsung terbuka." },
  { nama: "Bidan kelurahan", Potongan: PotonganAntrean, lihat: "Ibu yang harus dikunjungi hari ini, yang batas waktunya paling dekat di atas." },
  { nama: "Kepala Puskesmas & Bidan Koordinator", Potongan: PotonganAlert, lihat: "Tanda bahaya, kunjungan yang hampir terlambat, dan ibu yang terlewat dicatat RS." },
  { nama: "Dinas Kesehatan", Potongan: PotonganCakupan, lihat: "Cakupan kunjungan 48 jam seluruh kota, dirinci per Puskesmas." },
];

// Bagian setelah hero setinggi satu layar di desktop; di ponsel tumbuh mengikuti isinya.
const LAYAR = "lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center";

// Satu gaya tombol untuk seluruh halaman: naik sedikit saat disorot, mengecil saat ditekan.
const TOMBOL = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-bold transition-[transform,background-color,box-shadow] duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]";

export default async function Beranda() {
  // Cukup cek sesi secara lokal; beranda publik tidak perlu menunggu query profil.
  const { data } = await (await createClient()).auth.getClaims();
  const masuk = data?.claims ? { href: "/dashboard", label: "Buka SI-NIFA" } : { href: "/login", label: "Masuk ke SI-NIFA" };

  return (
    <div className="bg-embun">
      <header className="sticky top-0 z-30 border-b border-garis/70 bg-embun/95 backdrop-blur-sm">
        <nav className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-4 sm:px-6" aria-label="Utama">
          <Logo />
          <div className="hidden h-full gap-1 text-sm font-semibold text-tinta-redup md:flex">
            {[
              ["#alur", "Cara kerja"],
              ["#tanda-bahaya", "Tanda bahaya"],
              ["#peran", "Untuk petugas"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="group relative inline-flex min-h-11 items-center px-3 transition-colors hover:text-tinta">
                {label}
                <span className="absolute inset-x-3 bottom-3 h-0.5 origin-left scale-x-0 rounded-full bg-selat transition-transform duration-300 group-hover:scale-x-100" aria-hidden="true" />
              </a>
            ))}
          </div>
          <Link href={masuk.href} className={`${TOMBOL} ml-auto min-h-11 bg-selat px-5 text-sm text-white hover:bg-selat-tua`}>
            <LogIn className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{masuk.label}</span>
            <span className="sm:hidden">Masuk</span>
          </Link>
        </nav>
      </header>

      <main id="isi" className="overflow-x-clip">
        {/* Hero: judul di tengah, lalu jendela aplikasi naik dari bingkai bercahaya pagi */}
        <section className="flex min-h-[calc(100svh-4rem)] flex-col px-4 pt-10 sm:px-6 sm:pt-12">
          <div className="mx-auto max-w-[1040px] text-center">
            <h1 data-enter className="mx-auto mt-4 text-[clamp(2.6rem,5.4vw,4.75rem)] font-bold leading-[1.03] tracking-[-0.035em] text-balance text-tinta">
              Ibu pulang, bidan datang <br className="hidden sm:block" />
              dalam 48 jam
            </h1>
            <p data-enter style={{ animationDelay: "160ms" }} className="mx-auto mt-4 max-w-[56ch] text-lg leading-relaxed text-pretty text-tinta-redup">
              Saat ibu nifas pulang dari rumah sakit di Surabaya, <span translate="no">SI-NIFA</span> memberi tahu bidan di kelurahannya, mengingatkan ibu jadwal kontrol, dan memantau kunjungan rumah sampai selesai.
            </p>
            <div data-enter style={{ animationDelay: "240ms" }} className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href={masuk.href} className={`${TOMBOL} bg-selat text-white shadow-[0_10px_24px_-12px_rgb(10_107_93/0.7)] hover:bg-selat-tua`}>
                {masuk.label}
              </Link>
              <a href="#alur" className={`${TOMBOL} bg-white text-tinta ring-1 ring-garis hover:ring-selat/40`}>
                <ArrowDown className="size-4" aria-hidden="true" />
                Lihat cara kerjanya
              </a>
            </div>
          </div>

          <div
            data-enter
            style={{
              animationDelay: "360ms",
              background: "radial-gradient(120% 90% at 50% 0%, #fde3c4 0%, #fbeee2 38%, #e6f2ec 78%, #f6f8f3 100%)",
              maskImage: "linear-gradient(#000 82%, transparent)",
              WebkitMaskImage: "linear-gradient(#000 82%, transparent)",
            }}
            className="mx-auto mt-9 w-full max-w-7xl flex-1 rounded-t-[2rem] px-4 pt-6 sm:px-10 sm:pt-10"
          >
            <div className="mx-auto max-w-[920px]">
              <Gerak>
                <JendelaAplikasi />
              </Gerak>
            </div>
          </div>
        </section>

        {/* Cara kerja: satu momen yang mengikuti scroll */}
        <section id="alur" className="scroll-mt-16 px-4 pt-24 pb-24 sm:px-6 lg:pb-8">
          <div className="mx-auto max-w-7xl">
            <h2 className="max-w-[20ch] text-3xl font-bold tracking-[-0.025em] text-balance text-tinta sm:text-5xl">Dari pintu rumah sakit sampai pintu rumah ibu</h2>
            <p className="mt-4 max-w-[56ch] text-lg text-tinta-redup">Empat langkah yang sama untuk setiap ibu, dikerjakan oleh petugas yang berbeda.</p>
            <div className="mt-12">
              <Gerak>
                <AlurKerja />
              </Gerak>
            </div>
          </div>
        </section>

        {/* Tanda bahaya */}
        <section id="tanda-bahaya" className={`scroll-mt-16 bg-jambu px-4 py-24 sm:px-6 ${LAYAR}`}>
          <div className="mx-auto w-full max-w-7xl">
            <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
              <h2 className="max-w-[18ch] text-3xl font-bold tracking-[-0.025em] text-balance text-tinta sm:text-5xl">Lima tanda bahaya yang dikenalkan ke setiap ibu</h2>
              <p className="max-w-[52ch] text-lg text-tinta-redup lg:justify-self-end">
                Bila salah satu muncul, ibu menghubungi bidan atau datang ke IGD terdekat. Bila bidan menemukannya saat berkunjung, Kepala Puskesmas dan Bidan Koordinator langsung mendapat peringatan.
              </p>
            </div>
            <ul className="mt-14 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {TANDA.map((t) => (
                <li key={t.tanda} className="flex flex-col items-center gap-4 rounded-3xl bg-white p-6 text-center">
                  <IkonTandaBahaya tanda={t.tanda} className="size-20" />
                  <span className="font-semibold leading-snug text-tinta">{t.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Untuk petugas, lalu ajakan masuk */}
        <section id="peran" className={`scroll-mt-16 px-4 py-24 sm:px-6 ${LAYAR}`}>
          <div className="mx-auto w-full max-w-7xl">
            <h2 className="max-w-[20ch] text-3xl font-bold tracking-[-0.025em] text-balance text-tinta sm:text-5xl">Setiap petugas langsung melihat tugasnya</h2>
            <p className="mt-4 max-w-[56ch] text-lg text-tinta-redup">Halaman pertama setelah masuk berbeda untuk tiap peran. Grafik dan laporan tetap ada di satu tab tersendiri.</p>
            <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PERAN.map((p) => (
                <li key={p.nama} className="flex flex-col rounded-3xl bg-white p-6 ring-1 ring-garis">
                  <div className="flex h-20 items-center rounded-2xl bg-kapas px-4" aria-hidden="true">
                    <p.Potongan />
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-tinta">{p.nama}</h3>
                  <p className="mt-1.5 text-tinta-redup">{p.lihat}</p>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-col items-start gap-6 rounded-3xl bg-selat-tua px-8 py-8 text-white sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-4 text-xl font-bold">
                <LogoMark className="size-10 shrink-0" />
                Tugas kunjungan hari ini sudah menunggu di dasbor Anda.
              </p>
              <Link href={masuk.href} className={`${TOMBOL} shrink-0 bg-white text-selat-tua hover:bg-selat-50`}>
                <LogIn className="size-4" aria-hidden="true" />
                {masuk.label}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-garis px-4 pb-10 pt-6 text-sm text-tinta-redup sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <Logo />
          <p className="max-w-[60ch]">Prototipe pengabdian masyarakat. Data: kesehatan Kota Surabaya 2024 dan studi pendahuluan 2025 di RS tipe B Surabaya.</p>
          <Link href="/privasi" className="tautan inline-flex min-h-11 items-center">
            Kebijakan privasi
          </Link>
        </div>
      </footer>
    </div>
  );
}

function PotonganKrs() {
  return (
    <div className="w-full">
      <div className="grid grid-cols-4 gap-1">
        {[1, 0, 0, 0].map((p, i) => (
          <span key={i} className={`h-1.5 rounded-full ${p ? "bg-selat" : "bg-garis"}`} />
        ))}
      </div>
      <p className="mt-2 text-sm font-bold text-tinta">Identitas ibu</p>
    </div>
  );
}

function PotonganAntrean() {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-11 place-items-center rounded-full text-xs font-bold text-tinta" style={{ background: "conic-gradient(#0a6b5d 0 44%, #dce5e3 0)" }}>
        <span className="grid size-8 place-items-center rounded-full bg-kapas">21 j</span>
      </span>
      <span className="text-sm font-semibold text-tinta">Dian Handayani</span>
    </div>
  );
}

function PotonganAlert() {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-bahaya px-3 py-2 text-sm font-bold text-white">
      <Siren className="size-4" />1 tanda bahaya
    </span>
  );
}

function PotonganCakupan() {
  return (
    <div className="w-full space-y-1.5">
      {[90, 76, 62].map((w) => (
        <span key={w} className="block h-2 rounded-full bg-garis">
          <span className="block h-full rounded-full bg-selat" style={{ width: `${w}%` }} />
        </span>
      ))}
    </div>
  );
}
