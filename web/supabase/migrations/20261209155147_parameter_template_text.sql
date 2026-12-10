-- Database lama sempat punya parameter_template bertipe text[] (migrasi prototype template_meta),
-- sehingga "add column if not exists ... text" di wa_cloud_api tidak mengubahnya.
-- Kode menyimpan JSON array terenkripsi sebagai teks, jadi kolom harus text.
do $$
begin
    if (select data_type from information_schema.columns
         where table_schema = 'public' and table_name = 'log_notifikasi_wa'
           and column_name = 'parameter_template') = 'ARRAY' then
        alter table public.log_notifikasi_wa
            alter column parameter_template type text
            using case when parameter_template is null then null
                       else public.enkripsi_nifas(array_to_json(parameter_template)::text) end;
    end if;
end $$;
