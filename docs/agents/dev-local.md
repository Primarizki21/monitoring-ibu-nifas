# Development Lokal & Verifikasi

Ringkasan perintah; panduan lengkap ada di `README.md` §8 dan `web/README.md`.

## Database lokal (wajib untuk development)

Gunakan Supabase lokal berbasis Docker. Jangan memakai project hosted untuk development harian. Jangan commit `.env.local`, file dump, atau backup database.

```bash
cd web
npx supabase start
npx supabase status -o env
```

Isi `web/.env.local` dari output `status`:
- `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY>`
- `SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY>`
- `NEXT_PUBLIC_APP_URL=http://localhost:3000`

Lalu:

```bash
cd web
npx supabase db reset          # khusus database lokal
node --env-file=.env.local scripts/buat-akun-uji.mjs
npm run dev
```

Perintah lokal: `npx supabase start`, `npx supabase stop`, `npx supabase status`, `npx supabase migration up --local`, `npx supabase db reset`, atau padanan `make db-*`. `npx supabase db push` bukan perintah development.

Setelah `db reset`, hapus `web/.next/cache` bila opsi kelurahan di `/krs` masih memakai UUID lama (`ambilMasterFaskes` meng-cache master 24 jam).

## Verifikasi

```bash
cd web
npm run cek:ci        # tsc + lint + build tanpa .env.local, meniru CI/Vercel
npx playwright test   # butuh Supabase lokal aktif & .env.local menunjuk lokal
```

- `npm run cek:ci` (`web/scripts/cek-build-ci.sh`) memindahkan sementara `.env.local` (dipulihkan lewat `trap`) agar build diuji dalam kondisi tanpa env seperti CI/Vercel. Wajib dijalankan setelah edit terakhir untuk setiap perubahan kode.
- E2E berjalan pada database yang ditunjuk `.env.local`; untuk lokal, reset database setelah pengujian bila data uji tidak diperlukan. Jika Supabase lokal tidak bisa dijalankan, nyalakan sendiri atau nyatakan sebagai blocker — jangan mengklaim terverifikasi.
- `npm run lint`, `npx tsc --noEmit`, `npm run build` tetap tersedia untuk pemeriksaan terpisah.

## Akun uji lokal

`bidan.rs@uji.test`, `bidan.gundih@uji.test`, `bikor.gundih@uji.test`, `kapus.gundih@uji.test`, `dinkes@uji.test` (kata sandi = `AKUN_UJI_PASSWORD`). Dibuat oleh `node --env-file=.env.local scripts/buat-akun-uji.mjs` atau `make seed-users`.
