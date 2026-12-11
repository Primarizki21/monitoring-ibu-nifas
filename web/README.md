# SI-NIFA (Sistem Informasi Monitoring Nifas) Web: prototipe demo

Aplikasi web untuk **monitoring discharge planning ibu nifas Kota Surabaya**: Bidan RS memulangkan pasien, Bidan Kelurahan menerima tugas kunjungan rumah 2x24 jam lewat WhatsApp, dan Puskesmas/Dinkes memantau dari dashboard dengan Red Alert tanda bahaya.

Spesifikasi lengkap: [`../docs/PRD_SIM_NIFAS_SURABAYA.md`](../docs/PRD_SIM_NIFAS_SURABAYA.md).

Prototipe ini berdiri sendiri (Next.js + Supabase) dan tidak memakai backend FastAPI di root repositori.

**Stack:** Next.js 15 (App Router, TypeScript, Tailwind v4, Turbopack) · Supabase (Postgres, Auth, Realtime, RLS) · WhatsApp Cloud API (Meta) · Recharts · Motion · Zod + React Hook Form · Playwright.

## Halaman

| Rute | Pengguna | Isi |
|---|---|---|
| `/` | publik | Landing page dengan adegan beranimasi, alur 48 jam, peran, 5 tanda bahaya |
| `/login` | semua nakes | Masuk, lalu diarahkan sesuai peran |
| `/krs` | Bidan RS | Formulir pemulangan pasien (KRS) + dialog readmission NIK < 40 hari |
| `/visit/[token]` | Bidan Kelurahan (tanpa login) | Laporan kunjungan rumah, triase otomatis |
| `/dashboard` | semua nakes | Tab **Ringkasan** (10 indikator PRD, tren, donut, Red Alert realtime) dan tab **Data ibu nifas** (detail per indikator) |
| `/dashboard/pasien/[id]` | semua nakes | Detail pasien, tindak lanjut Red Alert, ubah status (dirawat kembali / meninggal) |
| `/admin` | Admin Dinkes | Master faskes & akun, audit tindakan admin |
| `/admin/master` | Admin Dinkes | Ubah data master faskes yang sudah ada |
| `/privasi` | publik | Kebijakan privasi dan penanganan data |

API: `POST /api/v1/discharge`, `GET /api/v1/visit/:token`, `POST /api/v1/visit/submit`, `GET /api/v1/dashboard/analytics`, `GET /api/v1/dashboard/export`, `POST /api/v1/wa/webhook`, `GET /api/cron`, `GET /api/health`.

Keamanan: env divalidasi saat start (`src/instrumentation.ts`), CSP nonce per request dipasang di `src/middleware.ts`, header keamanan statis di `next.config.ts`, mutasi ber-cookie menolak origin lintas situs, dan service role hanya dipakai di server.

## Struktur

```
web/
  src/app/                halaman & route API (App Router)
  src/components/         header, form, badge, cincin SLA, kerangka loading
  src/components/aset/    logo & ilustrasi SVG
  src/components/landing/ adegan subuh beranimasi, ponsel bidan, alur 48 jam
  src/lib/data/           query dashboard & kunjungan (RLS; service role hanya untuk operasi admin/readmission)
  src/lib/wa/             template pesan PRD 6.2, klien Cloud API, worker antrean, webhook status, cron SLA
  supabase/migrations/    skema, trigger SLA & triase, RLS, antrean WA, perbaikan advisor
  supabase/seed.sql       15 Puskesmas, 34 kelurahan, 15 RS (6 kecamatan percontohan)
  scripts/                pembuat akun uji per peran
  e2e/                    uji end-to-end Playwright
```

## Logika di database

| Kejadian | Otomatis |
|---|---|
| Insert `tr_discharge` | `deadline_sla = waktu_krs + 48 jam`, token 64 hex berlaku 7 hari, Puskesmas & Bidan Kelurahan dikunci dari kelurahan |
| Insert `tr_home_visit` | durasi sejak KRS, `VISITED_ON_TIME`/`VISITED_LATE`, triase `TANDA_BAHAYA`/`KOMPLIKASI`/`SEHAT`, buat `tr_emergency_alert` |
| `tandai_tidak_dikunjungi()` | `PENDING` lewat deadline menjadi `NOT_VISITED` (dipanggil cron) |
| `cek_krs_terakhir(nik)` | cek KRS < 40 hari untuk dialog readmission (hanya service role) |

## Menjalankan

```bash
cd web
cp .env.example .env.local   # isi URL & kunci Supabase, token Meta, CRON_SECRET, AKUN_UJI_PASSWORD
npm install
npm run dev                  # pengembangan (Turbopack)
```

Untuk demo, pakai build produksi; halaman tidak perlu dikompilasi saat pertama dibuka:

```bash
npm run build && npm start
```

Kontainer (Supabase tetap hosted; `web/.env.local` dipakai untuk build args & runtime):

```bash
docker compose --env-file web/.env.local up -d --build
docker compose --env-file web/.env.local down
```

Healthcheck kontainer memakai `GET /api/health` (200 saat database terjangkau, 503 saat tidak).

Database lokal (wajib untuk development, dijalankan dari folder `web/`):

```bash
npx supabase start
npx supabase status -o env   # isi .env.local dari output
npx supabase db reset        # migrasi + seed master; lokal saja, jangan pakai --linked
rm -rf .next                 # UUID master berubah setelah reset; buang cache lama
npm run seed                 # akun uji + 7 pasien dummy lokal, aman diulang
npm run dev
```

Untuk project hosted, `npx supabase link` dan `npx supabase db push --include-seed` hanya dijalankan manual oleh pemilik project, bukan alur development harian.

Akun uji: `bidan.rs@uji.test`, `bidan.gundih@uji.test`, `bikor.gundih@uji.test`, `kapus.gundih@uji.test`, `dinkes@uji.test` (kata sandi = `AKUN_UJI_PASSWORD`).

## WhatsApp (Cloud API Meta)

Semua pesan masuk ke `log_notifikasi_wa` (status `QUEUED`), lalu dikirim worker `src/lib/wa/worker.ts` di latar belakang setelah KRS atau laporan disimpan.

- Semua pesan keluar berupa template Meta yang sudah disetujui; parameter disimpan di `parameter_template` (terenkripsi).
- Gagal sementara (429/5xx/jaringan) dicoba ulang 3x (30 dtk, 1 mnt, 2 mnt), lalu `FAILED`.
- WA ke pasien `FAILED` memicu pesan ke Bidan Kelurahan (fallback Kepala Puskesmas bila tidak ada).
- Tanpa `WA_ACCESS_TOKEN`/`WA_PHONE_NUMBER_ID`, pesan tetap `QUEUED` dan tidak menghabiskan jatah retry.
- `POST /api/v1/wa/webhook` memperbarui `SENT → DELIVERED → READ` atau `FAILED` berdasarkan `wamid`; pesan masuk pasien diabaikan.

`GET /api/cron` (header `Authorization: Bearer <CRON_SECRET>`) menjalankan pengingat 24 jam, eskalasi 48 jam, penandaan `NOT_VISITED`, lalu mengirim antrean. Endpoint ini dipanggil tiap menit.

Migration `20261117114217_aktivasi_cron.sql` mengaktifkan `pg_cron` dan `pg_net` bila tersedia di server. Migration tidak menyimpan URL aplikasi maupun `CRON_SECRET`. Bila ekstensi tidak tersedia, migration melewatkannya tanpa error dan jadwal belum bisa dipasang sampai ekstensi tersedia.

Lokal (Supabase Docker): panggil manual, tanpa menjadwalkan job.

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron
```

Hosted: jalankan migrasi dengan `npx supabase db push`, lalu pasang jadwal dari folder `web/`:

```bash
DATABASE_URL='postgresql://postgres:<password>@<host>:5432/postgres' \
  node --env-file=.env.local scripts/pasang-jadwal-cron.mjs
```

`DATABASE_URL` adalah connection string PostgreSQL ke database `postgres`. Kata sandi harus percent-encoded. Isi di `.env.local` atau di shell, jangan di repo. Tanpa `DATABASE_URL`, skrip memakai Supabase lokal (`--local`). Skrip membaca `NEXT_PUBLIC_APP_URL` dan `CRON_SECRET` dari `.env.local`, menyimpan secret sebagai `cron_secret` di Vault lewat `create_secret` / `update_secret`, lalu mengganti job `sim-nifas-tiap-menit` tiap menit dengan `pg_net` ke `<NEXT_PUBLIC_APP_URL>/api/cron`. Secret tidak pernah dicetak. Aman dijalankan ulang.

## Uji end-to-end

```bash
npx playwright install chromium   # sekali saja
npx playwright test
```

Menguji alur lengkap di Supabase sungguhan: beranda, login gagal, KRS oleh Bidan RS, laporan bertanda bahaya oleh Bidan Kelurahan, Red Alert & tab detail oleh Kepala Puskesmas, filter & tab tanpa muat ulang oleh Dinkes. Setiap run menambah pasien berlabel `(UJI E2E)`.

Waktu respons di build produksi (Supabase Singapura): login ±0,7 dtk, simpan KRS ±0,6 dtk, pindah tab ±1 dtk, buka detail ±0,7 dtk.

## Catatan

- Pemetaan kelurahan ke Puskesmas di `seed.sql` masih perkiraan; verifikasi ke Dinkes.
- Enkripsi per kolom (NIK, nomor WA, diagnosis, parameter template WA) memakai `pgp_sym_encrypt` AES-256; dekripsi di server (`src/lib/kripto.ts`).
- Halaman admin (`/admin`, `/admin/master`) tersedia untuk Superadmin Dinkes; akun uji tetap dapat dibuat lewat skrip.
