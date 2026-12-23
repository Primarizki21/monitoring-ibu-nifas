-- Pencarian nama admin di tabel tindakan admin memakai ILIKE '%kata%'.
-- Indeks GIN trigram membuat pencarian tetap cepat saat log_audit_admin bertambah.
-- Tangani pg_trgm yang sudah terpasang di schema lain (mis. public).
create schema if not exists extensions;

do $$
declare
    skema text;
begin
    select n.nspname into skema
    from pg_extension e
    join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'pg_trgm';

    if skema is null then
        execute 'create extension pg_trgm with schema extensions';
        skema := 'extensions';
    end if;

    execute format(
        'create index if not exists idx_audit_admin_aktor_nama_trgm on log_audit_admin using gin (aktor_nama %I.gin_trgm_ops)',
        skema
    );
end $$;

-- Daftar admin untuk filter tindakan: distinct di SQL, dikirim sebagai satu jsonb
-- agar tidak terpotong batas 1000 baris PostgREST. Hanya Superadmin Dinkes yang boleh memanggil.
create or replace function public.aktor_admin_unik()
returns jsonb
language plpgsql
stable
set search_path = public
as $$
begin
    if not exists (
        select 1 from profil_saya() p where p.role = 'SUPERADMIN_DINKES'
    ) then
        raise exception 'Hanya Superadmin Dinkes yang boleh membaca daftar admin' using errcode = '42501';
    end if;
    return (
        select coalesce(jsonb_agg(nama order by nama), '[]'::jsonb)
        from (
            select distinct l.aktor_nama::text as nama
            from log_audit_admin l
            where l.aktor_nama <> ''
        ) s
    );
end;
$$;

revoke execute on function public.aktor_admin_unik() from public, anon;
grant execute on function public.aktor_admin_unik() to authenticated;
