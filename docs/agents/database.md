# Database, Skema, dan Migrasi Supabase

Rujukan detail untuk aturan database/production di `AGENTS.md`.

## Prinsip skema & query

- **Integrity & FK indexes**: semua Foreign Key wajib memiliki indeks untuk mencegah *table lock* dan *slow join*.
- **Composite indexing**: buat indeks gabungan sesuai urutan selektivitas query (mis. `puskesmas_id`, `waktu_krs desc`).
- **Agregasi di mesin database**: hitung metrik/analitik di level SQL/RPC (`count(*) filter (...)`), jangan menarik ribuan baris mentah untuk di-loop di Node.js/Python.
- Aturan wilayah/integritas data (batas pindah kelurahan, larangan pindah puskesmas pada master terpakai, koreksi setelah kunjungan, penugasan ulang) ditegakkan di RPC/trigger database, bukan hanya UI/server action. `ubah_data_ibu` lintas puskesmas dan setelah laporan hanya untuk `SUPERADMIN_DINKES`. Penugasan ulang pasien tanpa bidan lewat RPC `tugaskan_pasien_tanpa_bidan` (dilarang update massal per `puskesmas_id`).
- Agent wajib membaca `skill://database-schema-designer` dan `skill://database-migrations` sebelum menyentuh tabel, skema, indeks, query performa, atau file migrasi SQL.

## Membuat perubahan skema

- Setiap perubahan skema wajib lewat berkas migrasi baru via CLI: `cd web && npx supabase migration new <nama_migrasi>` (atau format timestamp standar di `web/supabase/migrations/`).
- **Non-destruktif dan backward-compatible**: gunakan `IF NOT EXISTS`, jangan menambah `NOT NULL` tanpa `DEFAULT` pada tabel berisi data, dilarang `DROP TABLE`/`DROP COLUMN`/`TRUNCATE` sembarangan.
- Pisahkan DDL (struktur) dan DML (backfill/perbaikan data) ke migrasi terpisah.
- Sebelum meminta pengguna menjalankan push, agent wajib memverifikasi ulang seluruh sintaks SQL dan memaparkan bukti keamanan (tanpa query aneh, tanpa potensi kehilangan data, kompatibel dengan data berjalan).
- Data master/fakta lapangan yang belum diverifikasi pengguna wajib ditandai eksplisit di seed/migrasi; jangan menghapus penanda itu atau mengubah/menonaktifkan master agar cocok dengan daftar yang belum lengkap.

## Hosted vs lokal

- Project Supabase hosted aktif: **`iczsoiqjzrlqlcjkyuku`** (`sim-nifas`). Jangan menargetkan project lain tanpa konfirmasi pengguna.
- Database hosted adalah **production**. Agent **DILARANG** melakukan mutasi apa pun terhadapnya — `INSERT`, `UPDATE`, `DELETE`, DDL, `apply_migration`, `db push`, RPC/function call yang menulis, perubahan Auth/RLS/storage, backfill — kecuali pengguna memberi izin eksplisit untuk aksi spesifik tersebut di tugas yang sedang berjalan. Izin tugas sebelumnya tidak berlaku; kata umum seperti "perbaiki", "cek", "deploy" bukan izin mutasi.
- Sebelum mutasi production (izin sudah ada), paparkan: database & project ref target, SQL/query persis (tanpa data pasien/kredensial), tabel & estimasi baris terdampak, efek samping, reversibilitas, rencana rollback/backup, dan cara verifikasi. Setelahnya laporkan output aktual.
- Query baca (`SELECT`/inspeksi) ke hosted wajib dideklarasikan sebelum dijalankan: tujuan, tabel, kolom. Dilarang membaca data pasien, NIK, nomor WA, diagnosis, atau hash/kredensial auth bila tidak diminta eksplisit pengguna.
- `npx supabase db push` **bukan** perintah development. Agent dilarang menjalankan `supabase link`, `db push`, atau meminta kredensialnya. `npx supabase db reset` dan `migration up --local` hanya untuk database lokal Docker; jangan pernah menjalankannya pada project hosted.
- Bila penerapan migrasi production diperlukan, agent hanya membuat & mengaudit file migrasi; eksekusi tetap manual oleh pengguna.

## Workflow command push migrasi untuk pengguna (selalu urutan ini, dari `web/`, semua `--linked`)

1. `npx supabase migration list --linked` — pastikan migrasi pending sesuai rencana dan tidak ada versi remote tanpa file lokal.
2. (Opsional) `npx supabase db push --linked --dry-run` — tampilkan migrasi yang akan diterapkan.
3. `npx supabase db push --linked` — terapkan.
4. `npx supabase migration list --linked` lagi — semua baris wajib `local` = `remote` sebelum dinyatakan selesai, lalu cek fungsi yang berubah di aplikasi.

Bila push ditolak, jangan improvisasi rangkaian lain: versi remote tanpa file lokal dipulihkan filenya dari `supabase_migrations.schema_migrations` (teks `statements` tersimpan di remote), bukan `migration repair --status reverted` membabi buta; pesan `Found local migration files to be inserted before the last migration` hanya dijawab dengan `--include-all` bila perubahan memang tidak bergantung pada urutan. Agent tidak menjalankan rangkaian ini; pengguna menjalankannya dan melaporkan output sebagai bukti.

## Urutan dependensi saat merge

Bila PR mengubah skema, migrasi hosted wajib sudah diterapkan pengguna **sebelum** kode hasil merge ter-deploy — kode yang mengacu kolom/fungsi baru akan gagal bila didahului.
