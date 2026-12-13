# Template WhatsApp Cloud API (Meta)

Dibuat manual di WhatsApp Manager karena API menolak pembuatan template pada akun ini
(`SMB_ACCOUNT_NOT_ON_COEX`). Nama dan bahasa template didefinisikan di
`web/src/lib/wa/meta.ts`, sedangkan teks dan urutan parameter dibentuk di
`web/src/lib/wa/template.ts`. Kategori (UTILITY) diatur manual di WhatsApp Manager;
kalau diubah di sini, ubah juga di kode.

Kategori semua template: **UTILITY**, bahasa **id**.

## Template cadangan (`sinifa_*`)

Template lama yang diedit di tempat masuk re-review `PENDING` dan tidak bisa
dipakai selama itu. Karena itu cadangan dibuat sebagai template **baru**;
template lama (`simnifas_*`) tidak disentuh dan tidak dihapus. Body dan urutan
parameter cadangan identik dengan pasangannya di dokumen ini, hanya namanya
yang baru:

| Cadangan | Pasangan aktif | Parameter |
|---|---|---|
| `sinifa_assign_02` | `simnifas_assign_01` (bagian 1) | 13, urutan sama |
| `sinifa_remind_24h` | `simnifas_remind_24h` (bagian 3) | 5, urutan sama |
| `sinifa_alert_48h` | `simnifas_alert_48h` (bagian 4) | 6, urutan sama |
| `sinifa_assign_03` | `sinifa_assign_02`, tanpa baris tautan | 12, parameter terakhir (URL token) dibuang |
| `sinifa_remind_24h_02` | `sinifa_remind_24h`, tanpa baris tautan | 4, parameter terakhir (URL token) dibuang |
| `sinifa_alert_48h_02` | `sinifa_alert_48h`, tanpa baris tautan | 5, parameter terakhir (URL token) dibuang |

Varian tanpa tautan (`*_03`/`*_02`) diajukan 12 Desember 2026 via Graph API untuk verifikasi Meta yang lebih cepat; ketiganya berstatus `PENDING` saat dibuat. Konsekuensinya token kunjungan tidak terkirim lewat WA — penyerahan token butuh kanal lain sebelum varian ini dipakai. Nama di `meta.ts` hanya diganti setelah varian terkait `APPROVED`, disertai penyesuaian parameter di `template.ts`.

Ketiganya diajukan 12 Desember 2026 dan berstatus `PENDING` saat dokumen ini
ditulis. Aturan pakainya:

- Nama di `web/src/lib/wa/meta.ts` hanya diganti ke nama cadangan **setelah
  cadangan itu berstatus `APPROVED`**. Bila template lama yang disetujui lebih
  dulu, tidak ada perubahan kode.
- Jangan pernah mengedit template yang sedang dipakai di tempat; buat nama
  baru sebagai cadangan berikutnya.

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

Pesan otomatis SI-NIFA Kota Surabaya.
```

Contoh: Puskesmas Jemursari · RS Dr. Soetomo · Siti Aminah · 3578000000000001 ·
Jl. Raya Jemursari No. 1 · 6281234567890 · Preeklampsia ringan · Persalinan normal ·
Kontrol tekanan darah · 4 Desember 2026 14.00 WIB · 10 Desember 2026 · Puskesmas Jemursari ·
https://sinifa.app/visit/abc123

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

Pesan otomatis SI-NIFA Kota Surabaya.
```

Contoh: Siti Aminah · Jl. Raya Jemursari No. 1 · RS Dr. Soetomo · 4 Desember 2026 14.00 WIB ·
https://sinifa.app/visit/abc123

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

Pesan otomatis SI-NIFA Kota Surabaya.
```

Contoh: Siti Aminah · Jl. Raya Jemursari No. 1 · RS Dr. Soetomo · Dewi Lestari ·
4 Desember 2026 14.00 WIB · https://sinifa.app/visit/abc123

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

## Display name pengirim (nama untuk kontak yang belum disimpan)

Penerima yang belum menyimpan nomor pengirim hanya melihat nomor. Nama ini
adalah *display name* (`verified_name`) nomor tersebut, diatur di WhatsApp
Manager, **bukan** di kode dan bukan lewat endpoint `whatsapp_business_profile`.

Keputusan saat ini: **"SI-NIFA Surabaya"**. Penggantian kelak ke nama tanpa
kota (mis. "Monitoring Ibu Nifas SI-NIFA") memakai langkah yang sama: nama
nomor ditinjau ulang oleh Meta, template yang sudah `APPROVED` tidak berubah
status dan tidak perlu dibuat ulang, dan tidak ada perubahan kode.

Langkah mengganti (dilakukan manual pemilik akun Meta, bukan agen):

1. Masuk ke Meta Business Suite / WhatsApp Manager dengan akun pemilik WABA
   produksi `2201152160753381` (lihat `AGENTS.md` §5). Jangan memakai WABA
   SMB `2037515857165109` dan jangan mengganti nomor atau WABA.
2. Pilih akun WhatsApp tersebut, buka **Phone numbers**, pilih nomor produksi
   (`phone_number_id` produksi di `AGENTS.md` §5).
3. Edit **Display name**, isi `SI-NIFA Surabaya`, lalu *Submit for review*.
4. Tunggu status nama menjadi `APPROVED`. Selama masih `PENDING`, jangan
   ajukan ulang dan jangan andalkan nama baru sudah tampil.
5. Verifikasi lewat Graph API (token system user dengan scope
   `whatsapp_business_management`):
   `GET /{phone_number_id}?fields=verified_name,name_status`
   Nama berlaku hanya bila `verified_name` sudah sama dengan yang diajukan
   dan `name_status` adalah `APPROVED`.
6. Opsional, pastikan template aktif tidak berubah:
   `GET /{waba_id}/message_templates?status=APPROVED`

Catat di dokumen ini tanggal pengajuan, status terakhir, dan nama yang
berlaku, agar pergantian nama berikutnya tidak mengejutkan.

Status saat dokumen ini ditulis:

- Tanggal pengajuan: belum diajukan (pemilik akun menjalankan langkah di atas).
- Status: belum ada pengajuan; nama yang berlaku masih nama tampilan lama
  pada nomor produksi sampai `name_status` menjadi `APPROVED`.
