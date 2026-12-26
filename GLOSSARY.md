# Glosarium SIM-NIFAS Surabaya

Istilah domain resmi SIM-NIFAS Surabaya. Sumber kebenaran: PRD SIM-NIFAS Surabaya. Glosarium ini memuat makna istilah, bukan detail teknis.

## KRS / Pemulangan
Kepulangan ibu nifas dari rumah sakit yang dicatat saat discharge planning. Dari titik ini dihitung batas kunjungan rumah dan diterbitkan penugasan ke bidan wilayah.

## SLA 2×24 jam
Batas waktu kunjungan rumah ibu nifas, paling lambat 48 jam sejak pemulangan. Dipakai untuk pengingat dan eskalasi keterlambatan.

## T0
Waktu pemulangan pasien dicatat, yakni titik awal hitung mundur SLA 2×24 jam.

## Deadline SLA
Batas akhir kunjungan rumah, yaitu T0 ditambah 48 jam. Laporan yang masuk setelah batas ini dikategorikan terlambat.

## Token kunjungan
Tautan akses sekali pakai yang diberikan kepada Bidan Kelurahan untuk mengisi laporan kunjungan tanpa login. Berlaku maksimal 7 hari untuk akses anonim; Bidan Kelurahan yang sudah login tetap dapat mengirim laporan setelah token kedaluwarsa.

## Kunjungan rumah
Pemeriksaan fisik langsung di rumah ibu nifas oleh Bidan Kelurahan dalam batas SLA, meliputi suhu tubuh dan lima tanda bahaya nifas.

## Kunjungan belum bertemu
Upaya kunjungan rumah ketika bidan sudah datang tetapi tidak bertemu ibu, misalnya ibu tidak ada di rumah atau alamat tidak ditemukan. Hanya catatan: tugas kunjungan tetap terbuka dan status kunjungan serta SLA tidak berubah.

## Status kunjungan
- PENDING: belum ada laporan dan deadline belum terlewati.
- VISITED_ON_TIME: laporan masuk pada atau sebelum deadline SLA.
- VISITED_LATE: laporan masuk setelah deadline SLA.
- NOT_VISITED: deadline terlewati tanpa laporan kunjungan.

## Status kesehatan
- SEHAT: tidak ada tanda bahaya dan pemulihan berjalan wajar.
- KOMPLIKASI: hasil laporan kunjungan ketika bidan menyatakan ADA_MASALAH tanpa checklist tanda bahaya. Status ini tetap menandai kasus sebagai darurat dan memicu WA-EMERGENCY sesuai PRD §7.2.
- TANDA_BAHAYA: satu atau lebih tanda bahaya nifas terpenuhi, termasuk suhu di atas 38 °C. Status ini menandai kasus sebagai darurat dan memicu WA-EMERGENCY.
- DIRAWAT_KEMBALI: pasien dirawat lagi setelah pemulangan, ditetapkan manual oleh nakes yang berwenang.
- MENINGGAL: pasien meninggal setelah pemulangan, ditetapkan manual oleh nakes yang berwenang.

## Red Alert
Peringatan darurat yang muncul di dashboard pimpinan saat laporan kunjungan menandai kondisi darurat, disertai pesan WA-EMERGENCY kepada nakes.

## Triase deterministik
Penetapan status kesehatan hasil kunjungan dengan aturan tetap dari Buku KIA Kemenkes, tanpa model generatif. Setiap hasil dapat ditelusuri kembali ke aturan yang dipakai.

## Bidan RS
Tenaga kesehatan di rumah sakit yang menginput KRS saat pasien akan pulang.

## Bidan Kelurahan
Tenaga kesehatan di wilayah kelurahan yang melakukan kunjungan rumah dan mengisi laporan hasil pemeriksaan via token. Bidan Kelurahan tidak lagi menginput KRS/pemulangan pasien; hak itu ada pada Bidan RS dan Bidan Koordinator.

## Bidan Koordinator
Peran `BIDAN_KOORDINATOR` yang terikat pada satu puskesmas dan dibuat oleh Superadmin melalui `/admin`. Bidan Koordinator dapat memulangkan pasien melalui input KRS pencatatan susulan (memilih RS asal dan kelurahan dalam puskesmasnya, dengan SLA, token, dan WA yang sama seperti KRS Bidan RS), memantau dashboard puskesmas, menindaklanjuti Red Alert, serta menerima tembusan WA penugasan, eskalasi 48 jam, darurat, dan pasien-gagal; ia tidak mengisi laporan kunjungan rumah. Dalam wilayah puskesmasnya, Bidan Koordinator juga berhak melakukan edit administratif dan soft delete pasien, sedangkan hard delete hanya oleh Superadmin pada pasien yang sudah ter-soft-delete.

## Kepala Puskesmas
Pimpinan puskesmas yang menerima tembusan penugasan, eskalasi keterlambatan SLA, dan peringatan darurat untuk wilayahnya.

## Superadmin Dinkes
Pengguna di tingkat Dinas Kesehatan Kota Surabaya dengan akses dashboard seluruh kota serta pengelolaan master faskes dan akun.

## Readmission
Kasus pemulangan ulang pasien dengan NIK yang sama dalam rentang kurang dari 40 hari sejak KRS sebelumnya. Sistem meminta konfirmasi bahwa ini memang perawatan berulang.
