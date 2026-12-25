-- =====================================================================
-- SI-NIFA — Ekspansi Puskesmas Kalijudan
-- Memindahkan dan mengaktifkan kembali 3 kelurahan yang sebelumnya
-- terpetakan ke Puskesmas Mulyorejo: Dukuh Sutorejo, Kalijudan, Kalisari.
-- Database lokal kosong dibangun dari seed.sql yang sudah memuat Kalijudan.
-- =====================================================================

do $$
begin
    -- Hanya berjalan pada database yang master wilayahnya sudah terisi (production).
    if exists (select 1 from public.m_puskesmas where nama_puskesmas = 'Puskesmas Mulyorejo') then
        insert into public.m_puskesmas (nama_puskesmas, kecamatan)
        values ('Puskesmas Kalijudan', 'Mulyorejo')
        on conflict (nama_puskesmas) do nothing;

        insert into public.m_kelurahan (puskesmas_id, nama_kelurahan, kecamatan)
        select p.id, v.nama_kelurahan, 'Mulyorejo'
          from public.m_puskesmas p
          cross join (values ('Dukuh Sutorejo'), ('Kalijudan'), ('Kalisari')) as v(nama_kelurahan)
         where p.nama_puskesmas = 'Puskesmas Kalijudan'
        on conflict (kecamatan, nama_kelurahan) do nothing;

        update public.m_kelurahan k
           set puskesmas_id = p.id,
               aktif = true
          from public.m_puskesmas p
         where p.nama_puskesmas = 'Puskesmas Kalijudan'
           and k.kecamatan = 'Mulyorejo'
           and k.nama_kelurahan in ('Dukuh Sutorejo', 'Kalijudan', 'Kalisari');
    end if;
end $$;
