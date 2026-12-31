# PRODUCT REQUIREMENT DOCUMENT (PRD)
## SISTEM INFORMASI MONITORING DISCHARGE PLANNING IBU NIFAS KOTA SURABAYA

---

## 1. DOKUMEN KONTROL & RINGKASAN EKSEKUTIF

### 1.1 Informasi Dokumen
* **Nama Proyek:** Sistem Informasi Monitoring Discharge Planning Ibu Nifas Kota Surabaya (SIM-NIFAS Surabaya)
* **Kategori Produk:** Web Application (Responsive Mobile & Desktop) & Automated WhatsApp Gateway
* **Target Rilis:** Q3 - Q4 2026
* **Stakeholder Utama:** Dinas Kesehatan Kota Surabaya, Rumah Sakit Rujukan se-Surabaya, Puskesmas, Bidan Kelurahan, dan Pasien Ibu Nifas

### 1.2 Latar Belakang & Masalah
Berdasarkan data kesehatan Kota Surabaya tahun 2024, angka kematian ibu didominasi pada masa nifas, yaitu mencapai $90{,}9\%$. Studi pendahuluan tahun 2025 di Rumah Sakit Tipe B Kota Surabaya menunjukkan:
1. $100\%$ ibu nifas belum memenuhi prosedur *discharge planning* (perencanaan pemulangan) yang terstandar dan terintegrasi ke faskes primer.
2. Sebanyak $10{,}81\%$ ibu nifas tidak melakukan kunjungan ulang (kontrol nifas).
3. Terputusnya alur koordinasi pasca-pasien keluar dari rumah sakit (KRS) menyebabkan komplikasi nifas terlambat terdeteksi oleh bidan di tingkat komunitas.

### 1.3 Objektif Produk
* **Menjamin Kontinuitas Layanan:** Menghubungkan rumah sakit pemulih dengan fasilitas kesehatan tingkat pertama (FKTP) secara *real-time*.
* **Penegakan SLA Pemantauan:** Memastikan setiap ibu nifas yang dipulangkan dari RS mendapatkan kunjungan rumah (*home visit*) oleh Bidan Kelurahan maksimal dalam waktu $2 \times 24\text{ jam}$ ($48\text{ jam}$).
* **Deteksi Dini & Triase Bahaya Nifas:** Mengidentifikasi tanda bahaya maternal secara otomatis dan memfasilitasi rujukan darurat cepat.
* **Transparansi Indikator Kesehatan Kota:** Menyediakan *Single Source of Truth* berupa dashboard interaktif untuk evaluasi kinerja operasional Puskesmas dan Dinas Kesehatan Kota Surabaya.

### 1.4 Key Performance Indicators (KPI)
* **Coverage Kunjungan:** $\ge 95\%$ ibu nifas yang dipulangkan RS terkunjungi dalam rentang $\le 2 \times 24\text{ jam}$.
* **Response Time Kedaruratan:** $< 15\text{ menit}$ untuk tindak lanjut nakes saat sistem membunyikan alarm tanda bahaya nifas (*Red Alert*).
* **Kepatuhan Kontrol Ulang:** Penurunan angka *loss to follow-up* kunjungan ulang menjadi $< 2\%$.
* **Zero Delay Reporting:** $100\%$ data kepulangan pasien terdistribusi otomatis ke Bidan Kelurahan dalam $< 1\text{ menit}$ setelah disubmit oleh RS.

---

## 2. PENGGUNA SISTEM & ROLE-BASED ACCESS CONTROL (RBAC)

```
┌────────────────────────────────────────────────────────────────────────┐
│                   Dinas Kesehatan Kota Surabaya                        │
│               (Superadmin: Monitoring Agregat Kota)                    │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
         ┌──────────────────────────┴──────────────────────────┐
         ▼                                                     ▼
┌──────────────────┐                                ┌────────────────────┐
│     Bidan RS     │                                │  Kepala Puskesmas  │
│(Input Form Pulang│                                │(Supervisi Wilayah &│
│  & Rekam Klinis) │                                │  Eskalasi Kasus)   │
└────────┬─────────┘                                └─────────┬──────────┘
         │                                                    │
         │ Emit: PATIENT_DISCHARGED                           │
         ▼                                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   Aplikasi Core & WhatsApp Gateway                     │
└──────────────────────────┬───────────────────────────────────┬─────────┘
                           │                                   │
                           ▼                                   ▼
                ┌─────────────────────┐             ┌─────────────────────┐
                │   Bidan Kelurahan   │             │      Ibu Nifas      │
                │(Pelaksana Kunjungan │             │  (Penerima Edukasi, │
                │ & Pengisian Laporan)│             │  Pengingat Kontrol) │
                └─────────────────────┘             └─────────────────────┘
```

### 2.1 Matriks Peran & Hak Akses

| Fitur / Modul | Bidan RS | Bidan Kelurahan | Kepala Puskesmas | Bidan Koordinator (`BIDAN_KOORDINATOR`) | Dinkes (Superadmin) | Ibu Nifas |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Input Data Pemulangan (KRS)** | RW (unit RS) | - | - | RW (kelurahan dalam puskesmasnya) | R | - |
| **Catat & Koreksi Jadwal Kontrol Berikutnya** | RW (faskes asal/tujuan) | - | RW (koreksi, puskesmasnya) | RW (faskes asal/tujuan) | RW (koreksi, kota) | - |
| **Ubah & Hapus (Arsip) Data Ibu Tersimpan** | - | - | RW (Puskesmas) | RW (Puskesmas) | RW (Kota) | - |
| **Terima Notifikasi Penugasan WA** | - | R | R | R | - | - |
| **Form Laporan Kunjungan Rumah** | - | RW | R | - | R | - |
| **Akses Dashboard Wilayah Terkait** | R (Unit RS) | R (Puskesmas) | R (Puskesmas) | R (Puskesmas) | RW (Kota) | - |
| **Peringatan Darurat (Red Alert)** | R | RW | RW | RW | RW | - |
| **Terima WA Edukasi & Pengingat** | - | - | - | - | - | R |
| **Manajemen Master Faskes & User** | - | - | - | - | RW (`/admin`, `/admin/master`) | - |

*Keterangan: RW (Read/Write), R (Read Only), - (Tidak Memiliki Akses).*

### 2.2 Cakupan Wilayah & Faskes Percontohan (Kota Surabaya)
* **Kecamatan Bubutan:** Puskesmas Gundih, Puskesmas Tembok Dukuh; RS Ibu dan Anak IBI Surabaya, RS Griya Husada.
* **Kecamatan Gubeng:** Puskesmas Mojo, Puskesmas Pucang Sewu; RSUD Dr. Soetomo, RS DKT Gubeng, RSU Siloam, RS Husada Utama, RSU Haji.
* **Kecamatan Krembangan:** Puskesmas Dupak.
* **Kecamatan Kenjeran:** Puskesmas Tanah Kali Kedinding, Puskesmas Tambak Wedi, Puskesmas Bulak Banteng, Puskesmas Sidotopo Wetan; RS Mitra Keluarga Kenjeran, RSUD Soewandhie, RSIA Kendangsari.
* **Kecamatan Mulyorejo:** Puskesmas Mulyorejo, Puskesmas Kalijudan; RS Universitas Airlangga (RSUA).
* **Kecamatan Simokerto:** Puskesmas Simolawang, Puskesmas Tambak Rejo; RS Adi Husada Kapasari, RSUP Kemenkes Surabaya.
* **Kecamatan Tambaksari:** Puskesmas Pacar Keling, Puskesmas Rangkah, Puskesmas Gading; RSIA Adi Guna, RS Adi Husada Undaan.

**Wilayah kerja puskesmas (daftar resmi, Desember 2026).** Bidan Kelurahan terdaftar di satu kelurahan, menerima semua ibu dari kelurahannya, dan melihat ibu di seluruh kelurahan puskesmasnya. Ibu dari kelurahan lain hanya ia terima bila kelurahan itu belum punya bidan aktif. Dashboard "Hari ini" hanya menampilkan ibu yang ditugaskan kepadanya; tab data menampilkan semua ibu di puskesmas beserta bidan penanggung jawabnya.

| Puskesmas | Kecamatan | Kelurahan |
|---|---|---|
| Dupak | Krembangan | Dupak |
| Gundih | Bubutan | Gundih, Bubutan |
| Tembok Dukuh | Bubutan | Tembok Dukuh, Jepara, Alun-Alun Contong |
| Mojo | Gubeng | Mojo, Airlangga, Gubeng |
| Pucang Sewu | Gubeng | Pucang Sewu, Kertajaya, Barata Jaya |
| Bulak Banteng | Kenjeran | Bulak Banteng |
| Tambak Wedi | Kenjeran | Tambak Wedi |
| Tanah Kali Kedinding | Kenjeran | Tanah Kali Kedinding |
| Mulyorejo | Mulyorejo | Mulyorejo, Kejawan Putih Tambak, Manyar Sabrangan |
| Kalijudan | Mulyorejo | Kalijudan, Kalisari, Dukuh Sutorejo |
| Sidotopo Wetan | Kenjeran | Sidotopo Wetan |
| Simolawang | Simokerto | Simolawang, Sidodadi |
| Tambak Rejo | Simokerto | Tambakrejo, Simokerto, Kapasan |
| Gading | Tambaksari | Gading, Kapas Madya Baru, Dukuh Setro |
| Pacar Keling | Tambaksari | Pacar Keling, Pacar Kembang |
| Rangkah | Tambaksari | Rangkah, Ploso, Tambaksari |

---

## 3. ALUR KERJA SISTEM END-TO-END (6 TAHAPAN SIKLUS)

```
[1. Bidan RS] 
      │ (Input Data KRS + Validasi Wilayah)
      ▼
[2. Core Backend & Database Engine]
      │
      ├───────────────────────┬────────────────────────┐
      │ (Pemicu Event)        │ (Simpan Record)        │ (Pesan Sambutan)
      ▼                       ▼                        ▼
[3. WA Bidan Kelurahan &   [Dashboard Real-Time]    [5. WA Ibu Nifas]
    Kepala Puskesmas]         │                        - Tanggal Kontrol
      │                       │                        - 5 Tanda Bahaya
      │ Kunjungan Rumah Fisik │                        - Kontak Bidan
      │ (Batas Max 2x24 Jam)  │
      ▼                       │
[4. Input Hasil Kunjungan] ───┤
      │                       │
      ├───────────────────────┘
      ▼ (Jika Terdeteksi Bahaya)
[6. Trigger Red Alert] ───────► (Banner Merah Dashboard + Pesan Darurat WA ke Nakes)
```

### Tahap 1: Input Data Pemulangan Pasien (Bidan RS atau Bidan Koordinator)
1. Bidan RS (untuk pasien dari unit RS-nya) atau Bidan Koordinator (default: ibu yang melahirkan dan pulang dari Puskesmas-nya sendiri; dapat diganti RS asal mana saja di Surabaya untuk ibu yang berdomisili di kelurahan wilayah puskesmasnya) mengakses antarmuka formulir pemulangan pasien (KRS).
2. Memasukkan data identitas: NIK (16 digit), nama lengkap ibu, nomor WhatsApp aktif, alamat lengkap domisili.
3. Memilih kelurahan lewat satu kolom pencarian (ketik untuk menyaring). Sistem otomatis mengaitkan data dengan Puskesmas pembina, lalu menugaskan satu Bidan Kelurahan dengan urutan: (a) bidan aktif di kelurahan ibu, selalu, tanpa dibagi ke kelurahan lain; (b) bila kelurahan itu belum punya bidan aktif, bidan kelurahan lain di puskesmas yang sama secara bergiliran, yaitu yang paling lama tidak mendapat pasien (yang belum pernah didahulukan, lalu akun terlama). Bila satu kelurahan punya beberapa bidan aktif, mereka bergiliran di antara mereka sendiri. Bidan nonaktif dilewati. Bila kelurahan ibu diubah sebelum kunjungan, urutan yang sama berlaku untuk kelurahan baru, dengan satu pengecualian: bila kelurahan baru belum punya bidan aktif, bidan yang sudah memegang ibu itu dipertahankan selama ia masih aktif di puskesmas yang sama, agar ibu tidak berganti bidan tanpa perlu. Bila puskesmas belum punya Bidan Kelurahan aktif, tugas hanya dikirim ke Kepala Puskesmas dan Bidan Koordinator.
4. Memasukkan data klinis: Diagnosis sebelum dipulangkan, diagnosis perawatan, anjuran/rekomendasi perawatan di rumah (perawatan luka, obat, nutrisi), tanggal jadwal kontrol ulang, dan fasilitas kesehatan rujukan kontrol (RS / Puskesmas). Jadwal kontrol awal disimpan sebagai entri pertama riwayat jadwal kontrol.
5. Bidan menekan tombol **"Simpan & Pulangkan Pasien"**.
6. Sistem menetapkan waktu resmi keluar rumah sakit ($T_0 = \text{Waktu KRS}$), menghitung batas waktu SLA ($T_{\text{deadline}} = T_0 + 48\text{ jam}$), dan menerbitkan token kunjungan 64 hex yang berlaku 7 hari.

### Tahap 2: Notifikasi Penugasan via WhatsApp Gateway
1. Sistem mengirimkan pesan WhatsApp otomatis terstruktur secara paralel kepada:
   * **Bidan Kelurahan:** Sebagai penugasan langsung pemeriksaan lapangan.
   * **Kepala Puskesmas:** Sebagai tembusan pengawasan manajerial wilayah.
   * **Bidan Koordinator:** Sebagai tembusan pengawasan manajerial wilayah puskesmasnya.
2. Pesan berisi ringkasan identitas pasien, diagnosis KRS, anjuran perawatan rumah, batas waktu kunjungan maksimal $2 \times 24\text{ jam}$, dan tautan aman langsung (*Direct Action Link* tanpa autentikasi rumit).

### Tahap 3: Notifikasi Edukasi & Pengingat Kontrol ke Ibu Nifas
1. WhatsApp Gateway mengirim pesan personalisasi kepada nomor WhatsApp Ibu Nifas.
2. Konten pesan berfokus pada:
   * Pengingat tanggal dan tempat kontrol ulang.
   * Edukasi 5 tanda bahaya nifas yang wajib diwaspadai: demam $> 38^\circ\text{C}$, perdarahan banyak dari jalan lahir, nyeri hebat di area abdomen, cairan berbau/infeksi pada luka jahitan, serta pusing berputar, lemas ekstrem, atau muntah.
   * Nomor kontak darurat Bidan Kelurahan pendamping.

### Tahap 4: Pelaksanaan Kunjungan Rumah & Pelaporan (Bidan Kelurahan)
1. Bidan Kelurahan mendatangi kediaman ibu nifas dalam rentang waktu $\le 2 \times 24\text{ jam}$.
2. Bidan membuka formulir pelaporan melalui tautan token pada pesan WhatsApp:
   * Mengisi tanda vital: Suhu tubuh ($^\circ\text{C}$).
   * Mengisi checklist skrining tanda bahaya nifas (Perdarahan / Nyeri Perut / Infeksi Luka / Pusing & Lemas).
   * Memilih status hasil kunjungan umum: **"Baik"** atau **"Ada Masalah"**.
   * Mengonfirmasi tanggal kontrol ulang berikutnya. Lokasi faskes tidak diubah dari formulir kunjungan. Bila tanggal berubah, sistem menyimpan entri riwayat baru bersumber kunjungan rumah dan mengirim satu pesan WhatsApp koreksi jadwal.
   * Memberikan catatan naratif asuhan kebidanan nifas.
3. Bidan menekan tombol **"Simpan Laporan Kunjungan"**.
4. Sistem menghitung durasi:
   $$\Delta t = \text{Waktu Kunjungan} - T_0$$
   * Jika $\Delta t \le 48\text{ jam}$, status kunjungan tercatat `VISITED_ON_TIME`.
   * Jika $\Delta t > 48\text{ jam}$, status kunjungan tercatat `VISITED_LATE`.
5. Bila bidan sudah datang tetapi **tidak bertemu ibu**, bidan memilih **"Catat ibu tidak ditemui"** pada tautan yang sama: ibu tidak ada di rumah, alamat tidak ditemukan, ibu sudah pindah alamat, atau alasan lain, dengan keterangan.
   * Catatan ini tidak menutup tugas kunjungan dan tidak mengubah status kunjungan, SLA, pengingat 24 jam, maupun eskalasi 48 jam. Bidan boleh mencatat lebih dari satu kali.
   * Catatan tampil di dashboard dan detail pasien bagi petugas yang berwenang. Tidak ada pesan WhatsApp tambahan.

### Tahap 4A: Pencatatan Jadwal Kontrol Berikutnya di Poli
1. Setelah ibu kontrol di poli RS atau Puskesmas, `BIDAN_RS` (poli RS) atau `BIDAN_KOORDINATOR` (poli Puskesmas) mencatat jadwal kontrol berikutnya dari halaman detail pasien.
2. Faskes tujuan default mengikuti faskes tempat kontrol saat ini atau faskes petugas penginput. Petugas dapat mengganti faskes tujuan hanya bila ibu dirujuk atau memilih faskes lain; sebelum menyimpan, sistem menampilkan konfirmasi lokasi dan tanggal yang akan dikirim ke ibu.
3. Setiap penyimpanan menambah entri pada `tr_jadwal_kontrol`; entri terbaru berstatus aktif dan entri lama tetap menjadi riwayat. Faskes tujuan disimpan eksplisit sebagai RS atau Puskesmas.
4. Petugas juga dapat memilih **"Tidak ada jadwal kontrol berikutnya"**. Pilihan ini menutup jadwal aktif tanpa mengirim WhatsApp.
5. Koreksi jadwal yang salah dilakukan dengan entri baru dan alasan wajib oleh `BIDAN_RS`, `BIDAN_KOORDINATOR`, `KEPALA_PUSKESMAS` di puskesmasnya, atau `SUPERADMIN_DINKES`. `BIDAN_KELURAHAN` tidak dapat mengoreksi jadwal poli.
6. WA-EDU-PASIEN dikirim sekali saat jadwal kontrol berikutnya disimpan atau dikoreksi, memakai template yang sudah disetujui. Tidak ada pengingat H-1 terpisah dan tidak ada field nomor suami/pendamping.
7. Akses baca pasien mengikuti faskes asal atau faskes tujuan kontrol aktif. Pasien lintas faskes tampil di tabel dashboard faskes tujuan dengan penanda "Kontrol di faskes ini"; 10 indikator dashboard tetap dihitung dari pasien asal/wilayah.

### Tahap 5: Triase Otomatis & Eskalasi Kedaruratan (Red Alert)
1. Logika triase sistem mengevaluasi input:
   * Suhu tubuh $> 38{,}0^\circ\text{C}$ atau satu checklist tanda bahaya $\rightarrow$ `TANDA_BAHAYA`.
   * Tanpa keduanya, tetapi status hasil $\text{"Ada Masalah"}$ $\rightarrow$ `KOMPLIKASI`.
2. Jika terdeteksi kondisi bahaya:
   * Status kesehatan pasien seketika beralih menjadi `TANDA_BAHAYA` atau `KOMPLIKASI`.
   * Di dashboard Dinkes dan Puskesmas, muncul kartu peringatan merah menyala (*Floating Red Alert Banner*).
  * WhatsApp Gateway mengirimkan pesan darurat dengan prioritas utama (*High Priority*) kepada Bidan Kelurahan, Kepala Puskesmas, dan Bidan Koordinator dengan instruksi: *"Peringatan Bahaya Nifas - Segera Tindak Lanjut"*.
3. Nakes segera melakukan penanganan langsung di lokasi atau mengawal rujukan ke IGD RS terdekat.

### Tahap 6: Monitoring Dashboard & Tindak Lanjut Berkelanjutan
1. Tim Puskesmas dan Dinkes memantau tren perkembangan data melalui dashboard analitik terpadu.
2. Jika pasien pada perkembangannya harus dirawat inap ulang, nakes memperbarui statusnya menjadi `DIRAWAT_KEMBALI`.
3. Jika terjadi komplikasi fatal yang berujung pada kematian maternal, nakes mencatat status `MENINGGAL` untuk keperluan audit maternal perinatal (AMP) Dinkes.
4. Tabel dashboard “Data ibu nifas” menampilkan kolom **Kontrol berikutnya** (tanggal dan faskes) beserta penanda **Kontrol di faskes ini** untuk pasien lintas faskes. Detail pasien menampilkan jadwal aktif dan riwayat perubahan jadwal. 10 indikator dashboard tidak berubah makna dan tetap berbasis pasien asal/wilayah.

---

## 4. KEBUTUHAN FUNGSIONAL & USER STORIES

### FR-01: Modul Pemulangan Pasien (Bidan RS atau Bidan Koordinator)
* **User Story:** *Sebagai Bidan RS (unit RS-nya sendiri) atau Bidan Koordinator (default dari Puskesmas-nya sendiri, atau RS mana saja di Surabaya; kelurahan dalam puskesmasnya), saya ingin mencatat data pemulangan ibu nifas secara terstruktur beserta alamat presisi kelurahan, sehingga Bidan Kelurahan yang tepat dapat menerima notifikasi tanpa salah sasaran.*
* **Acceptance Criteria (Gherkin):**
  * `Given` Bidan RS atau Bidan Koordinator telah masuk ke sistem dan membuka formulir KRS.
  * `When` Pengguna menginput NIK, nama pasien, nomor WhatsApp, memilih kelurahan, mengisi data klinis, serta memilih jadwal kontrol.
  * `Then` Sistem memvalidasi bahwa NIK terdiri dari 16 digit angka, nomor telepon berformat valid WhatsApp (+62), menyimpan data ke database, mengunci Puskesmas pembina, dan memicu webhook WhatsApp penugasan dalam $< 5\text{ detik}$.

### FR-02: Modul Pemantauan SLA & Timer Otomatis
* **User Story:** *Sebagai Kepala Puskesmas, saya ingin sistem mengirimkan pengingat otomatis jika kunjungan belum dilakukan dalam waktu $24\text{ jam}$ dan memberikan teguran pada $48\text{ jam}$, sehingga tidak ada pasien nifas yang terabaikan.*
* **Acceptance Criteria (Gherkin):**
  * `Given` Sebuah data KRS tersimpan dengan status kunjungan `PENDING`.
  * `When` Waktu mencapai $T_0 + 24\text{ jam}$ dan belum ada data laporan kunjungan.
  * `Then` Sistem secara otomatis mengirim pesan pengingat ke Bidan Kelurahan bahwa sisa waktu SLA adalah $24\text{ jam}$.
  * `When` Waktu mencapai $T_0 + 48\text{ jam}$ dan laporan kunjungan belum masuk.
  * `Then` Sistem mengubah status kunjungan menjadi `NOT_VISITED` dan mengirimkan pesan peringatan eskalasi keterlambatan ke WhatsApp Kepala Puskesmas dan Bidan Koordinator (`VISITED_LATE` hanya diberikan bila laporan masuk setelah deadline).

### FR-03: Modul Pelaporan Kunjungan Rumah (Bidan Kelurahan)
* **User Story:** *Sebagai Bidan Kelurahan, saya ingin membuka formulir kunjungan melalui tautan token tanpa harus login yang rumit di lapangan, sehingga proses input hasil periksa berlangsung cepat dan akurat.*
* **Acceptance Criteria (Gherkin):**
  * `Given` Bidan Kelurahan mengeklik tautan `https://app-nifas.surabaya.go.id/visit/[TOKEN]`.
  * `When` Token valid dan belum pernah digunakan untuk submit final.
  * `Then` Sistem menampilkan data identitas pasien, riwayat diagnosis RS, dan formulir isian tanda vital, checklist tanda bahaya, serta konfirmasi jadwal kontrol.

### FR-04: Modul Triase Otomatis & Eskalasi Kedaruratan
* **User Story:** *Sebagai Tim Nakes, saya ingin sistem segera memicu peringatan darurat saat ada parameter klinis abnormal, sehingga tindakan medis dapat diambil secepat mungkin.*
* **Acceptance Criteria (Gherkin):**
  * `Given` Bidan Kelurahan mengisi suhu tubuh $38{,}5^\circ\text{C}$ atau mencentang opsi "Perdarahan Banyak".
  * `When` Tombol "Simpan Laporan Kunjungan" ditekan.
  * `Then` Sistem menandai record sebagai kondisi kedaruratan, memunculkan kartu merah di dashboard, dan mengirim pesan darurat prioritas tinggi ke Bidan Kelurahan, Kepala Puskesmas, dan Bidan Koordinator.

### FR-04A: Modul Riwayat Jadwal Kontrol Nifas
* **User Story:** *Sebagai Bidan RS atau Bidan Koordinator, saya ingin mencatat jadwal kontrol berikutnya setelah ibu kontrol di poli, sehingga bidan kelurahan, faskes tujuan, dan ibu tahu kapan harus kembali.*
* **Acceptance Criteria (Gherkin):**
  * `Given` Ibu sudah memiliki data KRS dan petugas poli berwenang membuka detail pasien.
  * `When` Petugas menyimpan jadwal kontrol berikutnya atau mengoreksi jadwal.
  * `Then` Sistem menambah entri riwayat jadwal, menjadikan entri baru sebagai jadwal aktif, menyinkronkan kolom lama untuk kompatibilitas, dan mengantrekan satu WA-EDU-PASIEN.
  * `Given` Petugas memilih "Tidak ada jadwal kontrol berikutnya".
  * `Then` Sistem menutup jadwal aktif tanpa mengirim WhatsApp.

### FR-05: Modul Dashboard Eksekutif & Visualisasi Data
* **User Story:** *Sebagai Pimpinan Puskesmas dan Dinkes, saya ingin memantau 10 metrik utama performa pemantauan nifas dan memfilter berdasarkan wilayah/tanggal, sehingga intervensi kebijakan kesehatan berbasis data dapat dilakukan secara cepat.*
* **Acceptance Criteria (Gherkin):**
  * `Given` Pengguna berada di halaman dashboard utama.
  * `When` Pengguna memilih filter rentang tanggal, Puskesmas tertentu, atau Kelurahan tertentu.
  * `Then` Seluruh 10 kartu indikator, grafik tren garis harian, dan tabel data pasien diperbarui secara reaktif tanpa perlu memuat ulang seluruh halaman web (*client-side reactive update*).

---

## 5. SKEMA DATABASE RELASIONAL (POSTGRESQL SPECIFICATION)

Skema aktual dikelola di `web/supabase/migrations/` dan menjadi sumber kebenaran. Blok SQL rancangan awal PRD sudah tidak dipakai; perbedaan yang telah diimplementasikan:

- **Ekstensi & ID:** `pgcrypto` dengan `gen_random_uuid()` (bukan `uuid-ossp`).
- **`users`:** autentikasi lewat Supabase Auth (`auth.users`), tanpa `password_hash`. Faskes dipecah menjadi `puskesmas_id`, `rumah_sakit_id`, dan `kelurahan_id` dengan CHECK per peran.
- **`m_kelurahan` dan `m_rumah_sakit`:** memiliki kolom `kecamatan`.
- **`tr_discharge`:** kolom tambahan `token_expires_at`, `puskesmas_id`, `bidan_kelurahan_id`, `is_readmission`, `nik_hash`, `reminder_24h_sent_at`, dan `alert_48h_sent_at`; NIK, nomor WA, dan diagnosis terenkripsi. `deadline_sla` saat ini nullable walau selalu diisi trigger.
- **`tr_home_visit`:** `bidan_pelaksana_id` dan `durasi_jam_sejak_krs` nullable serta diisi trigger; `status_hasil` memakai enum `status_hasil_kunjungan`.
- **`tr_jadwal_kontrol`:** riwayat jadwal kontrol per ibu: tanggal, faskes RS atau Puskesmas eksplisit, sumber (`KRS`, `KUNJUNGAN_RUMAH`, `POLI`, `KOREKSI`, `PENUTUPAN`), status (`AKTIF`, `DIGANTI`, `DITUTUP`), petugas, alasan koreksi, dan waktu input. Satu ibu memiliki paling banyak satu baris `AKTIF`; kolom jadwal lama di `tr_discharge` dipertahankan dan disinkronkan untuk kompatibilitas.
- **`tr_kunjungan_gagal`:** upaya kunjungan yang tidak bertemu ibu (banyak per pasien): `alasan`, `catatan` terenkripsi, dan `pelapor_id` (null bila dikirim lewat tautan tanpa login).
- **`log_notifikasi_wa`:** default `QUEUED`, status hingga `DELIVERED`/`READ`, plus `prioritas`, `jumlah_percobaan`, `next_retry_at`, `wamid`, dan `parameter_template` terenkripsi.
- **`log_audit_admin`:** mencatat perubahan master faskes dan akun oleh admin.

Detail DDL, trigger SLA/triase, RLS, indeks, dan RPC analitik ada di berkas migrasi.

---

## 6. MATRIKS & SPESIFIKASI PESAN WHATSAPP GATEWAY

### 6.1 Matriks Pemicu Webhook

| Kode Template | Event Trigger | Penerima | Prioritas | Aksi Lanjutan |
| :--- | :--- | :--- | :--- | :--- |
| `WA-ASSIGN-01` | Data KRS Berhasil Disimpan | Bidan Kelurahan, Kepala Puskesmas & Bidan Koordinator | High | Mengirim detail pasien + tokenized URL kunjungan |
| `WA-REMIND-24H` | $T_0 + 24\text{ Jam}$ & Belum Dikunjungi | Bidan Kelurahan | Normal | Notifikasi pengingat sisa waktu SLA $24\text{ jam}$ |
| `WA-ALERT-48H` | $T_0 + 48\text{ Jam}$ & Belum Dikunjungi | Kepala Puskesmas & Bidan Koordinator | High | Eskalasi keterlambatan SLA kunjungan |
| `WA-EDU-PASIEN` | Data KRS Berhasil Disimpan; jadwal kontrol berikutnya disimpan/dikoreksi; tanggal kunjungan rumah berubah | Ibu Nifas | Normal | Notifikasi jadwal kontrol & 5 tanda bahaya |
| `WA-EMERGENCY` | Tanda Bahaya Terdeteksi | Bidan Kelurahan, Kepala Puskesmas & Bidan Koordinator | Urgent | Peringatan darurat merah untuk tindakan/rujukan |
| `WA-PASIEN-GAGAL` | WA ke pasien gagal terkirim | Bidan Kelurahan (fallback Kepala Puskesmas/Bidan Koordinator) | High | Peringatan nomor pasien tidak valid untuk dicek saat kunjungan |

### 6.2 Kontrak Teks Pesan Otomatis

#### Template 1: `WA-ASSIGN-01` (Penugasan Kunjungan Bidan & Kapus)
```text
[NOTIFIKASI MONITORING IBU NIFAS - KOTA SURABAYA]

Yth. Bidan Kelurahan, Kepala Puskesmas & Bidan Koordinator {{nama_puskesmas}},

Terdapat pasien ibu nifas baru yang dipulangkan dari {{nama_rs}} dan memerlukan kunjungan rumah:

- Nama Ibu: {{nama_ibu}}
- NIK: {{nik}}
- Alamat Lengkap: {{alamat_lengkap}}
- No. WhatsApp: {{no_whatsapp}}
- Diagnosis Sebelum Pulang: {{diagnosis_sebelum_pulang}}
- Diagnosis Perawatan: {{diagnosis_perawatan}}
- Rekomendasi di Rumah: {{rekomendasi_perawatan}}

BATAS WAKTU KUNJUNGAN: Maksimal 2x24 Jam (Sebelum {{deadline_sla_datetime}})
Jadwal Kunjungan Ulang: {{jadwal_kunjungan_ulang}} di {{faskes_tujuan}}

Segera lakukan kunjungan rumah dan laporkan hasilnya melalui tautan resmi berikut:
{{url_kunjungan_token}}
```

#### Template 2: `WA-EDU-PASIEN` (Pesan Edukasi & Pengingat Pasien)
```text
Halo Ibu {{nama_ibu}},

Salam hangat dari Tim Layanan Kesehatan Ibu dan Anak Kota Surabaya. Kami siap mendampingi masa pemulihan Ibu pasca-melahirkan.

Jangan lupa untuk melakukan Kunjungan Ulang (Kontrol Nifas) ke {{faskes_tujuan}} pada:
Tanggal: {{jadwal_kunjungan_ulang}}

Segera hubungi bidan atau faskes terdekat jika Ibu merasakan salah satu TANDA BAHAYA NIFAS berikut:
1. Demam > 38°C
2. Perdarahan banyak dari jalan lahir
3. Nyeri hebat pada bagian perut
4. Bau tidak sedap atau cairan nanah pada luka jahitan
5. Pusing berat, muntah terus-menerus, atau lemas ekstrem

Kontak Bidan Kelurahan Pendamping Anda:
Bidan {{nama_bidan}}: {{no_whatsapp_bidan}}

Bersama Kita Pastikan Ibu dan Bayi Sehat, Aman, dan Sejahtera.
```

#### Template 3: `WA-EMERGENCY` (Peringatan Bahaya Nifas / Red Alert)
```text
[PERINGATAN BAHAYA NIFAS - SEGERA TINDAK LANJUT]

Ditemukan indikasi tanda bahaya pada pasien nifas binaan Anda:
- Nama Ibu: {{nama_ibu}}
- Alamat Lengkap: {{alamat_lengkap}}
- No. WhatsApp: {{no_whatsapp}}
- Jenis Masalah: {{deskripsi_gejala_bahaya}}
- Waktu Laporan: {{timestamp_laporan}}

Instruksi: Bidan Kelurahan bersama Tim Puskesmas dimohon segera melakukan pemeriksaan fisik langsung atau memfasilitasi rujukan cepat ke IGD Faskes/RS terdekat!
```

#### Template 4: `WA-REMIND-24H` (Pengingat Bidan Kelurahan)
```text
[PENGINGAT KUNJUNGAN NIFAS - SISA WAKTU 24 JAM]

Kunjungan rumah untuk pasien berikut belum dilaporkan:
- Nama Ibu: {{nama_ibu}}
- Alamat Lengkap: {{alamat_lengkap}}
- Dipulangkan dari: {{nama_rs}}

Batas waktu kunjungan: {{deadline_sla_datetime}}

Laporkan hasil kunjungan melalui tautan berikut:
{{url_kunjungan_token}}

Pesan otomatis SIM-NIFAS Kota Surabaya.
```

#### Template 5: `WA-ALERT-48H` (Eskalasi ke Kepala Puskesmas)
```text
[ESKALASI KETERLAMBATAN KUNJUNGAN NIFAS]

Batas waktu kunjungan 2x24 jam telah TERLEWATI tanpa laporan:
- Nama Ibu: {{nama_ibu}}
- Alamat Lengkap: {{alamat_lengkap}}
- Dipulangkan dari: {{nama_rs}}
- Bidan Kelurahan: {{nama_bidan}}
- Batas waktu: {{deadline_sla_datetime}}

Mohon Kepala Puskesmas segera memastikan kunjungan rumah dilakukan.
Tautan laporan kunjungan:
{{url_kunjungan_token}}

Pesan otomatis SIM-NIFAS Kota Surabaya.
```

#### Template 6: `WA-PASIEN-GAGAL` (Nomor Pasien Tidak Valid)
```text
Nomor WA Pasien {{nama_ibu}} tidak valid. Mohon lakukan pengecekan langsung saat kunjungan rumah.
```

---

## 7. LOGIKA BISNIS & PENANGANAN EDGE CASES

### 7.1 Kalkulasi Service Level Agreement (SLA $2 \times 24\text{ Jam}$)
1. Saat form pemulangan disubmit oleh Bidan RS atau Bidan Koordinator pada waktu $T_0$, sistem menetapkan batas waktu absolut:
   $$T_{\text{deadline}} = T_0 + 48\text{ jam}$$
2. Status SLA diklasifikasikan secara matematis berdasarkan waktu submit laporan kunjungan ($T_{\text{visit}}$):
   $$\text{Status Kunjungan} = \begin{cases} 
   \text{VISITED\_ON\_TIME}, & \text{jika } T_{\text{visit}} \le T_{\text{deadline}} \\
   \text{VISITED\_LATE}, & \text{jika } T_{\text{visit}} > T_{\text{deadline}} \\
   \text{NOT\_VISITED}, & \text{jika } \text{NOW}() > T_{\text{deadline}} \land T_{\text{visit}} \text{ is NULL}
   \end{cases}$$

### 7.2 Mesin Triase Otomatis Hasil Kunjungan
1. Parameter Klinis Abnormal:
   * $\text{Suhu Tubuh} > 38{,}0^\circ\text{C}$
   * $\text{Perdarahan Abnormal} = \text{TRUE}$
   * $\text{Nyeri Perut Hebat} = \text{TRUE}$
   * $\text{Luka Berbau / Infeksi} = \text{TRUE}$
   * $\text{Pusing / Lemas / Muntah} = \text{TRUE}$
   * $\text{Status Input Bidan} = \text{"Ada Masalah"}$
2. Jika salah satu atau lebih parameter abnormal terpenuhi, sistem mengunci status kesehatan menjadi `TANDA_BAHAYA` atau `KOMPLIKASI`, menandai `is_emergency = TRUE`, serta memicu pengiriman pesan template `WA-EMERGENCY`.

### 7.3 Penanganan Edge Cases & Kegagalan Sistem
* **Nomor WhatsApp Pasien Tidak Aktif / Gagal Terkirim:**
  * Sistem mencatat status `FAILED` pada `log_notifikasi_wa`.
  * Sistem otomatis menembakkan notifikasi peringatan ke Bidan Kelurahan, dengan fallback ke Kepala Puskesmas/Bidan Koordinator bila Bidan Kelurahan tidak ditemukan: *"Nomor WA Pasien [Nama] tidak valid. Mohon lakukan pengecekan langsung saat kunjungan rumah."*
* **Duplikasi Data Pasien (NIK Sama):**
  * Sistem memberlakukan *soft constraint*. Jika NIK yang sama diinput dalam rentang $< 40\text{ hari}$ sejak KRS sebelumnya, sistem memunculkan konfirmasi dialog: *"Pasien dengan NIK ini tercatat baru saja dipulangkan pada [Tanggal]. Apakah ini kasus perawatan berulang (readmission)?"*
  * Dialog juga mengarahkan petugas yang hanya ingin membetulkan data (misalnya alamat) untuk mengubah data yang sudah ada, bukan menginput ulang. Data yang sudah dihapus (*soft delete*) tidak memicu dialog ini.
* **Akses Tautan Token Kadaluarsa / Dobel Submit:**
  * Token kunjungan hanya dapat digunakan untuk submit final sebanyak 1 kali.
  * Bidan Kelurahan yang sudah login tetap dapat submit setelah token 7 hari kedaluwarsa; akses anonim ditolak.

---

## 8. SPESIFIKASI DASHBOARD & VISUALISASI DATA

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Filter Data: [ Periode: 10/10/2026 - 16/10/2026 ] [ Puskesmas: Semua ] [ Kelurahan: Semua ] │
├──────────────┬──────────────┬──────────────┬──────────────┬──────────────┬─────────────┤
│ 1. Dipulangkan│ 2. Kunjungan │ 3. Tidak     │ 4. Kunjungan │ 5. Komplikasi│ 6. Tanda    │
│    RS        │ <= 2x24 Jam  │    Kunjungan │    > 2x24 Jam│    Kunjungan │    Bahaya   │
│   120 orang  │   98 orang   │    8 orang   │    6 orang   │    4 orang   │    3 orang  │
│              │   (81,7%)    │    (6,7%)    │    (5,0%)    │    (3,3%)    │    (2,5%)   │
├──────────────┼──────────────┼──────────────┼──────────────┼──────────────┴─────────────┤
│ 7. Meninggal │ 8. Sehat     │ 9. Dirawat   │ 10. Data     │ [ Floating Banner:         │
│              │              │    Kembali   │     Lengkap  │   3 KASUS TANDA BAHAYA     │
│    1 orang   │  107 orang   │    5 orang   │   [Lihat Data│   BUTUH TINDAK LANJUT! ]   │
│    (0,8%)    │   (89,2%)    │    (4,2%)    │     Master]  │                            │
├──────────────┴──────────────┴──────────────┴──────────────┴────────────────────────────┤
│ [ Grafik Tren Kunjungan Harian (Line) ]   │ [ Diagram Status Kesehatan Ibu Nifas (Donut) ]│
├───────────────────────────────────────────┴────────────────────────────────────────────┤
│ Tabel Data Terkini: No | Nama Ibu | Alamat | No. Telp | Tgl KRS | Status | Aksi Detail │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 8.1 Komponen 10 Kartu Indikator Utama (KPI Metrics)
1. **Jumlah Ibu Nifas yang Dipulangkan RS:** Total volume pasien KRS pada periode aktif.
2. **Kunjungan Rumah $\le 2 \times 24\text{ Jam}$:** Jumlah dan persentase pasien yang berhasil dikunjungi tepat waktu (Indikator Kepatuhan Hijau).
3. **Tidak Dilakukan Kunjungan Rumah:** Pasien yang belum dikunjungi dan telah melewati batas SLA (Indikator Merah).
4. **Kunjungan Rumah $> 2 \times 24\text{ Jam}$:** Pasien yang dikunjungi namun terlambat melebihi 48 jam (Indikator Kuning/Ungu).
5. **Komplikasi Saat Kunjungan Rumah:** Pasien yang teridentifikasi mengalami masalah pemulihan luka/nifas non-fatal.
6. **Tanda Gejala Bahaya Nifas:** Pasien dengan kondisi darurat maternal yang membutuhkan rujukan cepat.
7. **Jumlah Ibu Nifas Meninggal:** Kasus kematian ibu nifas (Audit AKI Kota Surabaya).
8. **Jumlah Ibu Nifas yang Sehat:** Pasien nifas normal tanpa keluhan klinis berisiko.
9. **Dirawat Kembali Setelah KRS:** Pasien yang masuk rawat inap ulang pasca pemulangan.
10. **Akses Data Lengkap Ibu Nifas:** Tombol pintas navigasi untuk mengekspor atau melihat keseluruhan master tabel pasien.
11. **Menunggu Kunjungan (`menunggu_kunjungan`):** Pasien yang belum dikunjungi dan belum melewati batas SLA; ditampilkan dashboard sebagai metrik operasional tambahan.

### 8.2 Visualisasi Grafik
* **Grafik Tren Garis Harian (Multi-Line Chart):**
  * Sumbu X: Tanggal harian pemantauan.
  * Sumbu Y: Jumlah pasien (skala $0 - 150$).
  * Garis Seri: (1) Pasien Dipulangkan RS (Biru), (2) Kunjungan $\le 2 \times 24\text{ jam}$ (Hijau), (3) Kunjungan $> 2 \times 24\text{ jam}$ (Oranye), (4) Tidak Berkunjung (Merah, garis putus-putus).
* **Grafik Proporsi Status Kesehatan (Donut Chart):**
  * Komposisi persentase: Sehat ($89{,}2\%$), Komplikasi ($3{,}3\%$), Tanda Bahaya ($2{,}5\%$), Dirawat Kembali ($4{,}2\%$), Meninggal ($0{,}8\%$).

### 8.3 Tabel Operasional & Status Badges
* Kolom desktop: Nama Ibu | Alamat | No. WhatsApp (layar lebar) | Tanggal Pulang RS | Status Kunjungan | Status Kesehatan | Aksi. Pada layar kecil tabel berubah menjadi kartu per pasien.
* Skema Warna Badge:
  * Hijau: `Sehat` / `Kunjungan <= 2x24 Jam`
  * Kuning: `Komplikasi` / `Kunjungan > 2x24 Jam`
  * Merah: `Tanda Bahaya` / `Tidak Kunjungan` / `Meninggal`
  * Biru: `Dirawat Kembali`

---

## 9. SPESIFIKASI KONTRAK RESTful API

### 9.1 `POST /api/v1/discharge`
* **Deskripsi:** Mendaftarkan data pemulangan pasien baru oleh Bidan RS atau Bidan Koordinator dan memicu otomatisasi WhatsApp.
* **Headers:** `Authorization: Bearer <TOKEN_SUPABASE>` atau cookie sesi Supabase (Bidan RS atau Bidan Koordinator)
* **Request Body:**
```json
{
  "nik": "3578012345670001",
  "nama_ibu": "Siti Aisyah",
  "alamat_lengkap": "Jl. Melati No. 12, Kel. Gundih, Kec. Bubutan",
  "kelurahan_id": "c7a8b9d0-1234-5678-9abc-def012345678",
  "no_whatsapp_ibu": "+6281234567890",
  "diagnosis_sebelum_pulang": "Post partum normal hari ke-2",
  "diagnosis_perawatan": "Perawatan luka perineum derajat 2",
  "rekomendasi_perawatan_rumah": "Jaga kebersihan luka jahit, minum tablet tambah darah dan antibiotik rutin",
  "jadwal_kunjungan_ulang": "2026-10-22",
  "faskes_kunjungan_ulang": "PUSKESMAS",
  "is_readmission": false
}
```
* **Response (201 Created):**
```json
{
  "success": true,
  "message": "Data pemulangan ibu nifas berhasil disimpan. Tugas kunjungan telah diteruskan ke Bidan Kelurahan.",
  "data": {
    "discharge_id": "8f3e1a2b-9c8d-4e5f-0a1b-2c3d4e5f6a7b",
    "deadline_sla": "2026-10-18T10:15:00Z",
    "token_kunjungan": "a1b2c3d4e5f67890abcdef1234567890",
    "waktu_krs": "2026-10-16T10:15:00Z"
  }
}
```

### 9.2 `GET /api/v1/visit/:token`
* **Deskripsi:** Mengambil data ringkas pasien untuk formulir kunjungan rumah.
* **Authentication:** Validasi token URL.
* **Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "discharge_id": "8f3e1a2b-9c8d-4e5f-0a1b-2c3d4e5f6a7b",
    "nama_ibu": "Siti Aisyah",
    "alamat": "Jl. Melati No. 12, Kel. Gundih",
    "diagnosis_rs": "Post partum normal hari ke-2",
    "rekomendasi_rs": "Jaga kebersihan luka jahit, minum tablet tambah darah",
    "is_expired": false,
    "no_whatsapp_ibu": "+6281234567890",
    "diagnosis_perawatan": "Perawatan luka perineum derajat 2",
    "waktu_krs": "2026-10-16T10:15:00Z",
    "jadwal_kunjungan_ulang": "2026-10-22",
    "status_kunjungan": "PENDING",
    "status_kesehatan": "SEHAT",
    "laporan": null
  }
}
```

### 9.3 `POST /api/v1/visit/submit`
* **Deskripsi:** Menyimpan laporan hasil kunjungan rumah Bidan Kelurahan dan melakukan kalkulasi triase.
* **Request Body:**
```json
{
  "token_kunjungan": "a1b2c3d4e5f67890abcdef1234567890",
  "suhu_tubuh": 38.6,
  "perdarahan_abnormal": true,
  "nyeri_perut_hebat": true,
  "luka_berbau_infeksi": false,
  "pusing_muntah_lemas": true,
  "status_hasil": "ADA_MASALAH",
  "catatan_kebidanan": "Pasien mengeluh menggigil sejak pagi hari, lokia berdarah merah segar dan banyak.",
  "konfirmasi_jadwal_kontrol": "2026-10-19"
}
```
* **Response (200 OK):**
```json
{
  "success": true,
  "message": "Laporan kunjungan berhasil terekam. Sistem mendeteksi tanda bahaya nifas. Notifikasi darurat telah dipicu.",
  "data": {
    "status_sla": "VISITED_ON_TIME",
    "status_kesehatan": "TANDA_BAHAYA",
    "is_emergency_triggered": true
  }
}
```

### 9.4 `GET /api/v1/dashboard/analytics`
* **Deskripsi:** Mengambil ringkasan 10 kartu metrik dan data visualisasi grafik.
* **Headers:** `Authorization: Bearer <TOKEN_SUPABASE>` atau cookie sesi Supabase
* **Query Params:** `start_date`, `end_date`, `puskesmas_id`, `kelurahan_id`
* **Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "metrics": {
      "total_dipulangkan": 120,
      "kunjungan_tepat_waktu": 98,
      "persentase_tepat_waktu": 81.7,
      "tidak_dikunjungi": 8,
      "kunjungan_terlambat": 6,
      "komplikasi": 4,
      "tanda_bahaya": 3,
      "meninggal": 1,
      "sehat": 107,
      "dirawat_kembali": 5
    },
    "chart_series": [
      { "tanggal": "2026-10-10", "dipulangkan": 105, "tepat_waktu": 96, "tidak_kunjungan": 16, "terlambat": 8 },
      { "tanggal": "2026-10-16", "dipulangkan": 120, "tepat_waktu": 98, "tidak_kunjungan": 21, "terlambat": 12 }
    ]
  }
}
```

### 9.5 Endpoint Operasional
* `GET /api/v1/dashboard/export`: ekspor CSV sesuai filter dan kategori dashboard.
* `GET/POST /api/v1/wa/webhook`: pembaruan status pengiriman WhatsApp dari Meta.
* `GET/POST /api/cron`: pemrosesan SLA dan antrean WhatsApp; header `Authorization: Bearer <CRON_SECRET>`.
* `GET /api/health`: pemeriksaan kesehatan aplikasi dan koneksi database.

---

## 10. KEBUTUHAN NON-FUNGSIONAL (NFR)

* **Keamanan & Kerahasiaan Rekam Medis:**
  * Enkripsi data sensitif (NIK, riwayat diagnosis, nomor telepon) menggunakan standar AES-256 pada level database. Status implementasi: lihat §11.
  * Tautan akses kunjungan menggunakan token hash *cryptographically secure* dengan waktu kadaluarsa maksimal 7 hari. Status implementasi: lihat §11.
  * Penerapan HTTPS / TLS 1.3 pada seluruh endpoint jaringan.
* **Ketersediaan & Kehandalan (*Availability & Reliability*):**
  * Target *uptime* aplikasi minimal $99{,}9\%$ per bulan.
  * Penerapan mekanisme antrean *retry* otomatis pada pengiriman pesan WhatsApp (maksimal 3 kali percobaan ulang dengan *exponential backoff* jika gateway sedang sibuk).
* **Performa Sistem:**
  * Waktu pemuatan halaman dashboard $< 2\text{ detik}$ pada kondisi jaringan 4G standar.
  * Kapasitas pemrosesan simultan minimal 500 transaksi pemulangan pasien per jam tanpa degradasi performa.
* **Kompatibilitas Antarmuka:**
  * *Mobile-First Design* untuk modul pelaporan kunjungan rumah agar nyaman digunakan oleh bidan melalui *smartphone* berbasis Android dan iOS.

---

## 11. CATATAN STATUS IMPLEMENTASI & DEVIASI DIKETAHUI

Bagian ini mencatat selisih antara kebutuhan PRD dan implementasi saat ini. Deviasi keamanan tetap dianggap utang teknis, bukan spesifikasi baru.

| Area | Kondisi aktual | Status |
| :--- | :--- | :--- |
| Token kunjungan | Disimpan mentah di `tr_discharge.token_kunjungan` | Belum sesuai NFR token hash; perlu migrasi |
| Enkripsi nomor | `users.no_whatsapp` dan `log_notifikasi_wa.nomor_tujuan` masih plaintext | Sebagian; NIK, WA ibu, diagnosis, dan parameter template sudah terenkripsi |
| Penamaan kolom | `bidan_rs_id` menyimpan Bidan RS atau Bidan Koordinator penginput | Perlu rename atau kolom peran |
| `deadline_sla` | Nullable di skema walau selalu diisi trigger | Perlu `NOT NULL` setelah backfill |
| Kontrol ulang | Form kunjungan hanya mengonfirmasi tanggal; lokasi tidak dapat diubah | Sesuai kebutuhan saat ini; ubah bila lokasi harus bisa dikoreksi |
| Token kedaluwarsa | Bidan Kelurahan yang sudah login tetap dapat submit setelah 7 hari | Disengaja; akses anonim tetap ditolak |
| WA pasien gagal | Dikirim ke Bidan Kelurahan, fallback Kepala Puskesmas/Bidan Koordinator | Implementasi lebih luas dari §7.3 |