-- Upaya kunjungan yang tidak bertemu ibu (audit C4 / usulan PRD P4).
-- Hanya catatan: tidak menutup tugas kunjungan, tidak mengubah status_kunjungan maupun SLA.
-- Aditif: tabel baru, tidak menyentuh data yang ada.
create table if not exists tr_kunjungan_gagal (
    id uuid primary key default gen_random_uuid(),
    discharge_id uuid not null references tr_discharge(id) on delete cascade,
    alasan varchar(30) not null
        check (alasan in ('TIDAK_DI_RUMAH', 'ALAMAT_TIDAK_DITEMUKAN', 'PINDAH_ALAMAT', 'LAINNYA')),
    catatan text, -- terenkripsi, bisa memuat alamat atau keterangan keluarga
    pelapor_id uuid references users(id) on delete set null, -- null bila dikirim lewat tautan WhatsApp tanpa login
    created_at timestamptz not null default now()
);

create index if not exists idx_kunjungan_gagal_discharge on tr_kunjungan_gagal (discharge_id, created_at desc);
create index if not exists idx_kunjungan_gagal_pelapor on tr_kunjungan_gagal (pelapor_id);

create or replace function enkripsi_kunjungan_gagal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    new.catatan := enkripsi_nifas(new.catatan);
    return new;
end $$;
revoke all on function enkripsi_kunjungan_gagal() from public, anon, authenticated;

drop trigger if exists trg_kunjungan_gagal_enkripsi on tr_kunjungan_gagal;
create trigger trg_kunjungan_gagal_enkripsi before insert on tr_kunjungan_gagal
for each row execute function enkripsi_kunjungan_gagal();

-- Dibaca sesuai cakupan pasiennya; ditulis hanya oleh server (service role) setelah token/sesi diperiksa.
alter table tr_kunjungan_gagal enable row level security;
drop policy if exists kunjungan_gagal_baca on tr_kunjungan_gagal;
create policy kunjungan_gagal_baca on tr_kunjungan_gagal for select to authenticated
    using (exists (select 1 from tr_discharge d where d.id = discharge_id));
