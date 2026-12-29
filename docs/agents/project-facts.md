# Fakta Proyek & Domain — SIM-NIFAS Surabaya

Rujukan operasional untuk konteks yang tidak sepenuhnya ada di PRD. Jika bertentangan dengan `docs/PRD_SIM_NIFAS_SURABAYA.md`, PRD yang berlaku.

## Ringkasan & status production

- Sistem informasi monitoring *discharge planning* ibu nifas untuk kegiatan Pengabdian Masyarakat (Pengmas) di Surabaya.
- **Faskes percontohan**: 7 kecamatan, 16 Puskesmas, dan 15 RS sesuai PRD §2.2 dan `web/supabase/seed.sql`.
- **Alur inti**: Bidan RS atau Bidan Koordinator menginput KRS → sistem menghitung SLA 2×24 jam dan menerbitkan token → WhatsApp mengirim penugasan dan edukasi → Bidan Kelurahan mengisi laporan kunjungan rumah → triase otomatis → dashboard dan Red Alert.
- **Sifat sistem**: *standalone*, tanpa integrasi SIMPUS/SatuSehat pada fase pilot. Export CSV (`GET /api/v1/dashboard/export`) sudah diimplementasikan dan diuji, bukan backlog.
- **Prinsip klinis**: deterministik, *strictly no LLM*. Semua triase mengikuti PRD §7.2, bukan model generatif.
- **Skala pilot dan RAB** bersifat bisnis, bukan spesifikasi teknis. Rujuk `PLAN.md` dan spreadsheet anggaran. `PLAN.md` di-gitignore dan tidak boleh di-push.
- **Status production (24 Desember 2026)**: aplikasi sudah dipakai di production dengan data pasien asli. Pengembangan berjalan sebagai *continuous development*: perubahan harus aditif/backward-compatible, tidak mengubah SLA 2×24 jam atau data berjalan tanpa persetujuan PRD/pengguna, dan tidak mengharuskan penghentian layanan.

## Onboarding pasien & kontak

1. **Pendaftaran saat discharge planning** dilakukan **Bidan RS** lewat `/krs` (asal = RS-nya sendiri, tanpa isian lokasi), atau **Bidan Koordinator** yang mencatat pemulangan dari Puskesmas-nya sendiri (default) atau dari RS mana saja di Surabaya (kelurahan dalam puskesmasnya). Data: NIK 16 digit, nama ibu, nomor WhatsApp ibu, alamat dan kelurahan, diagnosis sebelum pulang, diagnosis perawatan, anjuran perawatan rumah, jadwal kontrol ulang, dan faskes kontrol. Sistem mengunci Puskesmas pembina dan Bidan Kelurahan berdasarkan `kelurahan_id`.
2. **Kontak**: WhatsApp ibu nifas (edukasi, jadwal kontrol, 5 tanda bahaya nifas); WhatsApp Bidan Kelurahan (penugasan, pengingat 24 jam, peringatan darurat); WhatsApp Kepala Puskesmas dan Bidan Koordinator (tembusan penugasan, eskalasi 48 jam, peringatan darurat).
3. PRD tidak memuat field kontak darurat suami/pendamping. Jangan menambahkannya tanpa perubahan PRD.

## Siklus hidup pasien (SLA 2×24 jam)

1. Saat KRS disimpan: `deadline_sla = waktu_krs + 48 jam`, token kunjungan 64 hex berlaku 7 hari, Puskesmas dan Bidan Kelurahan ditetapkan.
2. Status kunjungan: `PENDING` (belum lapor, belum lewat deadline), `VISITED_ON_TIME` (lapor ≤ deadline), `VISITED_LATE` (lapor > deadline), `NOT_VISITED` (deadline lewat tanpa laporan).
3. Status kesehatan: `SEHAT`, `KOMPLIKASI`, `TANDA_BAHAYA`, `DIRAWAT_KEMBALI`, `MENINGGAL`.
4. Setelah laporan diterima, pasien tetap tampil di dashboard untuk pemantauan dan audit maternal. Status lanjutan `DIRAWAT_KEMBALI`/`MENINGGAL` diubah manual oleh nakes berwenang.
5. PRD tidak mengatur siklus KF1–KF4 atau pemantauan 42 hari. Jangan mengimplementasikan alur tersebut tanpa perubahan PRD.

## Role & RBAC (PRD §2.1)

| Role | Cakupan | Hak utama |
|---|---|---|
| `BIDAN_RS` | RS asal | Input KRS; baca dashboard unit RS; baca Red Alert unit RS |
| `BIDAN_KELURAHAN` | Kelurahan | Isi laporan kunjungan via token; dashboard kelurahan; tindak lanjut Red Alert |
| `KEPALA_PUSKESMAS` | Puskesmas | Dashboard puskesmas; baca laporan; tindak lanjut Red Alert; eskalasi |
| `BIDAN_KOORDINATOR` | Satu Puskesmas (dibuat Superadmin via `/admin`) | Input KRS: pulang dari Puskesmas sendiri (default) atau RS mana saja di Surabaya; kelurahan dalam puskesmasnya; dashboard puskesmas; tindak lanjut Red Alert; edit administratif & soft delete pasien dalam wilayahnya. Tidak mengisi laporan kunjungan |
| `SUPERADMIN_DINKES` | Kota Surabaya | Dashboard global; tindak lanjut Red Alert; manajemen master faskes dan user |
| Ibu nifas | Nomor WhatsApp | Penerima pesan edukasi dan pengingat; bukan pengguna web |

- Halaman `/admin` untuk Superadmin Dinkes: tambah master Puskesmas/RS/kelurahan, buat akun tenaga kesehatan, ubah profil akun (nama, WhatsApp, role, faskes), aktifkan/nonaktifkan akun, reset kata sandi, dan baca audit perubahan admin (`log_audit_admin`). Halaman `/admin/master` untuk mengubah master faskes. Akun uji awal dapat dibuat melalui `web/scripts/buat-akun-uji.mjs`.
- Pindah kelurahan pasien ke puskesmas lain hanya boleh `SUPERADMIN_DINKES`; `KEPALA_PUSKESMAS` dan `BIDAN_KOORDINATOR` hanya boleh mengoreksi kelurahan di puskesmasnya sendiri. Setelah laporan kunjungan masuk, koreksi kelurahan hanya boleh `SUPERADMIN_DINKES`; laporan dan token dipertahankan, WA penugasan tidak dikirim ulang. Mengubah `puskesmas_id` master kelurahan yang sudah dipakai `tr_discharge` ditolak; perpindahan wilayah lewat migrasi backfill.

## Deliverables

- **PRD**: `docs/PRD_SIM_NIFAS_SURABAYA.md` — source of truth.
- **Project Charter**: `docs/PROJECT_CHARTER_MONITORING_NIFAS.docx`, dibuat via `uv run python tools/report_docs/main.py`.
- **Diagram**: `FLOWCHART.md`, `docs/DRAWIO_STYLE_GUIDE.md`, dan `docs/assets/flowchart_*.png`; render via `uv run python tools/report_docs/render_charts.py`.
- **Aplikasi web**: `web/` (Next.js 15 App Router, TypeScript, Tailwind v4).
- **Skema database**: `web/supabase/migrations/` (skema, trigger SLA/triase, RLS, antrean WA, RPC analitik, enkripsi kolom, ekstensi penjadwal).
- **Uji E2E**: `web/e2e/alur.spec.ts`.

## RAB & keputusan gateway

- RAB, tarif pesan, dan proyeksi biaya adalah dokumen bisnis; letakkan rincian di `PLAN.md` atau spreadsheet anggaran, bukan di dokumen kode.
- Implementasi saat ini memakai WhatsApp Cloud API Meta. Jangan mengklaim tarif Meta Cloud API sebagai biaya implementasi selama gateway final belum diputuskan. Perbedaan gateway wajib diselaraskan dengan RAB sebelum pilot.

## Spesifikasi teknis & infrastruktur

1. **Aplikasi web**: Next.js 15 App Router, TypeScript. Backend berupa Server Components, Server Actions, dan Route Handlers di `web/src/app/api/`.
2. **Basis data, Auth, Realtime**: Supabase (PostgreSQL, Auth, Realtime, RLS). Skema, trigger, RPC, dan policy di `web/supabase/migrations/`. Service role hanya di server (`web/src/lib/supabase/server.ts`); browser memakai anon key + RLS.
3. **API**: `POST /api/v1/discharge`, `GET /api/v1/visit/[token]`, `POST /api/v1/visit/submit`, `GET /api/v1/dashboard/analytics`, `GET /api/v1/dashboard/export` (CSV sesuai filter/kategori), `GET /api/cron` dengan `Authorization: Bearer <CRON_SECRET>`, `GET /api/health`.
4. **WhatsApp**: Cloud API Meta (`web/src/lib/wa/meta.ts`), antrean `log_notifikasi_wa`, worker `web/src/lib/wa/worker.ts`, webhook status `/api/v1/wa/webhook`, cron SLA `web/src/lib/wa/sla.ts`. Detail di `docs/agents/whatsapp.md`.
5. **CSP**: `web/src/middleware.ts`. Origin Supabase lokal (`http://127.0.0.1:54321` dan `ws://127.0.0.1:54321`) wajib diizinkan pada `connect-src` agar Realtime berfungsi.
6. **Deployment**: Dockerfile standalone non-root, `docker-compose.yml`, dan CI/CD. Job deploy nonaktif sampai `DEPLOY_ENABLED=true`.

## Roadmap

Roadmap rekayasa, status milestone, linimasa pilot, risiko, dan keputusan arah proyek ada di `PLAN.md` (gitignored, jangan di-push). Perbarui `PLAN.md` saat arah berubah.
