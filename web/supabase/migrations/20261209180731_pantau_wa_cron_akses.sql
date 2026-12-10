-- Audit celah E1, E8, H7: status WA per pasien, pemantauan cron, dan jejak akses data pasien.
-- Semua perubahan bersifat tambahan (tabel & fungsi baru); tidak ada data yang diubah atau dihapus.

-- E1: status kiriman WA satu pasien, tanpa isi pesan dan tanpa nomor tujuan.
-- Hanya pengguna yang berhak melihat pasien itu (RLS tr_discharge) yang mendapat baris.
create or replace function status_wa_pasien(p_discharge uuid)
returns table (
    template_id varchar,
    peran_penerima varchar,
    status_pengiriman varchar,
    kode_error text,
    jumlah_percobaan smallint,
    created_at timestamptz
)
language sql stable security definer set search_path = public as $$
    select l.template_id, l.peran_penerima, l.status_pengiriman, l.kode_error, l.jumlah_percobaan, l.created_at
      from log_notifikasi_wa l
      join tr_discharge d on d.id = l.discharge_id
     where l.discharge_id = p_discharge
       and boleh_lihat_discharge(d.puskesmas_id, d.kelurahan_id, d.rs_asal_id)
     order by l.created_at;
$$;
revoke all on function status_wa_pasien(uuid) from public, anon;
grant execute on function status_wa_pasien(uuid) to authenticated, service_role;

-- E8: jalannya cron terakhir, hanya untuk Superadmin Dinkes (dan service role untuk /api/health).
create or replace function status_cron()
returns table (terakhir_mulai timestamptz, terakhir_status text, gagal_24_jam bigint)
language plpgsql stable security definer set search_path = public as $$
begin
    if auth.role() is distinct from 'service_role'
       and not exists (select 1 from profil_saya() p where p.role = 'SUPERADMIN_DINKES') then
        raise exception 'akses ditolak' using errcode = '42501';
    end if;
    -- Lingkungan tanpa pg_cron (mis. CI) mengembalikan nol baris, bukan error.
    if to_regclass('cron.job_run_details') is null then
        return;
    end if;
    return query execute $q$
        select max(r.start_time),
               (array_agg(r.status order by r.start_time desc))[1]::text,
               count(*) filter (where r.status = 'failed' and r.start_time > now() - interval '24 hours')
          from cron.job_run_details r
          join cron.job j on j.jobid = r.jobid
         where j.jobname = 'sim-nifas-tiap-menit'
    $q$;
end;
$$;
revoke all on function status_cron() from public, anon;
grant execute on function status_cron() to authenticated, service_role;

-- H7: jejak siapa membuka atau mengubah data pasien. Ditulis server (service role); dibaca Superadmin.
create table if not exists log_akses_pasien (
    id bigint generated always as identity primary key,
    discharge_id uuid not null references tr_discharge(id) on delete cascade,
    aktor_id uuid references users(id) on delete set null,
    aksi varchar(30) not null, -- LIHAT / UBAH_STATUS / TUTUP_ALERT
    created_at timestamptz not null default now()
);
create index if not exists idx_akses_pasien_discharge on log_akses_pasien (discharge_id, created_at desc);
create index if not exists idx_akses_pasien_aktor on log_akses_pasien (aktor_id);

alter table log_akses_pasien enable row level security;
drop policy if exists akses_pasien_baca on log_akses_pasien;
create policy akses_pasien_baca on log_akses_pasien for select to authenticated
    using ((select (profil_saya()).role) = 'SUPERADMIN_DINKES');
