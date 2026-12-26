# Usulan Perubahan PRD dari Audit Celah Aplikasi

Sumber: `docs/AUDIT_CELAH_APLIKASI.md` (9 Desember 2026). Butir di bawah **tidak bisa dikerjakan** tanpa perubahan PRD, karena `AGENTS.md` menetapkan PRD sebagai sumber kebenaran. Setiap butir menyebut bagian PRD yang berubah, usulan isi, dan dampaknya. Tim cukup menandai **Setuju / Tolak / Ubah** pada kolom keputusan.

| # | Audit | Bagian PRD | Usulan | Dampak teknis | Keputusan |
|---|---|---|---|---|---|
| P1 | C3 | §7.1, Tahap 4 | `T_visit` = **waktu kunjungan yang diisi bidan** (default saat ini, tidak boleh di masa depan atau sebelum KRS), bukan waktu tombol simpan. Waktu submit tetap disimpan terpisah untuk audit. | Kolom `waktu_submit`, field form, trigger SLA | |
| P2 | B2 | §7.1, Tahap 1, FR-01 | `T0` = **waktu ibu keluar RS** yang diisi penginput (default saat ini, maksimal mundur 48 jam). | Field form KRS, trigger `discharge_sebelum_insert` | |
| P3 | C1, C2 | §7.3 (dobel submit) | Laporan bisa **dikoreksi oleh pengirimnya dalam 1 jam**; setelah itu lewat Kepala Puskesmas. Semua koreksi tercatat. Triase dihitung ulang; alert yang batal karena koreksi ditandai "dibatalkan koreksi", bukan dihapus. | Tabel riwayat laporan, RLS, trigger triase | |
| P4 | C4 | Tahap 4, §5, §7.1 | Hasil kunjungan **"Tidak berhasil"** dengan alasan (tidak di rumah, alamat tidak ditemukan, pindah, menolak, dirawat, meninggal). Tidak menutup SLA; memberi tahu Kapus. | Enum baru, form, dashboard | Sebagian, 26 Desember 2026: alasan tidak di rumah, alamat tidak ditemukan, pindah, dan lainnya. Pemberitahuan lewat dashboard, tanpa WA. Dirawat dan meninggal tetap lewat "Perbarui kondisi ibu". |
| P5 | C5 | Tahap 4, AGENTS §3.5 | **Kunjungan lanjutan** (KF2–KF4 atau kunjungan ulang setelah tanda bahaya) dalam 42 hari. | Relasi kunjungan 1-ke-banyak, SLA per kunjungan | |
| P6 | C6 | Tahap 4, NFR token | Pengisi laporan via tautan wajib **memasukkan nama** (atau PIN bidan); `bidan_pelaksana_id` diisi dari pengguna login bila ada. | Field + kolom pengisi | |
| P7 | C7 | §7.2 | Tambah parameter klinis minimal: **tekanan darah** (≥ 160/110 → TANDA_BAHAYA), nadi, sesak napas, kejang, bengkak. Butuh persetujuan dokter/bidan Dinkes. | Form, trigger triase, template WA | |
| P8 | D1 | §6, AGENTS §5 | **Ibu bisa melapor tanda bahaya** lewat tautan di WA edukasi (formulir 5 gejala) → Red Alert + WA darurat. | Halaman publik bertoken, template WA edukasi baru (persetujuan Meta) | |
| P9 | D2, E3 | §6.1, FR-02, FR-04 | **Eskalasi ulang**: Red Alert terbuka 1 jam → ulang ke Kapus; 3 jam → Koordinator/Dinkes. Belum dikunjungi → pengingat harian sampai hari ke-7. | Template WA baru, cron SLA | |
| P10 | G2, E4 | §2.1 | Peran **Bidan Koordinator** (menerima eskalasi bersama Kapus), status bidan **Utama/Cadangan** per kelurahan, flag **admin faskes**. | Enum role, kolom, RLS, trigger penugasan | |
| P11 | B4, E6 | Tahap 1 ("mengunci bidan") | Kapus/Dinkes boleh **menugaskan ulang** bidan untuk pasien aktif; otomatis saat bidan dinonaktifkan (ke Cadangan). | Aksi + audit | |
| P12 | B1 | FR-01 | **Ubah data KRS** (nomor WA, alamat, kelurahan) dan **batalkan KRS** dengan alasan, oleh penginput/Kapus/Dinkes, tercatat di audit. Ubah nomor WA mengirim ulang WA edukasi. | Aksi + audit + antrean WA | |
| P13 | B6 | FR-01, NFR privasi | **Persetujuan ibu** (dihubungi via WA & pengolahan data kesehatan) wajib dicentang saat KRS, disimpan beserta waktu. | Kolom + field | |
| P14 | B7 | FR-01 | Ibu **tanpa NIK** dapat diinput dengan identitas pengganti (No. RM RS). | Validasi, deteksi readmission | |
| P15 | B8 | §5 | Data **bayi** minimal (jumlah, BB lahir) — bila Dinkes menghendaki. | Skema | |
| P16 | D4 | Tahap 6 | Mengubah status ke `TANDA_BAHAYA`/`MENINGGAL` secara manual **membuat Red Alert** (untuk TANDA_BAHAYA) dan **wajib alasan**; `MENINGGAL` memicu notifikasi AMP ke Dinkes. | Trigger/aksi | |
| P17 | D6, D7 | Tahap 5 | **RS asal diberi tahu** bila ibu yang dipulangkannya mengalami tanda bahaya; **rujukan** dicatat (tujuan, diterima/tidak). | Template WA, kolom rujukan | |

Butir audit yang **tidak** butuh perubahan PRD dikerjakan langsung (lihat PR tahap 3 dst.).

Catatan B3: PRD §2.2 memang membatasi pilot pada 6 kecamatan (15 Puskesmas, 15 RS), jadi 34 kelurahan **sesuai PRD**, bukan celah. Perluasan wilayah = perubahan §2.2.

## Usulan 24 Desember 2026: Kunjungan ke Faskes Tempat Ibu Melahirkan

Usulan dari pertanyaan Ketua Pengmas: menambahkan kolom/tahap kunjungan ibu nifas ke faskes tempat melahirkan (RS atau Puskesmas) sekitar 3 hari setelah pulang, sebelum kunjungan rumah oleh Bidan Kelurahan. Status: **belum disetujui, implementasi ditahan** sampai diskusi dengan tim dan Ketua Pengmas selesai.

| # | Bagian PRD | Usulan | Pertanyaan yang harus dijawab | Dampak teknis | Keputusan |
|---|---|---|---|---|---|
| P18 | §3 siklus hidup, §5/§7 alur kunjungan, §8 dashboard | Tambah pencatatan kunjungan faskes tempat ibu melahirkan (mirip KF1) sebagai data terpisah sebelum/selain kunjungan rumah 2×24 jam. | Apakah kunjungan faskes 3 hari menjadi syarat sebelum kunjungan rumah atau paralel? Siapa penginput (Bidan RS, bidan poli, atau puskesmas)? Apakah mengubah SLA 2×24 jam? Field apa yang dicatat? Apakah memicu WA/template baru? Bagaimana data pasien lama? | Kolom/tabel aditif nullable, form dan peran, trigger SLA/triase, dashboard/export, kemungkinan template WA; tidak boleh mengubah data berjalan bila belum diputuskan. | Menunggu |
