-- Perbaikan tampilan dashboard RS: nama Bidan Kelurahan penanggung jawab
-- selalu kosong ("Bidan: belum ada") untuk role BIDAN_RS karena policy
-- users_baca tidak memberi BIDAN_RS hak baca baris users Bidan Kelurahan,
-- sehingga join tr_discharge.bidan_kelurahan_id -> users menghasilkan null.
-- Policy tambahan ini hanya membuka baris BK yang benar-benar menjadi
-- penanggung jawab pasien dari RS milik akun RS yang bersangkutan.

create policy users_baca_rs_bk on public.users for select to authenticated
    using (
        (select (profil_saya()).role) = 'BIDAN_RS'
        and role = 'BIDAN_KELURAHAN'
        and exists (
            select 1 from public.tr_discharge d
            where d.bidan_kelurahan_id = users.id
              and d.rs_asal_id = (select (profil_saya()).rumah_sakit_id)
        )
    );
