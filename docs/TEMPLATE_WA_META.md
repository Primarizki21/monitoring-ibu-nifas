# Template WhatsApp Cloud API (Meta)

Dibuat manual di WhatsApp Manager karena API menolak pembuatan template pada akun ini
(`SMB_ACCOUNT_NOT_ON_COEX`). Nama dan bahasa template didefinisikan di
`web/src/lib/wa/meta.ts`, sedangkan teks dan urutan parameter dibentuk di
`web/src/lib/wa/template.ts`. Kategori (UTILITY) diatur manual di WhatsApp Manager;
kalau diubah di sini, ubah juga di kode.

Kategori semua template: **UTILITY**, bahasa **id**.

---

## 1. `simnifas_assign_01`

```
[NOTIFIKASI MONITORING IBU NIFAS - KOTA SURABAYA]

Yth. Bidan Kelurahan & Kepala Puskesmas {{1}},

Terdapat pasien ibu nifas baru yang dipulangkan dari {{2}} dan memerlukan kunjungan rumah:

- Nama Ibu: {{3}}
- NIK: {{4}}
- Alamat Lengkap: {{5}}
- No. WhatsApp: {{6}}
- Diagnosis Sebelum Pulang: {{7}}
- Diagnosis Perawatan: {{8}}
- Rekomendasi di Rumah: {{9}}

BATAS WAKTU KUNJUNGAN: Maksimal 2x24 Jam (Sebelum {{10}})
Jadwal Kunjungan Ulang: {{11}} di {{12}}

Segera lakukan kunjungan rumah dan laporkan hasilnya melalui tautan resmi berikut:
{{13}}

Pesan otomatis SIM-NIFAS Kota Surabaya.
```

Contoh: Puskesmas Jemursari · RS Dr. Soetomo · Siti Aminah · 3578000000000001 ·
Jl. Raya Jemursari No. 1 · 6281234567890 · Preeklampsia ringan · Persalinan normal ·
Kontrol tekanan darah · 4 Desember 2026 14.00 WIB · 10 Desember 2026 · Puskesmas Jemursari ·
https://app.example.go.id/visit/abc123

## 2. `simnifas_edu_pasien`

```
Halo Ibu {{1}},

Salam hangat dari Tim Layanan Kesehatan Ibu dan Anak Kota Surabaya. Kami siap mendampingi masa pemulihan Ibu pasca-melahirkan.

Jangan lupa untuk melakukan Kunjungan Ulang (Kontrol Nifas) ke {{2}} pada:
Tanggal: {{3}}

Segera hubungi bidan atau faskes terdekat jika Ibu merasakan salah satu TANDA BAHAYA NIFAS berikut:
1. Demam > 38°C
2. Perdarahan banyak dari jalan lahir
3. Nyeri hebat pada bagian perut
4. Bau tidak sedap atau cairan nanah pada luka jahitan
5. Pusing berat, muntah terus-menerus, atau lemas ekstrem

Kontak Bidan Kelurahan Pendamping Anda:
Bidan {{4}} dengan nomor {{5}}

Bersama Kita Pastikan Ibu dan Bayi Sehat, Aman, dan Sejahtera.
```

Contoh: Siti Aminah · Puskesmas Jemursari · 10 Desember 2026 · Dewi Lestari · 6281234567890

## 3. `simnifas_remind_24h`

```
[PENGINGAT KUNJUNGAN NIFAS - SISA WAKTU 24 JAM]

Kunjungan rumah untuk pasien berikut belum dilaporkan:
- Nama Ibu: {{1}}
- Alamat Lengkap: {{2}}
- Dipulangkan dari: {{3}}

Batas waktu kunjungan: {{4}}

Laporkan hasil kunjungan melalui tautan berikut:
{{5}}

Pesan otomatis SIM-NIFAS Kota Surabaya.
```

Contoh: Siti Aminah · Jl. Raya Jemursari No. 1 · RS Dr. Soetomo · 4 Desember 2026 14.00 WIB ·
https://app.example.go.id/visit/abc123

## 4. `simnifas_alert_48h`

```
[ESKALASI KETERLAMBATAN KUNJUNGAN NIFAS]

Batas waktu kunjungan 2x24 jam telah TERLEWATI tanpa laporan:
- Nama Ibu: {{1}}
- Alamat Lengkap: {{2}}
- Dipulangkan dari: {{3}}
- Bidan Kelurahan: {{4}}
- Batas waktu: {{5}}

Mohon Kepala Puskesmas segera memastikan kunjungan rumah dilakukan.
Tautan laporan kunjungan:
{{6}}

Pesan otomatis SIM-NIFAS Kota Surabaya.
```

Contoh: Siti Aminah · Jl. Raya Jemursari No. 1 · RS Dr. Soetomo · Dewi Lestari ·
4 Desember 2026 14.00 WIB · https://app.example.go.id/visit/abc123

## 5. `simnifas_emergency`

```
[PERINGATAN BAHAYA NIFAS - SEGERA TINDAK LANJUT]

Ditemukan indikasi tanda bahaya pada pasien nifas binaan Anda:
- Nama Ibu: {{1}}
- Alamat Lengkap: {{2}}
- No. WhatsApp: {{3}}
- Jenis Masalah: {{4}}
- Waktu Laporan: {{5}}

Instruksi: Bidan Kelurahan bersama Tim Puskesmas dimohon segera melakukan pemeriksaan fisik langsung atau memfasilitasi rujukan cepat ke IGD Faskes/RS terdekat!
```

Contoh: Siti Aminah · Jl. Raya Jemursari No. 1 · 6281234567890 · Demam 39 derajat ·
4 Desember 2026 14.00 WIB

## 6. `simnifas_pasien_gagal`

```
Nomor WA Pasien {{1}} tidak valid. Mohon lakukan pengecekan langsung saat kunjungan rumah.
```

Contoh: Siti Aminah
