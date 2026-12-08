-- Bidan kelurahan boleh menginput pemulangan (KRS) untuk ibu di kelurahannya sendiri,
-- dengan memilih RS asal; pasien langsung menjadi dampingannya.
comment on column tr_discharge.bidan_rs_id is 'Pengguna yang menginput KRS (Bidan RS atau Bidan Kelurahan).';

drop policy if exists discharge_input on tr_discharge;
create policy discharge_input on tr_discharge for insert to authenticated
    with check (
        bidan_rs_id = (select auth.uid())
        and (
            ((select (profil_saya()).role) = 'BIDAN_RS'
                and rs_asal_id = (select (profil_saya()).rumah_sakit_id))
            or ((select (profil_saya()).role) = 'BIDAN_KELURAHAN'
                and kelurahan_id = (select (profil_saya()).kelurahan_id))
        )
    );

-- Versi ini mempertahankan enkripsi kolom dari migrasi 20261117114213.
create or replace function discharge_sebelum_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
    nik_asli text := new.nik;
begin
    new.deadline_sla := new.waktu_krs + interval '48 hours';
    new.token_expires_at := new.waktu_krs + interval '7 days';
    select puskesmas_id into new.puskesmas_id from m_kelurahan where id = new.kelurahan_id;
    -- Penginput bila ia bidan kelurahan setempat, selain itu bidan kelurahan aktif pertama.
    new.bidan_kelurahan_id := null;
    select id into new.bidan_kelurahan_id
      from users
     where id = auth.uid() and role = 'BIDAN_KELURAHAN' and kelurahan_id = new.kelurahan_id and is_active;
    if new.bidan_kelurahan_id is null then
        select id into new.bidan_kelurahan_id
          from users
         where role = 'BIDAN_KELURAHAN' and kelurahan_id = new.kelurahan_id and is_active
         order by created_at
         limit 1;
    end if;

    new.nik_hash := hash_nik(nik_asli);
    new.nik := enkripsi_nifas(new.nik);
    new.no_whatsapp_ibu := enkripsi_nifas(new.no_whatsapp_ibu);
    new.diagnosis_sebelum_pulang := enkripsi_nifas(new.diagnosis_sebelum_pulang);
    new.diagnosis_perawatan := enkripsi_nifas(new.diagnosis_perawatan);
    new.rekomendasi_perawatan_rumah := enkripsi_nifas(new.rekomendasi_perawatan_rumah);
    return new;
end $$;
