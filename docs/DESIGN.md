# DESIGN.md — Pedoman UI SI-NIFA

Status: **wajib dibaca** sebelum mengubah UI/frontend (halaman, komponen, mockup SVG).
Sumber kebenaran token: `web/src/app/globals.css`. Referensi pola layar aplikasi:
skill `design-taste-frontend` (`references/app-screens.md`), style **Accent ladder**,
`--keep palette,type` (palet dan Plus Jakarta Sans milik SI-NIFA).

## 1. Prinsip

- Satu ground (`kapas`), satu surface (`putih`), satu ink (`tinta`), satu aksen (`selat`).
  Aksen penuh hanya untuk tombol utama, link, dan penanda data/status; area memakai tint `selat-50`.
  Tidak ada keluarga aksen kedua.
- Permukaan datar. Tanpa gradient, glow, glass/backdrop blur, atau bayangan pada elemen diam.
  Bayangan hanya untuk yang benar-benar melayang: modal dan dropdown.
- Tanpa ikon di dalam kotak bertint, tanpa kartu fitur berikon, tanpa emoji, tanpa zebra striping,
  tanpa label uppercase ber-letter-spacing.
- Tabel: label header sentence case, angka `tabular-nums` rata kanan, nilai kosong `-`, nol ditulis `0`.
- Typeface: Plus Jakarta Sans (`--font-sans`/`--font-display`). Maksimal 3–4 ukuran per layar.
  Judul 18–24px, body 14–16px, label/sekunder 12–13px. Tidak ada teks di bawah 11px.
- Gerak hanya feedback (hover, focus, press, modal/dropdown buka-tutup). Layar aplikasi tidak
  memakai animasi masuk. Semua gerak punya fallback `prefers-reduced-motion`.
- Aksesibilitas: focus ring global (`:focus-visible`) tetap terlihat, target sentuh ≥ 44px,
  setiap kontrol punya label atau `aria-label`, urutan keyboard mengikuti urutan baca.
- State jujur: loading, kosong, error, dan nol dibangun untuk setiap blok.

## 2. Token

Ambil dari `web/src/app/globals.css`, jangan hardcode nilai baru di komponen.

| Peran | Token | Nilai |
| --- | --- | --- |
| Ground halaman | `kapas` | `#f3f6f5` |
| Surface panel/modal | `putih` | `#ffffff` |
| Border/rule | `garis` | `#dce5e3` |
| Ink utama | `tinta` | `#0e2a2f` |
| Ink sekunder | `tinta-redup` | `#3d5359` |
| Aksen | `selat` / `selat-tua` | `#0a6b5d` / `#064a40` |
| Tint aksen | `selat-50` | `#e3f2ee` |
| Fokus | `kunyit` | `#e8952b` |
| Bahaya | `bahaya` / `bahaya-50` | `#c42b3c` / `#fbe6e8` |
| Sukses | `aman` / `aman-50` | `#1d7a4c` / `#e3f3ea` |
| Peringatan | `waspada` / `waspada-50` | `#a65f00` / `#fdf0dc` |

Radius: panel/section `--radius-kaca` (20px), kontrol 12px (`rounded-xl`), pill penuh untuk status.
Tinggi kontrol: input/select 40–44px (di mobile 44px), tombol 36–44px.

## 3. Komponen reusable

### 3.1 Section panel
`bg-white`, `border 1px garis`, radius `--radius-kaca`, padding 20–24px, tanpa bayangan.
Judul section 18px semibold + satu kalimat keterangan `tinta-redup`. Jangan bungkus setiap bagian
dengan kartu tambahan di dalam panel.

### 3.2 Toolbar tabel
Satu baris di desktop: search di kiri, filter dropdown di tengah, ringkasan jumlah di kanan.
Di layar sempit toolbar membungkus ke beberapa baris; search menjadi full width.
- Search: input dengan ikon cari, placeholder menyebut kolom yang dicari
  (mis. "Cari nama, email, atau WhatsApp"). Debounce 300ms untuk query server; instan untuk data client.
- Filter: label terlihat di atas/beside kontrol, `<select>` native untuk kategori, combobox searchable
  (`PilihCari`) untuk daftar panjang Faskes pada form (mis. `/krs`). Dashboard memakai `<select>` native untuk filter wilayah (lihat §3.2 Dashboard). Selalu ada opsi "Semua". Semua filter digabung AND.
- Tombol "Hapus filter" muncul hanya bila ada filter aktif dan memakai tombol sekunder compact
  (border `garis`, teks `selat-tua`, tinggi minimal 44px), bukan teks bergaris bawah dan bukan warna bahaya.
- Perubahan search/filter mengembalikan halaman ke 1.
- Dashboard Data ibu nifas dan Laporan memakai toolbar yang selalu terlihat, bukan filter tersembunyi. Kategori, Kelurahan/Puskesmas, dan Periode memakai `<select>` native dengan label terlihat. Search hanya tampil di tab Data; tab Laporan tidak menampilkan search atau Kategori.
- Periode memakai preset (`7 hari terakhir`, `30 hari terakhir` default, `Bulan ini`, `Bulan lalu`) dan opsi `Pilih tanggal...`. Saat opsi itu dipilih, dua input tanggal (`Dari tanggal`, `Sampai tanggal`) dan tombol `Tampilkan`/`Batalkan` muncul di bawah toolbar, bukan di panel melayang. Filter aktif diringkas dalam kalimat biasa beserta `Hapus filter`.

### 3.3 Tabel
- Desktop ≥ 1024px: tabel penuh, **tidak boleh ada horizontal scroll**. Kolom dipadatkan,
  teks panjang di-truncate dengan `title`; jangan menambah `overflow-x-auto`.
- Di bawah 1024px: setiap baris menjadi kartu vertikal berisi semua field penting dan tombol aksi.
- Header tanpa background band, langsung di bawah garis panel; baris dipisah satu rule tipis.
- Kolom aksi kanan: tombol nyata, bukan daftar link `<details>`.
- Tinggi baris 48–56px untuk satu baris teks.
- Kolom `Alamat & wilayah` di Data ibu nifas menampilkan alamat di baris pertama dan `Kel. X · Puskesmas Y` di baris kedua. Format yang sama dipakai di kartu ponsel dan antrean `Menunggu kunjungan rumah`; pencarian daftar mencakup nama wilayah.

### 3.4 Pagination
20 baris per halaman, tetap. Ditampilkan di bawah tabel: `Sebelumnya` / `Berikutnya` dan
`1–20 dari 47`. Tombol nonaktif saat di ujung. Jangan memuat semua baris ke satu halaman.
Komponen bersama ada di `web/src/components/pagination.tsx` (dipakai admin, Riwayat, dan Data ibu nifas).

### 3.5 Modal
Pop-up card di atas overlay `tinta` transparan; lebar maksimal 560px, form 2 kolom di desktop,
1 kolom di mobile. Header: judul + tombol tutup. Footer kanan: `Batal` (sekunder) dan `Simpan` (primer).
- Klik backdrop/Esc/`Batal` menutup langsung bila form belum berubah.
- Bila form sudah berubah, tampilkan modal konfirmasi di atas modal edit (nested dialog) dengan judul
  "Buang perubahan?" dan pesan bahwa perubahan akan hilang. Tombol utama (merah, fokus utama):
  `Buang perubahan`; tombol sekunder: `Lanjut mengedit`. Klik luar/Esc/Batal memicu modal ini, bukan
  langsung menutup. Jangan memakai `window.confirm`.
- Fokus masuk ke modal saat dibuka, kembali ke pemicu saat ditutup.

### 3.6 Tombol
| Jenis | Gaya |
| --- | --- |
| Primer | fill `selat`, teks putih, satu per layar/modal |
| Sekunder | surface putih, border `garis`, teks `selat-tua` |
| Aksi baris | tombol kecil outline netral (`Edit akun`, `Nonaktifkan`/`Aktifkan`) |
| Bahaya | hanya untuk aksi destruktif yang dikonfirmasi; nonaktifkan akun memakai gaya netral + konfirmasi di modal/aksinya sendiri |

Tombol aksi di kolom Aksi selalu tombol, bukan teks tautan berderet.
"Hapus filter" tidak destruktif (hanya mereset filter tampilan), jadi memakai tombol sekunder compact.

### 3.7 Form
Label terlihat di atas field; wajib diberi tanda `*`; hint di bawah. Error ditampilkan dekat field
dan di ringkasan modal. Kata sandi memakai `InputSandi` yang sudah ada.
- Field faskes yang tidak relevan dengan role tidak dirender; field turunan (Puskesmas dari Kelurahan
  untuk Bidan Kelurahan) ditampilkan sebagai teks read-only, bukan input.
- Opsi combobox yang menentukan penugasan menyertakan konteks `Kec. X · Puskesmas Y`.
- Teks bantuan maksimal 1–2 kalimat: tindakan yang harus dilakukan + contoh konkret.
- Setelah pilihan berdampak (mis. kelurahan) tampilkan ringkasan konfirmasi langsung: kelurahan,
  puskesmas pembina, dan bidan kelurahan/penanggung jawab.
- Pada edit pasien, opsi kelurahan untuk non-Superadmin dibatasi ke puskesmas pasien; pindah
  kelurahan ke puskesmas lain hanya untuk Superadmin Dinkes.

### 3.8 Status & umpan balik
Pesan sukses/gagal memakai `role="status"` / `role="alert"`, latar tint `aman-50` / `bahaya-50`.
Status akun memakai pill `Aktif` (hijau) / `Nonaktif` (netral).

### 3.9 Tab form (segmented)
Tombol segmented dengan 4 opsi terlihat sekaligus; opsi aktif jelas (tint `selat-50`, teks
`selat-tua`, border `selat`), bukan dropdown. Dipakai untuk memilih satu dari beberapa form.

### 3.10 Riwayat kunjungan & wilayah
Panel read-only di detail pasien hanya tampil bila ada koreksi kelurahan; pasien normal tidak berubah.
Header memakai badge `Dikoreksi`. Timeline berisi kunjungan rumah (pelaksana, wilayah saat kunjungan,
status tepat waktu/terlambat, durasi setelah pulang) dan setiap koreksi wilayah (aktor, waktu,
kelurahan/puskesmas lama ke baru, alasan). Data koreksi dibaca lewat RPC sempit, bukan membuka tabel
audit langsung.

## 4. Pola halaman admin

### 4.1 `/admin`
- Header halaman, pesan status/error, peringatan cron/WA.
- **Satu section "Tambah data & akun"** berisi tab tombol:
  `Akun tenaga kesehatan` (default), `Puskesmas`, `Rumah sakit`, `Kelurahan`.
  Hanya satu form tampil; tinggi section mengikuti form aktif.
- **Tabel Akun tenaga kesehatan**:
  - Kolom: Nama, Email, WhatsApp, Role, Faskes, Status, **Dibuat**, Aksi.
  - Default sort: `created_at` baru → lama. `Dibuat` format tanggal + waktu WIB.
  - Search: nama, email, WhatsApp. Filter: Role, Faskes, Status. Faskes Bidan Kelurahan ditampilkan
    sebagai `Nama Kelurahan · Nama Puskesmas`; filter Puskesmas mencakup semua role di puskesmas itu.
  - Aksi: tombol `Edit akun` (modal) dan tombol terpisah `Nonaktifkan`/`Aktifkan`.
  - Modal `Edit akun`: nama, email, WhatsApp, role, field faskes sesuai role (Puskesmas untuk Kepala
    Puskesmas/Bidan Koordinator, RS untuk Bidan RS, Kelurahan untuk Bidan Kelurahan), **kata sandi baru
    (opsional, ≥ 8 karakter; kosong = tidak diubah)**. Untuk Bidan Kelurahan, Puskesmas pembina
    ditampilkan read-only dari kelurahan. Satu `Simpan`; audit mencatat `ubah` dan `reset_sandi`
    terpisah bila sandi diisi. Email diubah di Auth + tabel `users`. Bila akun Bidan Kelurahan masih
    memegang pasien aktif (`PENDING`/`NOT_VISITED`), ubah role dan nonaktifkan menampilkan peringatan
    jumlah pasien; aksi tetap boleh dilanjutkan agar akun bisa dinonaktifkan darurat.
  - Data akun di-fetch sekali di client (jumlah kecil), search/filter/pagination di client.
- **Tabel Tindakan admin** (jangan pakai kata "audit" di UI):
  - Kolom: Waktu, Admin, Tindakan, Target. Default sort: `created_at` baru → lama.
  - Search: nama admin. Filter: Admin (distinct `aktor_nama` dari log), Tindakan, Target.
  - Server-side query per halaman/filter di URL; tidak mem-fetch seluruh log.
  - 20 baris per halaman; tidak ada `.limit(50)`.

### 4.2 `/admin/master`
Tiga tabel terpisah (Puskesmas, RS, Kelurahan) memakai toolbar, pagination 20, modal edit, dan
aturan tanpa horizontal scroll yang sama. Edit memakai modal `Batal`/`Simpan` + konfirmasi buang
perubahan. Data master kecil → fetch sekali, filter/pagination client.
Perubahan puskesmas pembina pada kelurahan yang sudah dipakai data pasien ditolak server;
modal menampilkan hint bahwa perpindahan wilayah harus lewat migrasi backfill.

### 4.3 Mobile
Di bawah 1024px tabel menjadi daftar kartu; toolbar membungkus; modal full-width dengan margin 16px.
Tidak ada horizontal scroll di halaman.

### 4.4 Data & indeks
- Akun dan master: ambil sekali, filter/pagination di client.
- Tindakan admin: query Supabase dengan `range` + `count`, search/filter di SQL.
  Indeks yang ada: `log_audit_admin (created_at desc)`, `(aktor_id)`, dan indeks GIN trigram
  `aktor_nama` untuk pencarian teks `ilike` (migrasi `20261223043113_indeks_cari_tindakan_admin.sql`).
  Perubahan skema lewat migrasi.
- Data ibu nifas di Dashboard: query Supabase per halaman 20 baris + `count`, kategori dan search
  di SQL (`cari`), halaman di URL (`page`), reset ke 1 saat filter/search berubah.
- Perubahan email/sandi: update `users` lalu Auth; bila update Auth gagal, kembalikan seluruh
  baris `users` ke nilai sebelumnya (`sebelum`) sehingga tidak ada perubahan profil tanpa audit.
  Tampilkan error ke pengguna.

## 5. Checklist sebelum menyatakan UI selesai

- [ ] Tidak ada horizontal scroll pada 1024, 1280, 1440px (termasuk tabel 8 kolom).
- [ ] Mobile < 1024px memakai kartu, semua field dan aksi tetap ada.
- [ ] Tidak ada gradient, glow, glass, bayangan pada elemen diam, ikon dalam kotak tint, emoji.
- [ ] Tabel 20 baris/halaman, pagination Prev/Next, halaman reset ke 1 saat filter berubah.
- [ ] Search/filter berfungsi sesuai kolom; filter digabung AND; ada opsi Semua.
- [ ] Modal: Batal/Simpan kanan bawah, konfirmasi "Buang perubahan?" berupa modal nested saat dirty.
- [ ] Akun: kolom `Dibuat`, sort baru → lama, email bisa diubah, reset sandi opsional di Edit akun.
- [ ] Tindakan admin: label tanpa kata "audit".
- [ ] `tsc --noEmit`, `lint`, `build` lolos; perilaku diuji di browser/Playwright.
