# SIM-NIFAS Surabaya

Sistem monitoring *discharge planning* ibu nifas untuk Pengmas RS & Puskesmas di Surabaya. Alur inti: Bidan RS menginput KRS → sistem menghitung SLA 2×24 jam dan menerbitkan token → WhatsApp mengirim penugasan dan edukasi → Bidan Kelurahan mengisi laporan kunjungan → triase deterministik → dashboard dan Red Alert.

**Sumber kebenaran produk:** [`docs/PRD_SIM_NIFAS_SURABAYA.md`](docs/PRD_SIM_NIFAS_SURABAYA.md).

## Dokumen

- [PRD Web Platform](docs/PRD_SIM_NIFAS_SURABAYA.md) — peran, alur, API, triase, dan kebutuhan non-fungsional.
- [Project Charter DOCX](docs/PROJECT_CHARTER_MONITORING_NIFAS.docx) — dibuat ulang dengan `make docs`.
- [FLOWCHART.md](FLOWCHART.md) — diagram alir Mermaid; gambar 300 DPI di `docs/assets/` dengan `make charts`.
- [Google Docs — Project Charter & Spesifikasi Teknis](https://docs.google.com/document/d/1MGuyIH8bSQ3jBsk8kKsxSAsildZA11Rwhq3HyZ4dfA4/edit?usp=drivesdk)
- [Google Spreadsheet — RAB & Matriks Klinis](https://docs.google.com/spreadsheets/d/1J38nXV5J0ri4aM3_s0h6bYo-dELT1FO5RBnxITIlUtc/edit?usp=sharing)

## Mulai cepat (lokal)

Prasyarat: Node.js ≥ 20, Docker aktif, dan Git.

```bash
make doctor       # cek Node, npm, Docker, Supabase CLI, .env.local
make setup        # salin .env.example ke web/.env.local + install npm
make db-start     # nyalakan Supabase lokal Docker (migrasi + seed)
make db-status    # tampilkan URL dan kunci lokal; salin ke web/.env.local
make seed-users   # buat 5 akun uji (butuh AKUN_UJI_PASSWORD di .env.local)
make dev          # http://localhost:3000
```

Database lokal berjalan di Docker. Reset hanya untuk lokal: `make db-reset`. Untuk hosted, `npx supabase link` dan `npx supabase db push --include-seed` hanya dijalankan manual oleh pemilik project.

Panduan halaman, struktur web, WhatsApp, dan E2E: [`web/README.md`](web/README.md).

## Akun uji lokal

Kata sandi semua akun = `AKUN_UJI_PASSWORD` di `web/.env.local`.

| Peran | Email | Akses utama |
|---|---|---|
| Bidan RS | `bidan.rs@uji.test` | Form KRS (`/krs`) |
| Bidan Kelurahan | `bidan.gundih@uji.test` | Dashboard kelurahan, laporan bertoken (`/visit/[token]`) |
| Kepala Puskesmas | `kapus.gundih@uji.test` | Supervisi puskesmas, eskalasi Red Alert |
| Bidan Koordinator | `bikor.gundih@uji.test` | Dashboard puskesmas, input KRS wilayah |
| Superadmin Dinkes | `dinkes@uji.test` | Dashboard kota, `/admin`, `/admin/master` |

## Konfigurasi `web/.env.local`

Template ada di `web/.env.example`; semua nilai diisi manual. Jangan commit file `.env*`.

| Variabel | Wajib | Isi |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | Lokal `http://127.0.0.1:54321`; hosted: Project URL (origin, tanpa `/rest/v1`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya | Lokal: `ANON_KEY`; hosted: publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya | Lokal: `SERVICE_ROLE_KEY`; hosted: secret key — **hanya server** |
| `NEXT_PUBLIC_APP_URL` | Ya | Lokal `http://localhost:3000`; produksi `https://sinifa.app` |
| `WA_ACCESS_TOKEN` | Tidak | Token system user WhatsApp Cloud API Meta |
| `WA_PHONE_NUMBER_ID` | Tidak | ID nomor pengirim produksi |
| `WA_APP_SECRET` | Tidak | Validasi signature webhook Meta |
| `WA_VERIFY_TOKEN` | Tidak | Samakan dengan Verify Token webhook Meta |
| `CRON_SECRET` | Tidak | `openssl rand -hex 32`; harus sama dengan Vault `cron_secret` |
| `AKUN_UJI_PASSWORD` | Tidak | Kata sandi akun uji lokal |

## Perintah penting

```bash
make dev            # server development
make build && make start  # build + server produksi
make lint           # ESLint
make typecheck      # tsc --noEmit
make test-e2e       # Playwright (butuh Supabase lokal + .env.local)
make db-stop        # hentikan Supabase lokal
make docker-up      # jalankan stack web via Docker
make docs           # regenerate Project Charter DOCX
make charts         # regenerate diagram 300 DPI
make clean          # hapus web/.next
```

Daftar lengkap: `make help`. Verifikasi paritas CI (tanpa `.env.local`): `cd web && npm run cek:ci`.

## Struktur

```
web/                 Next.js 15 App Router, TypeScript, Tailwind v4
  src/app/           halaman & route API
  src/components/    komponen UI bersama
  src/lib/           query data, WhatsApp, Supabase client
  supabase/          migrasi, seed.sql, konfigurasi lokal
  scripts/           skrip operasional & akun uji
  e2e/               Playwright
docs/                PRD, charter, flowchart, panduan agent
tools/report_docs/   generator DOCX & diagram
```

## Prinsip & keamanan

- **SLA 2×24 jam**: deadline dihitung dari `waktu_krs`; pengingat 24 jam dan eskalasi 48 jam berjalan lewat cron + antrean WhatsApp.
- **Triase deterministik**: suhu > 38 °C atau satu tanda bahaya → `TANDA_BAHAYA` + `tr_emergency_alert` + `WA-EMERGENCY`. Tidak ada LLM di alur klinis.
- **RBAC + RLS**: isolasi data per faskes/wilayah ditegakkan di database; service role hanya di server.
- **Privasi**: NIK, nomor WA, dan diagnosis dienkripsi per kolom; token kunjungan 64 hex berlaku 7 hari; data uji bersifat sintetis.

## Pengujian

```bash
cd web
npm run cek:ci        # tsc + lint + build tanpa .env.local (meniru CI/Vercel)
npx playwright test   # E2E; butuh Supabase lokal dan .env.local yang menunjuk lokal
```

Tidak ada test yang boleh menyasar database hosted/production.

## CI/CD & deployment

Pipeline `.github/workflows/ci.yml`: `quality` (typecheck, lint, build) → `container` (image Docker) → `deploy` (opsional). Required checks `main`: `quality`, `container`, dan `AI Review`. Job `deploy` nonaktif sampai repository variable `DEPLOY_ENABLED=true`.

| Nama | Tipe | Isi |
|---|---|---|
| `DEPLOY_ENABLED` | variable | `true` untuk mengaktifkan deploy |
| `APP_URL` | variable | URL aplikasi untuk smoke test |
| `NEXT_PUBLIC_SUPABASE_URL` | variable | URL Supabase saat build image |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | variable | Anon/publishable key saat build image |
| `DEPLOY_HOST`, `DEPLOY_USER` | secret | Host dan user SSH VPS |
| `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` | secret | Kunci SSH dan known hosts |
| `DEPLOY_PATH` | secret | Direktori berisi `docker-compose.yml` dan `web/.env.local` |

Rollback: jalankan ulang workflow dengan `image_tag` SHA sebelumnya atau `WEB_IMAGE=ghcr.io/<owner>/<repo>:<sha-lama> docker compose ...` di VPS. Migrasi database selalu forward; jangan ubah migrasi yang sudah berjalan.
