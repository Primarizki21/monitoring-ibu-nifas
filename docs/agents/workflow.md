# Alur Kerja Agent — Siklus 5 Langkah

Setiap sesi pekerjaan, implementasi fitur, perbaikan bug, atau penambahan dokumen wajib mematuhi siklus berikut.

## Langkah 1: Trigger & pembacaan skill wajib

Sebelum menulis rencana atau menyentuh kode, identifikasi domain dan baca skill terkait:

1. **`skill://j-space`** (wajib untuk tugas multi-langkah & kompleks): gunakan workspace untuk penalaran multi-step, klasifikasi pass, dan audit status pada tiap seam; formulasikan ulang kebutuhan dalam 1 kalimat presisi.
2. **`skill://antislop`** (wajib saat menangani UI, frontend, copywriting, diagram): uji tujuan, bebas elemen interaktif mati, tanpa klaim/data palsu, kontras WCAG AA, lulus Delivery Gate.
3. **`skill://karpathy-guidelines`**: *Think Before Coding* (tanpa asumsi, tanyakan ambiguitas), *Simplicity First*, *Surgical Changes*.
4. **`skill://database-schema-designer` & `skill://database-migrations`** (wajib saat terkait tabel, skema, indeks, query performa, atau file migrasi SQL):
   - Semua FK wajib berindeks; indeks gabungan sesuai urutan selektivitas query; agregasi di SQL/RPC, bukan loop memori.
   - Semua perubahan skema lewat migrasi baru via CLI; non-destruktif (`IF NOT EXISTS`, tanpa `NOT NULL` tanpa DEFAULT, dilarang DROP/TRUNCATE); pisahkan DDL & DML; verifikasi ulang SQL sebelum meminta `db push` pengguna.
5. **Navigasi kode**: utamakan CodeGraph (`codegraph_explore` / `codegraph explore "<query>"`) sebelum grep/find luas; gunakan Graphify (`graphify query` / `graphify-out/GRAPH_REPORT.md`) untuk arsitektur makro. Detail: `docs/agents/tooling.md`.
6. **`docs/DESIGN.md`** (wajib sebelum menyentuh UI/frontend): baca token, komponen reusable, pola halaman admin, responsif, checklist selesai; jangan membuat token/komponen/pola baru di luar pedoman tanpa justifikasi & catatan penyimpangan. Draft desain direview sebagai SVG di `docs/assets/` sebelum implementasi; file `draft-*` tidak di-commit (sudah diabaikan git).

## Langkah 2: Dekomposisi & to-do

1. **Dekomposisi low-level objektif**: pecah arahan menjadi butir to-do dengan kriteria keberhasilan terukur (mis. `buat fungsi X -> verifikasi via assert Y`); hindari to-do abstrak.
2. **Inisialisasi awal**: daftarkan seluruh fase & butir ke to-do tracker di giliran pertama sebelum mutasi file.
3. **Kontrak scope & checklist perencanaan** (wajib untuk perubahan non-trivial; hasil grilling/diskusi dikonversi ke sini sebelum mutasi):
   - **Acceptance**: 1–3 perilaku yang diminta user.
   - **Non-goals**: hal yang jelas tidak dikerjakan.
   - **Area terdampak & invariant**: data, auth/RLS, DB, audit, WA/SLA yang relevan.
   - **Verifikasi minimum**: test/command yang membuktikan acceptance.
   - **Stop condition**: kapan pekerjaan dianggap selesai.
   Tulis ringkas di issue/PR/notes; jangan membuat dokumen desain berat untuk perubahan kecil.
4. **Batas scope**: saran user/skill/AI Review di luar Acceptance dicatat sebagai follow-up dan tidak dikerjakan di PR yang sama tanpa persetujuan user. Jangan menambah perilaku domain, aturan bisnis, atau fitur baru hanya karena reviewer menyarankan.

### Uji kebutuhan & biaya operasional fitur (wajib)

Setiap usulan fitur baru wajib diperiksa terhadap fitur existing:

1. Petakan fitur existing yang mencapai tujuan sama; bentuk berbeda bukan alasan menambah fitur duplikat.
2. Bila fitur menambah biaya operasional (pesan/template WA Meta, layanan berbayar, penyimpanan/infrastruktur), paparkan **sebelum implementasi**: celah kebutuhan yang belum tercakup, pemicu & perkiraan volume, estimasi biaya dari tarif/RAB berlaku saat itu (jangan hardcode tarif di kode), serta alternatif tanpa biaya tambahan.
3. Usulan hanya dilanjutkan bila user menegaskan kebutuhan yang belum tercakup setelah penjelasan. Tanpa itu, sarankan menunda/menolak. Keputusan dan alasannya dicatat di PR/dokumen tugas.

## Langkah 3: Eksekusi task terisolasi

1. **Fokus tunggal**: kerjakan langkah demi langkah sesuai dependensi logis.
2. **Perubahan bedah**: jangan memperbaiki kode/gaya/komentar di luar cakupan; jangan menambah abstraksi, fleksibilitas prematur, atau penanganan error spekulatif yang tidak diminta. Hapus dead code yang dibuat perubahan sendiri.
3. **Reuse sebelum membuat baru**: cek `docs/DESIGN.md`, `src/components/`, `src/lib/` sebelum membuat komponen/fungsi/query baru. Kandidat duplikat/stale dicatat untuk audit perf, bukan ditumpuk.

## Langkah 4: Verifikasi goal-driven

1. **Zero assumption**: jangan klaim selesai karena sintaks tidak error atau kode terlihat benar.
2. **Jalankan kode yang diubah**: smoke test nyata (skrip, import test, validasi skema, panggil API, Playwright) — sesuai `docs/agents/dev-local.md`.
3. **Paritas CI**: untuk perubahan kode, jalankan `npm run cek:ci` di `web/` setelah edit terakhir (tsc, lint, build tanpa `.env.local`).
4. **E2E & database**: jika jalur berubah butuh E2E, nyalakan Supabase lokal (Docker) atau nyatakan sebagai blocker ke user; jangan menyerahkan fitur dengan catatan belum diverifikasi tanpa persetujuan. Jangan menguji terhadap database hosted/produksi.
5. **Bukti fisik**: periksa artefak nyata (file, ukuran byte, struktur JSON/XML, output visual/screenshot) sebelum menandai selesai.
6. **Update to-do real-time**: tandai selesai segera setelah bukti verifikasi diperoleh.
7. **CodeGraph sync**: setelah perbaikan kode/bug fix/refactor/fitur baru, jalankan `codegraph sync` agar indeks sinkron.
8. **Test output policy**: saat pengujian lolos, tampilkan hanya `TEST DONE`; saat gagal, tampilkan hanya output/traceback yang gagal.

## Langkah 4A: Protokol AI Review

1. **Hanya `critical` yang memblokir**: check `AI Review` menggagalkan merge hanya bila review valid memuat `VERDICT: BELUM_SIAP` + `CRITICAL: 1` dalam scope PR. Warning/info advisory; error provider/API, output tak terbaca, atau konflik PR tidak memblokir. `quality`, `container`, dan `AI Review` adalah required checks.
2. **Perbaiki hanya yang relevan**: tangani `critical` atau bug fungsional dalam scope PR. Bug pre-existing di luar scope = info/follow-up. Celah test penting untuk perilaku baru yang terbukti dari diff = warning. Deviasi PRD/AGENTS yang disepakati wajib ditulis di seksi `Penyimpangan disengaja:` pada body PR (tautkan issue follow-up bila ada) agar turun menjadi info; tanpa seksi itu deviasi tetap warning.
3. **Jangan memperluas PR**: jangan menambah perilaku/domain baru, refactor, atau test spekulatif untuk mengejar `SIAP`; Batas Scope Langkah 2 berlaku.
4. **Batas iterasi**: maksimal 1–2 putaran perbaikan; setelah required checks hijau dan acceptance terbukti, hentikan iterasi; jangan mengejar warning/info.
5. **Bukan spesifikasi fitur**: saran AI Review bukan pengganti Acceptance; jika mengubah scope, minta persetujuan user dulu.
6. **Critical = blocker**: jangan merge selama ada `critical` belum diputuskan user; catat keputusan/pengecualian di body PR.

## Langkah 5: Branch fitur & atomic commits

0. **Wajib branch fitur — dilarang commit langsung ke `main`**:
   - Sebelum menyentuh file, pastikan branch aktif bukan `main`; buat branch `<tipe>/<ringkas-kebab-case>` (contoh `feat/token-cabut`, `fix/cron-retry`, `chore/ci-cd`).
   - Semua commit masuk branch fitur; `main` hanya menerima merge. Dorong branch fitur dan buka PR ke `main` (`git push -u origin <branch>`, `gh pr create`). Jangan pernah push langsung ke `main`; merge oleh user.
   - Jangan membuat branch/PR baru saat sudah di PR branch untuk pekerjaan yang masih relevan; jika pekerjaan beda unit kerja, tanya user dulu (nilai relevansi dari kesatuan topik, bukan kebetulan file sama).
1. **Atomic commits dalam satu PR**:
   - Satu PR = satu unit kerja koheren (fitur/perbaikan/rangkaian dokumen). Pecah PR bila mencampur lebih dari satu domain (mis. UI admin + aturan penugasan pasien) atau diff sangat besar; test & dokumen penyerta tetap di PR yang sama.
   - Satu commit = satu perubahan logis yang bisa dijelaskan satu kalimat; repo tetap runnable di setiap commit. Selesaikan seluruh pekerjaan sampai terverifikasi, baru susun commit atomik. Kelompokkan kode+test+dokumen pendamping; jangan gabungkan dependensi, kode backend, dan dokumentasi ke satu mega-commit.
   - **Kaitkan PR ke issue/ticket asal** dengan keyword penutup GitHub di body PR: `Closes #<n>`, `Fixes #<n>`, atau `Resolves #<n>` (satu baris per issue, semua nomor bila banyak). Bila tidak ada ticket asal, tulis ringkasan pekerjaan dan alasan tidak ada issue yang dikaitkan.
2. **Format pesan commit**: `feat: <deskripsi>`, `fix: <deskripsi>`, `docs: <deskripsi>`, `chore: <deskripsi>` (dependensi/konfigurasi/env), `perf: <deskripsi>`, `test: <deskripsi>`.
3. **Kondisi bersih**: repo harus runnable dan clean di setiap titik commit git.

Langkah push & merge detail (gerbang kesiapan, kebijakan CI/kredensial, pre-merge): `docs/agents/pr-merge.md`.
