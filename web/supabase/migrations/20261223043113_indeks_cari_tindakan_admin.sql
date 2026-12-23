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
