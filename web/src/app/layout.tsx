import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Gerak } from "@/components/gerak";
import "./globals.css";

// Font di-vendor lokal (woff2 latin, variable). Build tidak bergantung
// pada koneksi ke fonts.googleapis.com.
const jakarta = localFont({
  src: "./fonts/plus-jakarta-sans-latin.woff2",
  variable: "--font-jakarta",
  weight: "400 700",
  display: "swap",
});

const bricolage = localFont({
  src: "./fonts/bricolage-grotesque-latin.woff2",
  variable: "--font-bricolage",
  weight: "500 700",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "SI-NIFA, Sistem Informasi Monitoring Nifas Surabaya", template: "%s | SI-NIFA" },
  description:
    "Pemantauan ibu nifas Kota Surabaya: data pulang dari rumah sakit diteruskan ke bidan kelurahan, kunjungan rumah dalam 48 jam, dan peringatan tanda bahaya.",
  applicationName: "SI-NIFA",
};

export const viewport: Viewport = {
  themeColor: "#f3f6f5",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className={`${jakarta.variable} ${bricolage.variable}`}>
        <a
          href="#isi"
          className="sr-only z-50 rounded-xl bg-white px-4 py-3 font-semibold text-selat-tua shadow-lg focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        >
          Lompat ke isi halaman
        </a>
        <Gerak>{children}</Gerak>
      </body>
    </html>
  );
}
