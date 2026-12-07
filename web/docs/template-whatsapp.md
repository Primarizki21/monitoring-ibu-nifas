# Template WhatsApp untuk Diajukan ke Meta

Ajukan di **WhatsApp Manager > Message templates > Create template**. Untuk setiap template:

- **Category:** Utility
- **Name:** sesuai kolom *Nama* (huruf kecil, persis)
- **Language:** Indonesian (`id`)
- **Body:** salin isi blok di bawah apa adanya (termasuk tanda `*` untuk huruf tebal)
- **Variable samples:** isi contoh nilai sesuai tabel. Gunakan contoh fiktif, jangan data pasien asli.
- Tanpa header, footer, maupun tombol.

Teks ini sama persis dengan `src/lib/wa/template.ts`. Jika teks diubah di salah satu tempat, ubah juga di tempat lain dan ajukan ulang template ke Meta.

## 1. nifas_penugasan_kunjungan

Dipakai untuk: `WA-ASSIGN-01`

```text
*[NOTIFIKASI MONITORING IBU NIFAS]*

Yth. Bidan Kelurahan & Kepala Puskesmas {{1}},

Pasien ibu nifas dipulangkan dari {{2}} dan memerlukan kunjungan rumah:
- Nama Ibu: {{3}}
- NIK: {{4}}
- Alamat: {{5}}
- No. WhatsApp: {{6}}
- Diagnosis Sebelum Pulang: {{7}}
- Diagnosis Perawatan: {{8}}
- Rekomendasi di Rumah: {{9}}

*BATAS KUNJUNGAN: maksimal 2x24 jam, sebelum {{10}}*
Kontrol ulang: {{11}} di {{12}}

Laporkan hasil kunjungan melalui tautan resmi: {{13}}

Terima kasih.
```

| Variabel | Contoh nilai |
|---|---|
| {{1}} | Puskesmas Gundih |
| {{2}} | RSUD Dr. Soetomo |
| {{3}} | Siti Aminah |
| {{4}} | 3578012345670001 |
| {{5}} | Jl. Gundih Gg. 3 No. 12, Bubutan |
| {{6}} | 6281234567890 |
| {{7}} | P1A0 post partum spontan |
| {{8}} | Observasi perdarahan |
| {{9}} | Kompres hangat payudara, minum obat tambah darah |
| {{10}} | 9 Desember 2026 10.00 WIB |
| {{11}} | 14 Desember 2026 |
| {{12}} | Puskesmas Gundih |
| {{13}} | https://nifas.example.id/visit/3f9c2a7b |

## 2. nifas_edukasi_ibu

Dipakai untuk: `WA-EDU-PASIEN`

```text
Halo Ibu {{1}},

Salam hangat dari Tim Layanan Kesehatan Ibu dan Anak Kota Surabaya. Kami siap mendampingi masa pemulihan Ibu setelah melahirkan.

Jangan lupa Kontrol Nifas ke {{2}} pada tanggal {{3}}.

Segera hubungi bidan atau faskes terdekat jika Ibu mengalami salah satu TANDA BAHAYA NIFAS:
1. Demam > 38°C
2. Perdarahan banyak dari jalan lahir
3. Nyeri hebat pada bagian perut
4. Bau tidak sedap atau nanah pada luka jahitan
5. Pusing berat, muntah terus-menerus, atau lemas ekstrem

Kontak Bidan Kelurahan pendamping: {{4}} ({{5}})

Bersama kita pastikan Ibu dan Bayi sehat, aman, dan sejahtera.
```

| Variabel | Contoh nilai |
|---|---|
| {{1}} | Siti Aminah |
| {{2}} | Puskesmas Gundih |
| {{3}} | 14 Desember 2026 |
| {{4}} | Bidan Rina |
| {{5}} | 6281298765432 |

## 3. nifas_pengingat_24jam

Dipakai untuk: `WA-REMIND-24H`

```text
*[PENGINGAT KUNJUNGAN NIFAS - SISA WAKTU 24 JAM]*

Kunjungan rumah untuk pasien berikut belum dilaporkan:
- Nama Ibu: {{1}}
- Alamat: {{2}}
- Dipulangkan dari: {{3}}

Batas waktu kunjungan: {{4}}

Laporkan hasil kunjungan melalui tautan: {{5}}

Terima kasih.
```

| Variabel | Contoh nilai |
|---|---|
| {{1}} | Siti Aminah |
| {{2}} | Jl. Gundih Gg. 3 No. 12, Bubutan |
| {{3}} | RSUD Dr. Soetomo |
| {{4}} | 9 Desember 2026 10.00 WIB |
| {{5}} | https://nifas.example.id/visit/3f9c2a7b |

## 4. nifas_eskalasi_48jam

Dipakai untuk: `WA-ALERT-48H`

```text
*[ESKALASI KETERLAMBATAN KUNJUNGAN NIFAS]*

Batas waktu kunjungan 2x24 jam telah TERLEWATI tanpa laporan:
- Nama Ibu: {{1}}
- Alamat: {{2}}
- Dipulangkan dari: {{3}}
- Bidan Kelurahan: {{4}}
- Batas waktu: {{5}}

Mohon Kepala Puskesmas segera memastikan kunjungan rumah dilakukan. Tautan laporan kunjungan: {{6}}

Terima kasih.
```

| Variabel | Contoh nilai |
|---|---|
| {{1}} | Siti Aminah |
| {{2}} | Jl. Gundih Gg. 3 No. 12, Bubutan |
| {{3}} | RSUD Dr. Soetomo |
| {{4}} | Bidan Rina |
| {{5}} | 9 Desember 2026 10.00 WIB |
| {{6}} | https://nifas.example.id/visit/3f9c2a7b |

## 5. nifas_peringatan_darurat

Dipakai untuk: `WA-EMERGENCY`

```text
*[PERINGATAN BAHAYA NIFAS - SEGERA TINDAK LANJUT]*

Ditemukan indikasi tanda bahaya pada pasien nifas binaan Anda:
- Nama Ibu: {{1}}
- Alamat: {{2}}
- No. WhatsApp: {{3}}
- Jenis Masalah: {{4}}
- Waktu Laporan: {{5}}

Bidan Kelurahan bersama Tim Puskesmas dimohon segera melakukan pemeriksaan langsung atau memfasilitasi rujukan cepat ke IGD faskes/RS terdekat.
```

| Variabel | Contoh nilai |
|---|---|
| {{1}} | Siti Aminah |
| {{2}} | Jl. Gundih Gg. 3 No. 12, Bubutan |
| {{3}} | 6281234567890 |
| {{4}} | Perdarahan banyak, demam 39°C |
| {{5}} | 8 Desember 2026 09.15 WIB |

## 6. nifas_nomor_pasien_tidak_valid

Dipakai untuk: `WA-PASIEN-GAGAL`

```text
Nomor WhatsApp pasien {{1}} tidak dapat dihubungi. Mohon lakukan pengecekan langsung saat kunjungan rumah.
```

| Variabel | Contoh nilai |
|---|---|
| {{1}} | Siti Aminah |

