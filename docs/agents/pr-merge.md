# Push, PR, CI, dan Gerbang Merge

## Kebijakan git push

- Agent **BOLEH** mendorong branch fitur dan membuka PR ke `main` (`git push -u origin <branch>`, `gh pr create`) setelah Gerbang Kesiapan Push lolos.
- Agent **DILARANG KERAS** menjalankan `git push` langsung ke `main`, `git push --force`, atau merge PR. Merge ke `main` hanya oleh pengguna.
- Agent **DILARANG** commit langsung di branch `main`; semua pekerjaan di branch fitur.

## Gerbang kesiapan push (wajib saat ditanya "bisa di-push?" / sebelum push)

Jangan langsung menjawab "bisa"; periksa dengan bukti nyata:

- **A. Keamanan**: `git status` bersih; tidak ada file kredensial ter-track (`.env`, `*.download`, `*.db`, key, service role). Pindai diff terhadap branch tujuan (`git diff <base>...HEAD`) untuk pola `sb_secret_`, `service_role`, token, `CRON_SECRET=`, password. Secret hanya di server; tidak ada `NEXT_PUBLIC_*` berisi secret. Rute baru/berubah punya otorisasi (RLS/role) + validasi input; tidak ada `console.log` data pasien. `.gitignore` menutup `.env*`, `PLAN.md`, artefak build.
- **B. Fungsionalitas**: jalankan `npm run cek:ci` di `web/` (tsc + lint + build tanpa `.env.local`), jalankan jalur berubah secara nyata (smoke test manual/curl/Playwright), bukan hanya compile. Jika menyentuh Docker/CI: `docker compose config -q`, `docker compose build`, smoke container `/api/health`. Pastikan workflow CI valid (YAML ter-parse, job ada) dan diff sesuai tujuan.
- **C. Kesiapan remote**: cek apakah `origin/<branch-tujuan>` sudah maju. Bila agent tak punya akses (mis. SSH ditolak), nyatakan eksplisit dan minta user `git fetch`/`git rebase`.
- **D. Laporan**: sajikan tabel periksa + bukti (perintah & hasil ringkas) + daftar blocker. Hanya jika semua lolos, push branch fitur dan buat PR. Bila ada blocker, sebutkan dan jangan push. Merge tetap milik user.

## Kebijakan CI, database, dan kredensial

- **Basis data di CI**: dilarang menjalankan query/migrasi terhadap database hosted/produksi. Validasi skema hanya pada database ephemeral lokal dengan data sintetis; `db push`/`db reset` mengikuti `docs/agents/database.md`.
- **Kredensial**: secret dilarang di kode, fixture test, nilai `NEXT_PUBLIC_*`, atau log. Diff terhadap branch tujuan dipindai untuk pola kredensial sebelum push.
- **Required checks**: `main` dilindungi `quality`, `container`, dan `AI Review` dengan opsi *Require branches to be up to date before merging*. Pengaturan ada di GitHub Settings (ruleset/branch protection), bukan di workflow.
- **PR docs-only**: bila semua file adalah `.md`, `docs/`, atau `graphify-out/` (job `changes` di `ci.yml`), langkah berat (`npm ci`, `tsc`, `lint`, `build`, container) dilewati dan `quality`/`container` tetap sukses demi required checks. Satu file kode saja menyalakan semua langkah.
- **AI Review (critical memblokir)**: workflow `.github/workflows/ai-review.yml` me-review diff PR internal dengan satu panggilan inference API (`AI_MODEL`). Check `AI Review` **required**; gagal hanya bila output review valid memuat `VERDICT: BELUM_SIAP` + `CRITICAL: 1` dalam scope PR. Warning/info advisory; error provider/API, output tak terbaca, atau konflik PR tidak memblokir. Workflow tidak menggantikan `quality`/`container`. Model guard harga: tidak lebih mahal dari baseline DeepSeek V4.1 Flash dan tidak varian `fast`.

## Gerbang kesiapan merge PR (pre-merge)

Sebelum user merge PR apa pun, agent wajib menjalankan pemeriksaan dan melaporkan tabel (item | bukti perintah/hasil ringkas | status). Nyatakan siap hanya bila semua lolos; sebutkan blocker bila ada. Merge tetap oleh user.

- **CI & status PR**: `gh pr checks <nomor>` required checks hijau (`quality`, `container`, `AI Review`; `deploy` boleh `skipping` selama `DEPLOY_ENABLED` belum aktif) dan PR `MERGEABLE`. CI normal hanya `tsc`, `lint`, `build`, image container — tidak menjalankan e2e atau menyentuh database. `AI Review` hanya merah pada temuan `critical`.
- **Kesegaran branch**: `git fetch`, lalu `git rev-list --left-right --count origin/main...HEAD`; branch tidak boleh behind. Bila behind, perbarui dan ulangi pemeriksaan terdampak.
- **Fungsional lokal**: `npm run cek:ci` (mencakup `tsc`, `lint`, `build`) lolos setelah edit terakhir, dan test yang menyentuh jalur berubah dijalankan (unit/E2E relevan).
- **Urutan dependensi eksternal**: bila PR mengubah skema, migrasi hosted wajib sudah diterapkan user (`db push`) **sebelum** kode ter-deploy. Bila PR mengubah teks/template WA, status template di Meta harus `APPROVED` pada WABA benar sebelum merge diandalkan; template `PENDING`/`REJECTED` = blocker bila PR itu sendiri mengubahnya.
- **Kebersihan branch**: `git status` bersih; tidak ada kredensial, `.env*`, atau file terlarang ter-track; diff terhadap `main` sesuai tujuan (tanpa perubahan tak terkait/commit setengah jadi); tidak ada `console.log` data pasien baru.
