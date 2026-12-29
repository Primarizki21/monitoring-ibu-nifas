# AGENTS.md — SIM-NIFAS Surabaya

> **Sumber kebenaran produk:** `docs/PRD_SIM_NIFAS_SURABAYA.md`. Jika dokumen ini bertentangan dengan PRD, PRD yang berlaku.
> Dokumen ini hanya memuat aturan keras dan rute baca. Detail prosedur ada di `docs/agents/`; mulai tugas dengan siklus 5 langkah di `docs/agents/workflow.md`.

## 0. Konteks singkat

- SIM-NIFAS: monitoring *discharge planning* ibu nifas Kota Surabaya (Pengmas RS & Puskesmas), berdiri sendiri tanpa integrasi SIMPUS/SatuSehat pada fase pilot.
- Fase pilot: 7 kecamatan, 16 Puskesmas, 15 RS (PRD §2.2, `web/supabase/seed.sql`). RAB & roadmap bisnis di `PLAN.md` (gitignored, jangan di-push).
- **Status production (24 Desember 2026)**: dipakai dengan data pasien asli. Perubahan harus aditif/backward-compatible, tidak mengubah SLA 2×24 jam, triase, atau data berjalan tanpa persetujuan PRD/pengguna, dan tidak menghentikan layanan.
- Triase deterministik, **tanpa LLM**. Jangan menambah fitur di luar PRD (KF1–KF4, pemantauan 42 hari, kontak darurat suami/pendamping) tanpa perubahan PRD.

## 1. Aturan keras

### Kebenaran data & domain

- **Jangan mengarang atau menebak data domain.** Data master/fakta lapangan (pemetaan puskesmas–kelurahan, faskes, kebijakan) yang belum diverifikasi pengguna wajib ditandai eksplisit di seed/migrasi/kode. Dilarang menghapus penanda belum-terverifikasi atau mengubah/menonaktifkan data master agar cocok dengan daftar yang belum lengkap — tanyakan sumber resmi ke pengguna lebih dulu.
- Aturan peran, faskes, dan kewenangan memakai satu helper bersama untuk UI dan server action; jangan tampilkan field yang dibuang server; daftar/filter lintas entitas memakai relasi ID.
- Aturan integritas wilayah ditegakkan di RPC/trigger database, bukan hanya UI: pindah kelurahan lintas puskesmas hanya `SUPERADMIN_DINKES`; koreksi kelurahan setelah kunjungan hanya `SUPERADMIN_DINKES` (laporan & token tetap, tanpa WA penugasan ulang); ubah `puskesmas_id` master kelurahan terpakai ditolak. Penugasan ulang pasien tanpa bidan wajib lewat RPC `tugaskan_pasien_tanpa_bidan` (dilarang update massal per `puskesmas_id`).
- Perubahan role atau penonaktifan Bidan Kelurahan wajib menampilkan peringatan bila masih ada pasien aktif `PENDING`/`NOT_VISITED`; jangan memblokir penonaktifan darurat.
- Efek samping domain (penugasan, WA, audit) hanya dipicu perubahan relevan. Form baru/ubah diuji untuk semua role dan perubahan role; nilai tersimpan harus sama dengan yang terlihat di UI. Bug fix wajib menelusuri pola serupa di form/filter lain dan mencatat temuan di luar scope sebagai follow-up.
- Fitur baru wajib dicek terhadap fitur existing (jangan duplikat). Usulan berbiaya operasional (pesan/template WA, layanan berbayar, storage) wajib dipaparkan dulu: celah kebutuhan, volume, estimasi biaya dari tarif saat itu, alternatif gratis; lanjut hanya bila pengguna menegaskan. Detail: `docs/agents/workflow.md`.

### WhatsApp

- Gateway tunggal WhatsApp Cloud API Meta (`web/src/lib/wa/meta.ts`); pesan lewat antrean `log_notifikasi_wa` + worker. Jangan menambah gateway/adaptor, template KF, atau skrining interaktif tanpa pembaruan PRD & RAB.
- **Jangan mengedit template aktif di Meta di tempat**; buat template baru dan ganti nama di kode hanya setelah `APPROVED`. Pertahankan pemisah baris pada parameter pesan. Daftar template, WABA ID, prosedur edit, dan aturan URL `sinifa.app`: `docs/agents/whatsapp.md` + `docs/TEMPLATE_WA_META.md`.

### Database, migrasi, dan production

- Project Supabase hosted adalah **production** (`iczsoiqjzrlqlcjkyuku`). Agent **dilarang** memutasi hosted (`INSERT`/`UPDATE`/`DELETE`/DDL/`apply_migration`/`db push`/RPC menulis/Auth/RLS/storage/backfill) tanpa izin eksplisit pengguna untuk aksi spesifik di tugas berjalan; izin lama tidak berlaku, kata umum ("perbaiki", "cek", "deploy") bukan izin. Baca data pasien/NIK/WA/diagnosis/kredensial tidak boleh tanpa permintaan eksplisit; query baca hosted wajib dideklarasikan dulu (tujuan, tabel, kolom).
- Sebelum mutasi production (bila diizinkan): paparkan project ref, SQL persis (tanpa data pasien/kredensial), tabel & estimasi baris, efek samping, reversibilitas/backup, verifikasi; laporkan output aktual.
- Semua perubahan skema lewat file baru di `web/supabase/migrations/` (`npx supabase migration new`), non-destruktif (`IF NOT EXISTS`, tanpa `NOT NULL` tanpa DEFAULT, dilarang `DROP`/`TRUNCATE`), DDL & DML terpisah, backward-compatible. FK wajib berindeks; indeks gabungan sesuai selektivitas; agregasi di SQL/RPC. Detail: `docs/agents/database.md`.
- Agent **dilarang** menjalankan `supabase link`, `db push`, atau meminta kredensial. `db reset`/`migration up --local` hanya untuk Supabase lokal Docker; `db push --linked` hanya manual oleh pengguna. Jangan commit `.env.local`, dump, atau backup. Secret dilarang di kode, fixture, log, atau `NEXT_PUBLIC_*`; service role hanya di server.

### Git, PR, dan merge

- **Dilarang commit di `main`**; semua pekerjaan di branch fitur (`<tipe>/<kebab-case>`). Agent **boleh** `git push -u origin <branch>` dan membuka PR ke `main` setelah gerbang lolos; **dilarang keras** `git push` ke `main`, `git push --force`, atau merge PR. Merge tetap milik pengguna.
- Satu PR satu unit kerja koheren; commit atomik, repo tetap runnable; format `feat|fix|docs|chore|perf|test: <deskripsi>`. PR dari ticket wajib `Closes #<n>` (satu baris per issue); tanpa ticket tulis ringkasan & alasan. Body PR memuat seksi `Penyimpangan disengaja:` untuk deviasi PRD/AGENTS yang disetujui.
- Jangan buka branch/PR baru di tengah PR terbuka untuk pekerjaan yang masih relevan; tanya pengguna bila beda unit kerja. Sebelum push: status bersih, diff bebas secret, route baru berotorisasi & tervalidasi, tanpa `console.log` data pasien, workflow valid, tanpa perubahan tak terkait. Detail & template laporan: `docs/agents/pr-merge.md`.

### Verifikasi & definisi selesai

- Jangan klaim selesai/berhasil tanpa menjalankan kode yang diubah; lakukan smoke test nyata (skrip/API/Playwright). Saat test lolos, tampilkan hanya `TEST DONE`; saat gagal, tampilkan output error.
- Untuk perubahan kode, jalankan **`npm run cek:ci`** di `web/` setelah edit terakhir (tsc + lint + build tanpa `.env.local`, meniru CI/Vercel). Untuk perubahan docs-only cukup validasi file/tautan.
- E2E berjalan di Supabase lokal yang ditunjuk `web/.env.local`. Jika Supabase lokal tidak bisa dijalankan, **nyalakan sendiri** (Docker) atau nyatakan sebagai blocker ke pengguna; jangan menyerahkan fitur "belum diverifikasi" tanpa persetujuan.
- Setelah perubahan kode jalankan `codegraph sync`. Test baru hanya untuk edge case yang diminta atau perilaku berisiko; harus deterministik, terisolasi, aman untuk suite penuh. Update to-do segera setelah bukti verifikasi ada.

### AI Review & merge

- Required checks `main`: `quality`, `container`, `AI Review` (+ branch harus up-to-date). `AI Review` **hanya merah** bila review valid memuat `VERDICT: BELUM_SIAP` + `CRITICAL: 1` dalam scope PR; warning/info advisory; error provider/API, output rusak, atau konflik tidak memblokir.
- Tangani `critical`/bug fungsional dalam scope; maksimal 1–2 putaran perbaikan; jangan memperluas PR atau mengejar warning/info. Jangan merge selama ada `critical` belum diputuskan pengguna; catat keputusan di body PR. Saran reviewer di luar scope = follow-up.
- Sebelum menyatakan siap merge, jalankan `docs/agents/pr-merge.md` §Gerbang kesiapan merge dan sajikan tabel bukti. Migrasi hosted wajib sudah diterapkan (bila PR mengubah skema) dan template WA `APPROVED` (bila PR mengubah teks/template) sebelum merge diandalkan.

## 2. Rute baca wajib

| Saat menyentuh | Baca dulu |
|---|---|
| Produk, peran, SLA, triase, teks WA, kontrak API | `docs/PRD_SIM_NIFAS_SURABAYA.md`, `GLOSSARY.md`, `docs/agents/project-facts.md` |
| UI, komponen, SVG, layout, form | `docs/DESIGN.md`, `docs/agents/ui-form.md` |
| Tabel, skema, index, query, migrasi SQL | `docs/agents/database.md`, `skill://database-schema-designer`, `skill://database-migrations` |
| WhatsApp/template Meta | `docs/agents/whatsapp.md`, `docs/TEMPLATE_WA_META.md`, `docs/adr/0001-template-wa-pasien-gagal.md` |
| Dev lokal, env, E2E, perintah | `docs/agents/dev-local.md`, `README.md`, `web/README.md` |
| Alur kerja agent (5 langkah, skill, scope, commit) | `docs/agents/workflow.md` |
| Push, PR, merge, AI Review, migrasi ke hosted | `docs/agents/pr-merge.md` |
| Dokumen DOCX/Project Charter | `docs/agents/docx.md` |
| CodeGraph/Graphify/MCP, issue tracker, triage, domain | `docs/agents/tooling.md`, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, `docs/agents/domain.md` |

## 3. Skill wajib

- `skill://j-space` untuk semua tugas multi-langkah/kompleks; `skill://karpathy-guidelines` selalu; `skill://antislop` untuk UI/frontend/copy/diagram; `docs/DESIGN.md` sebelum UI.
- `skill://database-schema-designer` & `skill://database-migrations` sebelum menyentuh DB/skema/migrasi/SQL.
- Issue tracker, triage, dan domain docs mengikuti `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, `docs/agents/domain.md`.
