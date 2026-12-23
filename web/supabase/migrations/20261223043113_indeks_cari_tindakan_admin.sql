-- Pencarian nama admin di tabel tindakan admin memakai ILIKE '%kata%'.
-- Indeks GIN trigram membuat pencarian tetap cepat saat log_audit_admin bertambah.
create extension if not exists pg_trgm with schema extensions;

create index if not exists idx_audit_admin_aktor_nama_trgm
    on log_audit_admin using gin (aktor_nama extensions.gin_trgm_ops);
