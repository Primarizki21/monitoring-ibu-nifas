import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Gerak } from "@/components/gerak";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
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
      <body className={jakarta.variable}>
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
