# WhatsApp Cloud API — Operasi & Template

Rujukan detail untuk aturan WhatsApp di `AGENTS.md` dan PRD §6/§7.

## Arsitektur

- Gateway notifikasi outbound tunggal: **WhatsApp Cloud API Meta** (`web/src/lib/wa/meta.ts`). Fonnte sudah dihapus. Jangan menambah adaptor atau gateway baru tanpa pembaruan RAB dan PRD.
- Pesan masuk `log_notifikasi_wa` berstatus `QUEUED`, lalu dikirim worker `web/src/lib/wa/worker.ts`.
- Retry maksimal 3 kali dengan exponential backoff; kegagalan permanen menjadi `FAILED`.
- Kegagalan WA ke pasien memicu notifikasi ke Bidan Kelurahan atau Kepala Puskesmas/Bidan Koordinator.
- Tidak ada webhook balasan pasien dan tidak ada mesin skrining interaktif pada fase ini.
- Jangan menambah template KF atau pesan skrining interaktif.

## Template

Template yang dipakai: `WA-ASSIGN-01`, `WA-REMIND-24H`, `WA-ALERT-48H`, `WA-EDU-PASIEN`, `WA-EMERGENCY`, dan `WA-PASIEN-GAGAL` untuk kegagalan WA pasien (PRD §7.3, lihat `docs/adr/0001-template-wa-pasien-gagal.md`). Teks lengkap ada di PRD §6.2 dan `web/src/lib/wa/template.ts`.

| Template | Pemicu | Penerima | Prioritas |
|---|---|---|---|
| `WA-ASSIGN-01` | KRS berhasil disimpan | Bidan Kelurahan, Kepala Puskesmas, dan Bidan Koordinator | High |
| `WA-REMIND-24H` | T₀ + 24 jam, belum ada laporan | Bidan Kelurahan | Normal |
| `WA-ALERT-48H` | T₀ + 48 jam, belum ada laporan | Kepala Puskesmas dan Bidan Koordinator | High |
| `WA-EDU-PASIEN` | KRS berhasil disimpan | Ibu nifas | Normal |
| `WA-EMERGENCY` | Tanda bahaya terdeteksi | Bidan Kelurahan, Kepala Puskesmas, dan Bidan Koordinator | Urgent |

Pemisah baris pada parameter pesan WA wajib dipertahankan (jangan diratakan menjadi spasi).

## Mengubah teks template di Meta (Graph API)

- Template `simnifas_*` yang aktif tinggal di WABA Cloud API **`2201152160753381`** — **bukan** WABA `2037515857165109` (akun WhatsApp Business app/SMB yang menolak semua Graph API dengan error `2388339`). Percobaan pada akun SMB atau akun tak terakses lama hanya menghasilkan `SMB_ACCOUNT_NOT_ON_COEX`/`NOT_AUTHORIZED`.
- Cara edit: `GET /{waba_id}/message_templates` untuk membaca `components`, lalu `POST /{template_id}` dengan components yang sama persis (termasuk `example`) dan hanya teks yang diubah; token system user harus punya scope `whatsapp_business_management`. Setelah edit status template menjadi `PENDING` (re-review otomatis Meta) — jangan andalkan pengiriman dari template itu sampai kembali `APPROVED`.
- **Jangan mengedit template aktif di tempat**; buat nama baru sebagai cadangan. Terakhir diubah 2026-12-11: penutup `WA-ASSIGN-01`/`WA-REMIND-24H`/`WA-ALERT-48H` SIM-NIFAS → SI-NIFA lewat jalur ini.
- `WA_PHONE_NUMBER_ID` di `.env.local` masih menunjuk nomor test (akun test `1443291811348414`, tanpa template `simnifas_*` — uji kirim via nomor test gagal `132001`); environment hosting wajib memakai `phone_number_id` produksi `1505392649320535` (+62 853-3783-7195).
- Template cadangan `sinifa_assign_02`, `sinifa_remind_24h`, `sinifa_alert_48h` dibuat 2026-12-12 dengan body identik dan berstatus `PENDING`; ganti nama di `web/src/lib/wa/meta.ts` hanya setelah cadangan `APPROVED` (rincian di `docs/TEMPLATE_WA_META.md`).
- Varian tanpa tautan `sinifa_assign_03`, `sinifa_remind_24h_02`, `sinifa_alert_48h_02` dibuat 2026-12-12 (parameter URL token dibuang, 12/4/5 parameter) berstatus `PENDING` saat dibuat. Hanya dipakai bila URL produksi belum siap atau verifikasi Meta menahan template ber-tautan; bila dipakai, token kunjungan diserahkan lewat kanal lain.

## URL produksi

URL produksi aplikasi adalah **`https://sinifa.app/`**. Dua hal yang berbeda:

1. **Contoh parameter di Meta** (`example.body_text`) hanya contoh untuk peninjauan Meta, tidak pernah terkirim ke penerima. Isi dengan format produksi `https://sinifa.app/visit/<token-contoh>` — bukan `app.example.go.id`.
2. **URL yang benar-benar terkirim** dibangun saat runtime sebagai `${NEXT_PUBLIC_APP_URL}/visit/${token}` (`web/src/lib/wa/penugasan.ts`, `web/src/lib/wa/sla.ts`). Environment produksi wajib menyetel `NEXT_PUBLIC_APP_URL=https://sinifa.app`; default kode `http://localhost:3000` (`web/src/lib/env.ts`), jadi link WA salah alamat bila variabel itu tidak diisi di hosting.
