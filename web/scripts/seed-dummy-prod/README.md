# Seed 52 ibu dummy production — panduan menjalankan

Untuk proyek Supabase production `iczsoiqjzrlqlcjkyuku` (SI-NIFA).
Semua mutasi dijalankan pengguna, bukan agen.

## Cara command `.mjs` (utama, seperti input akun bidan)

Dari folder `web/`:

```bash
# Dry-run: hanya membaca master/akun production, tidak mengubah apa pun
node --env-file=.env.peserta-prod.local scripts/seed-dummy-prod.mjs

# Eksekusi: verifikasi folder backup ada, hapus SEMUA data ibu lama, lalu seed 52 dummy
node --env-file=.env.peserta-prod.local scripts/seed-dummy-prod.mjs --jalan --hapus

# Eksekusi revisi (disarankan): hapus hanya ibu (Dummy) lama — data asli aman, lalu seed ulang
node --env-file=.env.peserta-prod.local scripts/seed-dummy-prod.mjs --jalan --hapus-dummy
```

Skrip menolak berjalan bila host URL bukan project production, dan menolak
`--hapus` bila folder backup di langkah 1 belum ada. Output terakhir skrip
adalah hitungan kategori, jumlah sehat/emergency, RS terpakai, laporan,
alert, dan antrean WA — tempelkan output itu ke agen.

File `.sql` di folder ini adalah jalur alternatif lewat SQL Editor dengan
hasil yang sama; tidak perlu menjalankan keduanya.

## Urutan

1. **Pastikan backup sudah ada dan terverifikasi** di:
   `/home/primarizki/project/backup-prod-sebelum-dummy-2026-12-12T02-01-46-586Z/`
   (516K, berisi manifest + JSON semua tabel publik terkait + folder `schema-migrations/`).
   Jangan lanjut sebelum folder itu terlihat di File Explorer/terminal.
2. Di Supabase Dashboard → SQL Editor (project production), jalankan seluruh isi
   `01-hapus-data-ibu-lama.sql`. Ini menghapus 88 discharge lama beserta laporan,
   alert, dan log WA-nya (sekaligus satu transaksi).
3. Jalankan seluruh isi `02-seed-52-dummy.sql` (satu transaksi; template sementara
   `dummy_plan` terbuang otomatis). Bila ada assertion gagal, transaksi rollback
   dan hentikan — laporkan pesan errornya.
4. Jalankan `03-verifikasi.sql`, tempel seluruh outputnya ke agen untuk diperiksa.

## Yang dihasilkan seed

- 52 ibu `(Dummy)` komposisi revisi: 43 tepat waktu + 7 menunggu (umur KRS
  <48 jam; *pending* hanya di wilayah Bidan Kelurahan) + 1 terlambat
  (Gundih) + 1 tidak dikunjungi (Dupak) sebagai pengecualian segar.
  Umur KRS maksimum 72 jam.
- Semua `SEHAT`, tanpa alert darurat, tanpa antrean WA (insert SQL langsung
  melewati aplikasi; tidak ada trigger antrean WA di database).
- Penugasan bidan kelurahan dan deadline SLA dihitung trigger database existing.
- `waktu_krs` mayoritas <48 jam dari waktu seed dijalankan (kunjungan tepat
  waktu 6–30 jam setelah KRS); yang berstatus menunggu berada <48 jam —
  status itu alami kedaluwarsa: setelah deadline lewat tanpa laporan,
  statusnya menjadi tidak terpenuhi sesuai alur SLA normal.
- Wilayah Bikor tidak memiliki Bidan Kelurahan aktif di production (selain
  peserta rekap), jadi 24 ibu di wilayah itu berpenanggung jawab kosong —
  sesuai tampilan sistem "belum ada bidan kelurahan aktif di puskesmas ini".
- Kolom penginput (`bidan_rs_id`): wilayah BK diisi Bidan RS peserta RS asal
-  bila ada (9 RS peserta), selain itu superadmin aktif pertama; wilayah Bikor
-  diisi akun Bidan Koordinator puskesmas itu. Asal selalu RS (`rs_asal_id`
-  terisi, `puskesmas_asal_id` kosong) sesuai constraint satu asal.

## Rollback

Data lama hanya ada di backup JSON pada langkah 1. Restore bukan operasi
satu klik (urutan FK users → discharge → laporan) — bila diperlukan, minta
agen menyusun skrip restore dari folder backup tersebut.
