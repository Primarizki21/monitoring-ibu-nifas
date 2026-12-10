# Audit Celah Alur Aplikasi SI-NIFA

Tanggal audit: 9 Desember 2026 · Kode: branch `main` @ `2e46548` · Database: Supabase produksi `iczsoiqjzrlqlcjkyuku`

Tingkat:
- **P0 (Kritis)** — bahaya bagi data pasien atau keselamatan ibu; perbaiki sebelum dipakai sungguhan.
- **P1 (Tinggi)** — alur kerja macet atau informasi menyesatkan; perbaiki sebelum pilot.
- **P2 (Sedang)** — menyulitkan pengguna; perbaiki saat pilot.
- **P3 (Rendah)** — penyempurnaan.

Peran yang ada sekarang: `BIDAN_RS`, `BIDAN_KELURAHAN`, `KEPALA_PUSKESMAS`, `SUPERADMIN_DINKES`.

---

## A. Navigasi & tombol kembali

| # | Tingkat | Celah | Lokasi | Usulan |
|---|---|---|---|---|
| A1 | P1 | **Halaman laporan kunjungan tidak punya tombol kembali / header sama sekali.** Bidan yang membuka dari dashboard (login) tidak bisa kembali ke dashboard kecuali tombol back browser. | `src/app/visit/[token]/page.tsx` | Tambahkan tombol "Kembali" (ke dashboard bila login, ke detail pasien bila dari sana). Bila tidak login, tampilkan tautan "Masuk ke SI-NIFA". |
| A2 | P1 | **Setelah laporan kunjungan terkirim**, satu-satunya tombol "Lihat ringkasan laporan". Tidak ada "Kembali ke daftar pasien" / "Selesai". | `form-kunjungan.tsx` | Tambahkan tombol ke dashboard (login) dan ke detail pasien. |
| A3 | P2 | **Setelah KRS tersimpan**, hanya ada "Catat pasien berikutnya". Tidak ada "Lihat pasien ini" atau "Ke dashboard". | `src/app/krs/form-krs.tsx` | Tambahkan tautan ke `/dashboard/pasien/{id}` dan ke dashboard. |
| A4 | P2 | **Formulir KRS bertahap tidak memperingatkan saat ditinggal.** Ketuk menu lain/back → isian hilang tanpa konfirmasi. Langkah pertama tidak punya tombol "Batal". | `form-krs.tsx` | Konfirmasi `beforeunload` + simpan draf sementara (sessionStorage). |
| A5 | P2 | **Logo di header mengarah ke landing page publik (`/`)**, bukan ke halaman kerja. Pengguna yang login "terlempar" ke beranda pemasaran. | `src/components/header.tsx` | Logo → `halamanAwal(role)` saat login. |
| A6 | P2 | **Halaman error tidak punya tautan ke beranda/dashboard**, hanya "Coba lagi". | `src/app/error.tsx` | Tambahkan "Kembali ke dashboard". |
| A7 | P3 | **Pindah tab dashboard ("Hari ini/Data/Laporan") menambah riwayat browser**; tombol back ponsel kembali antar-tab dulu sebelum keluar dashboard. Perlu dicek apakah ini yang diharapkan pengguna. | `dashboard/tampilan.tsx` | Uji dengan bidan; bila membingungkan, pakai `replaceState`. |
| A8 | P3 | **Kepala Puskesmas tidak punya menu bawah di ponsel** (menu hanya 1 item → disembunyikan). Tidak ada akses cepat ke "Keluar" selain ikon kecil di header. | `header.tsx` | Tetap tampilkan bar bawah, atau tambah menu profil. |

## B. Alur KRS (pemulangan pasien)

| # | Tingkat | Celah | Lokasi | Usulan |
|---|---|---|---|---|
| B1 | P0 | **Data KRS tidak bisa diedit atau dibatalkan.** Salah ketik nomor WA / alamat / kelurahan → WA ke ibu gagal, bidan salah tugas, dan tidak ada cara memperbaiki dari aplikasi. | tidak ada fitur | Halaman "Ubah data pasien" (dengan audit log) + "Batalkan KRS" (alasan wajib). |
| B2 | P1 | **Waktu KRS selalu = waktu input.** Bila RS menginput terlambat (ibu pulang kemarin), batas 48 jam dihitung dari jam input, bukan jam ibu benar-benar pulang. | trigger `discharge_sebelum_insert`, `dischargeSchema` | Tambahkan field "Waktu pulang" (default sekarang, maks. mundur 48 jam). |
| B3 | P1 | **Master wilayah baru 34 kelurahan & 15 RS.** Surabaya punya ±153 kelurahan; ibu dari kelurahan atau RS di luar daftar tidak bisa diinput. | `m_kelurahan`, `m_rumah_sakit` | Lengkapi master se-Surabaya atau batasi pilot secara eksplisit di UI. |
| B4 | P1 | **Kelurahan tanpa bidan aktif → pasien tanpa penanggung jawab permanen.** Saat bidan dibuat kemudian, pasien lama tidak ikut ditugaskan; pengingat 24 jam dilewati. | trigger + `sla.ts` | Fitur "Tugaskan bidan" oleh Kapus/Dinkes + penugasan ulang otomatis saat akun bidan dibuat. |
| B5 | P1 | **Pesan sukses menyatakan "Kepala Puskesmas telah diberi tahu" walau tidak ada akun Kapus aktif atau WA gagal.** | `api/v1/discharge/route.ts` | Pesan berdasarkan hasil nyata; tampilkan peringatan bila puskesmas belum punya Kapus. |
| B6 | P1 | **Tidak ada persetujuan (consent) ibu** untuk dihubungi via WhatsApp dan untuk pengolahan data kesehatan (UU PDP). | `form-krs.tsx` | Kotak centang "Ibu menyetujui…" wajib, disimpan beserta waktu. |
| B7 | P2 | **Readmission hanya dideteksi lewat NIK < 40 hari**; ibu tanpa NIK (WNA, belum punya KTP) tidak bisa diinput (NIK wajib 16 digit). | `validasi.ts` | Opsi "Tidak punya NIK" dengan identitas pengganti. |
| B8 | P2 | **Data bayi tidak dicatat sama sekali** (jumlah bayi, kondisi, BBLR). Kunjungan nifas umumnya sekaligus kunjungan neonatus. | skema | Pertimbangkan bersama bidan/Dinkes. |
| B9 | P3 | Alamat dan nama ibu tidak dienkripsi (NIK, WA, diagnosis sudah). | trigger | Pertimbangkan enkripsi alamat. |

## C. Alur kunjungan bidan kelurahan

| # | Tingkat | Celah | Lokasi | Usulan |
|---|---|---|---|---|
| C1 | P0 | **Laporan kunjungan hanya bisa dikirim sekali dan tidak bisa dikoreksi.** Salah centang "perdarahan" → status TANDA BAHAYA + WA darurat permanen; salah suhu tidak bisa dibetulkan. | `tr_home_visit.discharge_id` unik | Jendela koreksi (mis. 1 jam) atau "Ajukan koreksi" ke Kapus, dengan audit. |
| C2 | P0 | **Tidak ada konfirmasi sebelum kirim**, padahal kiriman memicu WA darurat ke Kapus dan tidak bisa dibatalkan. | `form-kunjungan.tsx` | Layar ringkasan "Periksa lagi" sebelum simpan. |
| C3 | P1 | **Waktu kunjungan = waktu tombol ditekan.** Bidan yang berkunjung di lokasi tanpa sinyal dan mengisi malam hari tercatat terlambat/melewati 48 jam. | `kunjunganSchema` | Field "Waktu kunjungan" (default sekarang, tidak boleh di masa depan / sebelum KRS). |
| C4 | P1 | **Tidak ada hasil "kunjungan tidak berhasil"**: ibu tidak di rumah, pindah alamat, alamat tidak ditemukan, menolak, dirawat lagi, meninggal. Bidan terpaksa tidak melapor → tercatat "tidak dikunjungi" dan dieskalasi. | form & skema | Pilihan status kunjungan gagal + catatan, tidak menutup kasus, memicu tindak lanjut. |
| C5 | P1 | **Hanya satu kunjungan per ibu.** Kunjungan nifas KF2–KF4 / kunjungan lanjutan setelah tanda bahaya tidak bisa dicatat. | skema | Tabel kunjungan 1-ke-banyak (KF1–KF4). |
| C6 | P1 | **Siapa pun yang memegang tautan WA bisa mengisi laporan.** Tautan diteruskan ke grup → orang lain bisa mengirim laporan atas nama bidan; `bidan_pelaksana_id` diisi otomatis dengan bidan yang ditugaskan, bukan pengisi sebenarnya. | `api/v1/visit/submit` | Minta nama pengisi / PIN bidan, atau wajibkan login untuk mengirim (tautan cukup untuk membaca). |
| C7 | P1 | **Pemeriksaan klinis terbatas pada 5 tanda.** Tidak ada tekanan darah (preeklamsia pascasalin), nadi, kejang, sesak napas, bengkak, masalah payudara/ASI, skrining depresi pascasalin, kondisi bayi. | form & trigger | Tentukan bersama bidan/dokter Dinkes; minimal tekanan darah. |
| C8 | P2 | **Teks setelah kirim darurat berbunyi "Kepala Puskesmas sudah menerima peringatan"** walau WA belum terkirim/gagal. Juga banner di form menyebut hanya Kapus, padahal WA juga ke bidan. | `form-kunjungan.tsx` | "Peringatan sedang dikirim ke …" + status nyata di detail pasien. |
| C9 | P2 | **Tidak ada penyimpanan draf/offline.** Sinyal hilang saat kirim → error; muat ulang halaman → isian hilang. | `form-kunjungan.tsx` | Simpan draf di localStorage, kirim ulang otomatis. |
| C10 | P2 | **Jadwal kontrol ulang di laporan kunjungan boleh tanggal lampau** (form KRS sudah membatasi, form kunjungan belum). | `validasi.ts`, `form-kunjungan.tsx` | Validasi tanggal ≥ hari ini. |
| C11 | P3 | Tautan WA di halaman kunjungan tidak menyertakan pesan pembuka. | | `wa.me/...?text=` |

## D. Tanda bahaya & tindak lanjut darurat

| # | Tingkat | Celah | Lokasi | Usulan |
|---|---|---|---|---|
| D1 | P0 | **Ibu tidak bisa melapor tanda bahaya sendiri.** WA satu arah; balasan ibu diabaikan webhook. Laporan hanya lewat telepon langsung ke bidan, tidak tercatat. | `api/v1/wa/webhook` | Tautan "Lapor tanda bahaya" di WA edukasi (dibahas terpisah). |
| D2 | P0 | **Red Alert yang tidak ditangani tidak dieskalasi lagi.** Tidak ada pengingat bila alert terbuka berjam-jam; tidak ada eskalasi ke Dinkes/Bidan Koordinator. | `sla.ts` | Eskalasi berjenjang: 1 jam → Kapus lagi, 3 jam → Koordinator/Dinkes. |
| D3 | P1 | **Alert bisa ditandai selesai tanpa catatan tindakan** dan tanpa konfirmasi; siapa yang menandai tidak ditampilkan. | `dashboard/pasien/[id]/page.tsx` | Catatan wajib + tampilkan nama & waktu. |
| D4 | P1 | **Mengubah kondisi ibu ke "Tanda bahaya"/"Meninggal" dari detail pasien tidak membuat alert, tidak mengirim WA, dan tidak tercatat siapa yang mengubah.** | `ubahStatus` | Buat alert + audit log; status "Meninggal" wajib alasan & memicu AMP. |
| D5 | P1 | **Aksi server di detail pasien gagal diam-diam** (RLS menolak → tidak ada pesan). | `selesaikanAlert`, `ubahStatus` | Tampilkan pesan sukses/gagal. |
| D6 | P2 | **Bidan RS / RS asal tidak diberi tahu** bila ibu yang mereka pulangkan mengalami tanda bahaya atau dirujuk balik. | | Notifikasi ke RS asal (opsional). |
| D7 | P2 | Tidak ada pencatatan **rujukan** (dirujuk ke mana, diterima atau tidak). | skema | Field rujukan pada tindak lanjut alert. |

## E. WhatsApp, SLA & eskalasi

| # | Tingkat | Celah | Lokasi | Usulan |
|---|---|---|---|---|
| E1 | P0 | **WA ke bidan/Kapus yang gagal tidak diketahui siapa pun.** Tidak ada tampilan log WA di aplikasi; tugas bisa tidak pernah sampai ke bidan. | tidak ada UI | Indikator status WA di detail pasien + panel "WA gagal" untuk Dinkes/Kapus. |
| E2 | P1 | **Setiap kegagalan WA ke ibu dianggap "nomor pasien tidak valid"**, termasuk kegagalan konfigurasi Meta (contoh nyata 9 Des: kode 131030 → bidan diberi tahu nomor ibu salah). | `wa/worker.ts` | Hanya kode error penerima (mis. 131026) yang memicu WA-PASIEN-GAGAL. |
| E3 | P1 | **Eskalasi 48 jam hanya sekali.** Setelah itu ibu yang tetap tidak dikunjungi (hari 3, 5, 7) tidak memicu apa-apa. | `sla.ts` | Eskalasi ulang harian / ke Dinkes. |
| E4 | P1 | **Eskalasi belum ke Bidan Koordinator** (peran belum ada) dan tidak ada fallback bila puskesmas tanpa Kapus aktif → tidak ada yang menerima. | `sla.ts` | Peran Koordinator + fallback ke Dinkes. |
| E5 | P1 | **Pesan WA tugas berisi NIK lengkap** dan diagnosis; tersimpan di ponsel pribadi bidan/Kapus selamanya. | `waAssign01` | Samarkan NIK (4 digit terakhir), detail lewat tautan. |
| E6 | P2 | **Bidan cuti/nonaktif tetap memegang pasiennya**; pasien aktif tidak dipindah. | admin | Saat menonaktifkan bidan, minta pengalihan pasien ke bidan Cadangan. |
| E7 | P2 | Ibu menerima **nomor WA pribadi Kapus** bila kelurahan belum punya bidan. | `discharge/route.ts` | Pakai nomor operasional puskesmas. |
| E8 | P2 | Cron berjalan tiap menit tanpa pemantauan; bila cron mati, pengingat & eskalasi berhenti diam-diam. | pg_cron | Health check cron + alert ke admin. |

## F. Dashboard & data

| # | Tingkat | Celah | Lokasi | Usulan |
|---|---|---|---|---|
| F1 | P1 | **Daftar pasien hanya 100 baris terbaru dan filter bawaan 30 hari.** Ibu yang belum dikunjungi tapi KRS-nya > 30 hari lalu hilang dari antrean "Hari ini". | `dashboard/page.tsx`, `data/dashboard.ts` | Antrean "belum dikunjungi" tanpa batas tanggal; paginasi tab Data. |
| F2 | P1 | **Tidak ada pencarian** nama/NIK/nomor WA. Mencari satu ibu harus menggulir. | `tampilan.tsx` | Kolom cari. |
| F3 | P2 | Dashboard tidak menunjukkan **ibu tanpa bidan** sebagai kategori tersendiri. | | Kartu "Belum ada bidan". |
| F4 | P2 | Bidan RS melihat dashboard seluruh puskesmas (filter puskesmas) — perlu dipastikan cakupan datanya memang dikehendaki. | `dashboard/page.tsx` | Konfirmasi kebijakan. |
| F5 | P3 | Waktu "diperbarui" tidak menyegar otomatis kecuali ada alert realtime. | | |

## G. Akun & admin

| # | Tingkat | Celah | Lokasi | Usulan |
|---|---|---|---|---|
| G1 | P1 | **Tidak ada "Lupa kata sandi"** di halaman login; semua reset lewat admin Dinkes. | `login/page.tsx` | Reset via email Supabase atau alur minta-reset ke admin faskes. |
| G2 | P1 | **Belum ada: status Utama/Cadangan, Bidan Koordinator, admin faskes** (sudah diputuskan, belum dibangun). | skema | Pekerjaan skema akun. |
| G3 | P2 | Admin faskes belum ada → semua akun bergantung pada satu admin Dinkes. | | |
| G4 | P2 | Tidak ada halaman profil (ganti sandi sendiri, ganti nomor WA sendiri). | | |
| G5 | P3 | Tidak ada batas percobaan login yang terlihat / penguncian akun selain bawaan Supabase. | | Aktifkan proteksi Supabase. |

## H. Keamanan & privasi

| # | Tingkat | Celah | Lokasi | Usulan |
|---|---|---|---|---|
| H1 | P0 | **Fungsi `cek_krs_terakhir(nik)` bisa dipanggil tanpa login** (terverifikasi: HTTP 200 dengan kunci anon publik). Siapa pun yang tahu NIK seseorang bisa mengetahui nama ibu dan bahwa ia baru melahirkan/dipulangkan. | Supabase RPC | `revoke execute ... from anon, authenticated`; hanya `service_role`. |
| H2 | P0 | **Halaman tautan kunjungan menampilkan data pasien (nama, alamat, nomor WA, diagnosis) kepada siapa pun yang memegang tautan, bahkan setelah tautan kedaluwarsa dan setelah laporan terkirim — tanpa batas waktu.** | `visit/[token]/page.tsx` | Setelah kedaluwarsa/terkirim, sembunyikan data pribadi kecuali login. |
| H3 | P1 | Fungsi `SECURITY DEFINER` lain bisa dipanggil `anon`/`authenticated` (`profil_saya`, `boleh_lihat_discharge`, trigger function). `dekripsi_nifas_banyak` bisa dipanggil semua pengguna login. | Supabase Advisor | Cabut hak eksekusi yang tidak perlu. |
| H4 | P1 | **Proteksi kata sandi bocor (HaveIBeenPwned) belum aktif.** | Supabase Auth | Aktifkan di dashboard Supabase. |
| H5 | P1 | **Lingkungan lokal memakai database produksi.** Uji coba di lokal mengubah data nyata dan bisa mengirim WA sungguhan. | `.env.local` | Supabase branch/lokal untuk pengembangan. |
| H6 | P1 | **Data demo 72 pasien masih di database produksi**, bercampur dengan data uji nyata. | DB | Bersihkan sebelum pilot. |
| H7 | P2 | Tidak ada audit log untuk akses/ubah data pasien (hanya audit admin). | | Audit baca/ubah data pasien. |
| H8 | P2 | `pg_net` di schema public; `set_updated_at` tanpa `search_path`. | Advisor | Perbaiki sesuai saran Supabase. |
| H9 | P2 | Halaman `/privasi` belum ditinjau pihak Dinkes; belum ada mekanisme permintaan hapus data oleh ibu. | | |

## I. Operasional

| # | Tingkat | Celah | Usulan |
|---|---|---|---|
| I1 | P1 | Belum ada panduan pengguna untuk bidan, Kapus, admin. | Panduan 1 halaman per peran + video singkat. |
| I2 | P1 | Belum ada kontak dukungan yang jelas (pesan error menyuruh "hubungi admin Dinkes" tanpa nomor). | Cantumkan nomor/WA helpdesk. |
| I3 | P2 | Belum ada pemantauan error (Sentry/Vercel alert) & laporan harian untuk Dinkes. | |
| I4 | P2 | Uji ujung-ke-ujung dengan WA nyata belum pernah berhasil (WA masih nomor uji Meta). | Setelah nomor asli aktif. |

---

## Urutan perbaikan yang disarankan

1. **Segera (keamanan data):** H1, H2, H3, H4, H6.
2. **Sebelum pilot (alur inti):** A1, A2, B1, B2, B4, B5, B6, C1, C2, C3, C4, C6, D2, D3, D4, E1, E2, E3, F1, G2.
3. **Saat pilot:** sisanya P2, termasuk navigasi (A3–A7), draf offline, pencarian, notifikasi RS.
4. **Butuh keputusan klinis Dinkes:** B8, C5, C7, D6, D7.
