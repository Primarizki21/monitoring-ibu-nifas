export const metadata = {
  title: "Kebijakan Privasi — SIM-NIFAS Surabaya",
  description: "Cara SIM-NIFAS Surabaya mengumpulkan, memakai, dan menyimpan data ibu nifas serta tenaga kesehatan.",
};

export default function Privasi() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-6 py-16 text-sm leading-relaxed">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">Kebijakan Privasi SIM-NIFAS Surabaya</h1>
        <p className="text-muted-foreground">Berlaku sejak 4 Desember 2026.</p>
      </header>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Data yang kami proses</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Identitas ibu nifas: nama, NIK, nomor WhatsApp, alamat, dan kelurahan.</li>
          <li>Data klinis: diagnosis sebelum pulang, diagnosis perawatan, anjuran perawatan rumah, jadwal kontrol ulang, dan faskes kontrol.</li>
          <li>Laporan kunjungan rumah: waktu kunjungan, tanda bahaya yang diperiksa, suhu, dan status kesehatan.</li>
          <li>Data tenaga kesehatan: nama, nomor WhatsApp, peran, dan fasilitas kesehatan tempat bertugas.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Tujuan pemrosesan</h2>
        <p>
          Data dipakai untuk menugaskan bidan kelurahan, mengirim pengingat dan eskalasi kunjungan rumah dalam batas 2×24 jam,
          menjalankan triase tanda bahaya nifas, serta menyusun laporan dan audit program kesehatan ibu di Kota Surabaya.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Penyimpanan dan keamanan</h2>
        <p>
          Data disimpan pada basis data terkelola dengan enkripsi kolom sensitif (NIK, nomor WhatsApp, diagnosis), kontrol akses
          berbasis peran, dan pencatatan aktivitas admin. Nomor WhatsApp tujuan diproses oleh Meta Platforms hanya untuk
          pengiriman pesan melalui WhatsApp Business Platform.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Masa simpan</h2>
        <p>
          Data disimpan selama masa pemantauan nifas dan keperluan audit program. Setelah tidak diperlukan, data dihapus atau
          dianonimkan sesuai kebijakan Dinas Kesehatan Kota Surabaya.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Hak Anda</h2>
        <p>
          Ibu nifas atau tenaga kesehatan dapat meminta akses dan koreksi data melalui bidan puskesmas pembina atau Dinas
          Kesehatan Kota Surabaya.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Kontak</h2>
        <p>
          Pertanyaan tentang pemrosesan data dapat disampaikan ke tim pengelola SIM-NIFAS melalui WhatsApp bisnis
          +62 853-3783-7195 atau Dinas Kesehatan Kota Surabaya.
        </p>
      </section>
    </main>
  );
}
