import Link from "next/link";
import { Logo } from "@/components/aset/logo";

export const metadata = {
  title: "Kebijakan Privasi | Monitoring Ibu Nifas Surabaya",
  description: "Data apa yang dikumpulkan, untuk apa, siapa yang dapat mengaksesnya, dan hak Ibu atas data tersebut.",
};

const DIPERBARUI = "7 Desember 2026";

export default function HalamanPrivasi() {
  return (
    <main id="isi" className="mx-auto max-w-3xl px-4 py-10">
      <Link href="/" aria-label="Kembali ke beranda">
        <Logo />
      </Link>

      <article className="panel mt-8 rounded-3xl p-6 leading-relaxed text-tinta sm:p-10 [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-selat-tua [&_li]:mt-1 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        <h1 className="font-display text-3xl font-semibold text-selat-tua">Kebijakan Privasi</h1>
        <p className="text-sm text-tinta-redup">Terakhir diperbarui: {DIPERBARUI}</p>

        <p>
          Sistem Monitoring Ibu Nifas Surabaya adalah layanan program pengabdian masyarakat yang membantu rumah sakit, Puskesmas,
          dan bidan kelurahan di Kota Surabaya memastikan setiap ibu nifas mendapat kunjungan rumah maksimal 48 jam setelah
          pulang dari rumah sakit. Halaman ini menjelaskan data yang kami proses dan bagaimana data tersebut dilindungi, sesuai
          Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi.
        </p>

        <h2>1. Data yang dikumpulkan</h2>
        <ul>
          <li>
            <strong>Data ibu nifas</strong>: nama, NIK, alamat, kelurahan, nomor WhatsApp, tanggal pulang, diagnosis, anjuran
            perawatan di rumah, dan jadwal kontrol ulang. Data ini diisi oleh bidan rumah sakit saat ibu dipulangkan.
          </li>
          <li>
            <strong>Hasil kunjungan rumah</strong>: tanda vital, keluhan, tanda bahaya nifas, dan catatan bidan kelurahan.
          </li>
          <li>
            <strong>Data tenaga kesehatan</strong>: nama, email, nomor WhatsApp, peran, dan fasilitas kesehatan tempat bertugas.
          </li>
          <li>
            <strong>Catatan pengiriman pesan</strong>: nomor tujuan, jenis pesan, waktu, dan status terkirim.
          </li>
        </ul>

        <h2>2. Tujuan penggunaan</h2>
        <ul>
          <li>Menugaskan bidan kelurahan untuk kunjungan rumah dan memantau batas waktu 48 jam.</li>
          <li>Mengirim pemberitahuan tugas, pengingat, dan peringatan tanda bahaya kepada tenaga kesehatan melalui WhatsApp.</li>
          <li>Mengirim jadwal kontrol, kontak Bidan Kelurahan, dan edukasi tanda bahaya nifas kepada ibu melalui WhatsApp.</li>
          <li>Menyusun laporan capaian kunjungan untuk Puskesmas dan Dinas Kesehatan Kota Surabaya.</li>
        </ul>
        <p>Data tidak dijual, tidak dipakai untuk iklan, dan tidak dipakai untuk tujuan di luar daftar di atas.</p>

        <h2>3. Siapa yang dapat melihat data</h2>
        <ul>
          <li>Bidan rumah sakit: pasien yang dipulangkan dari rumah sakitnya.</li>
          <li>Bidan kelurahan, Kepala Puskesmas, dan Bidan Koordinator: pasien di wilayah kerjanya.</li>
          <li>Dinas Kesehatan Kota Surabaya: rekap seluruh kota untuk pengawasan program.</li>
        </ul>
        <p>Pembatasan ini diterapkan langsung di basis data, bukan hanya di tampilan aplikasi.</p>

        <h2>4. Pihak ketiga yang memproses data</h2>
        <ul>
          <li>
            <strong>Meta Platforms (WhatsApp Business Platform)</strong>: mengantarkan pesan WhatsApp. Isi pesan memuat data yang
            diperlukan untuk tugas kunjungan.
          </li>
          <li>
            <strong>Supabase</strong>: penyimpanan basis data dan autentikasi, di pusat data wilayah Asia Tenggara (Singapura).
          </li>
          <li>
            <strong>Vercel</strong>: hosting aplikasi web.
          </li>
        </ul>

        <h2>5. Keamanan</h2>
        <p>
          Semua koneksi dienkripsi (HTTPS), kolom sensitif (NIK, nomor WhatsApp, diagnosis) dienkripsi di basis data,
          akses dibatasi per peran langsung di basis data (RLS), dan aktivitas admin diaudit. Akses tenaga kesehatan
          memerlukan akun pribadi. Tautan laporan kunjungan bersifat unik per pasien dan kedaluwarsa setelah batas waktu
          kunjungan.
        </p>

        <h2>6. Masa simpan</h2>
        <p>
          Data disimpan selama program pemantauan berlangsung dan selama diperlukan untuk pelaporan kepada Dinas Kesehatan. Setelah
          itu data dihapus atau dianonimkan.
        </p>

        <h2>7. Hak Ibu</h2>
        <p>
          Ibu berhak meminta salinan, perbaikan, atau penghapusan data pribadi, serta berhenti menerima pesan WhatsApp dari layanan
          ini. Sampaikan permintaan kepada bidan kelurahan atau Puskesmas tempat Ibu terdaftar, yang akan meneruskannya kepada
          pengelola sistem.
        </p>

        <h2>8. Perubahan kebijakan</h2>
        <p>Perubahan kebijakan ini akan diumumkan di halaman ini dengan tanggal pembaruan yang baru.</p>
      </article>
    </main>
  );
}
