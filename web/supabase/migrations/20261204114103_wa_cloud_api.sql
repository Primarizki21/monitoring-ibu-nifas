-- WhatsApp Cloud API: korelasi status lewat wamid dan parameter template.

alter table log_notifikasi_wa
    add column if not exists parameter_template text,
    add column if not exists wamid text,
    add column if not exists dikirim_at timestamptz,
    add column if not exists diterima_at timestamptz,
    add column if not exists dibaca_at timestamptz,
    add column if not exists kode_error text;

comment on column log_notifikasi_wa.status_pengiriman is 'QUEUED / SENT / DELIVERED / READ / FAILED';
comment on column log_notifikasi_wa.parameter_template is 'JSON array parameter template Cloud API, terenkripsi seperti pesan_terkirim';

-- Satu wamid hanya boleh menempel ke satu baris antrean.
create unique index if not exists idx_log_wa_wamid on log_notifikasi_wa (wamid) where wamid is not null;

-- parameter_template memuat data pasien yang sama dengan pesan, jadi ikut dienkripsi.
create or replace function enkripsi_pesan_wa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    new.pesan_terkirim := enkripsi_nifas(new.pesan_terkirim);
    new.parameter_template := enkripsi_nifas(new.parameter_template);
    return new;
end $$;
