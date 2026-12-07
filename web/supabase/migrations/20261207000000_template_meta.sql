-- Pengiriman WA pindah ke template Cloud API Meta: nilai variabel {{n}} disimpan terpisah.
alter table log_notifikasi_wa add column if not exists parameter_template text[];

-- Antrean lama (teks bebas Fonnte) tidak punya parameter template, jadi tidak bisa dikirim lewat Meta.
update log_notifikasi_wa
   set status_pengiriman = 'DIBATALKAN', next_retry_at = null
 where status_pengiriman = 'QUEUED' and parameter_template is null;
