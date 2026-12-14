-- Catatan asuhan kebidanan dipecah menjadi tiga field terstruktur
-- (anamnesis, pemeriksaan, tata laksana). Kolom catatan_kebidanan lama
-- dipertahankan dan dipakai ulang sebagai "catatan lain" yang opsional.
-- Kolom baru nullable agar baris lama tetap valid; kewajiban isian
-- ditegakkan di validasi aplikasi. Tanpa penghapusan kolom/data.

alter table tr_home_visit
    add column if not exists hasil_anamnesis text,
    add column if not exists hasil_pemeriksaan text,
    add column if not exists tata_laksana text;

-- Trigger sebelumnya di 20261117114213_enkripsi_kolom.sql, diperbarui hanya
-- untuk mengenkripsi tiga kolom baru dengan fungsi enkripsi yang sama.
-- Trigger trg_home_visit_sebelum_insert terpasang BEFORE INSERT saja
-- (20261029000000_skema_awal.sql); guard TG_OP membuat fungsi ini tetap aman
-- bila suatu saat terpasang untuk operasi lain.
create or replace function home_visit_sebelum_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
    d tr_discharge%rowtype;
    masalah text[] := '{}';
    status_baru status_kesehatan_ibu := 'SEHAT';
begin
    if tg_op <> 'INSERT' then
        return new;
    end if;
    select * into d from tr_discharge where id = new.discharge_id for update;

    new.bidan_pelaksana_id := coalesce(new.bidan_pelaksana_id, d.bidan_kelurahan_id);
    new.durasi_jam_sejak_krs := round(extract(epoch from new.waktu_kunjungan - d.waktu_krs) / 3600.0, 2);

    if new.suhu_tubuh > 38.0 then masalah := array_append(masalah, format('Demam %s°C', new.suhu_tubuh)); end if;
    if new.perdarahan_abnormal then masalah := array_append(masalah, 'Perdarahan banyak'); end if;
    if new.nyeri_perut_hebat then masalah := array_append(masalah, 'Nyeri perut hebat'); end if;
    if new.luka_berbau_infeksi then masalah := array_append(masalah, 'Luka berbau/infeksi'); end if;
    if new.pusing_muntah_lemas then masalah := array_append(masalah, 'Pusing/muntah/lemas'); end if;

    if cardinality(masalah) > 0 then
        status_baru := 'TANDA_BAHAYA';
    elsif new.status_hasil = 'ADA_MASALAH' then
        status_baru := 'KOMPLIKASI';
        masalah := array_append(masalah, 'Bidan melaporkan ada masalah');
    end if;

    update tr_discharge
       set status_kunjungan = case when new.waktu_kunjungan <= d.deadline_sla
                                   then 'VISITED_ON_TIME' else 'VISITED_LATE' end::status_sla_kunjungan,
           status_kesehatan = status_baru,
           is_emergency = status_baru <> 'SEHAT',
           jadwal_kunjungan_ulang = new.konfirmasi_jadwal_kontrol
     where id = d.id;

    if status_baru <> 'SEHAT' then
        insert into tr_emergency_alert (discharge_id, jenis_masalah, waktu_laporan)
        values (d.id, array_to_string(masalah, ', '), new.waktu_kunjungan);
    end if;

    new.catatan_kebidanan := enkripsi_nifas(new.catatan_kebidanan);
    new.hasil_anamnesis := enkripsi_nifas(new.hasil_anamnesis);
    new.hasil_pemeriksaan := enkripsi_nifas(new.hasil_pemeriksaan);
    new.tata_laksana := enkripsi_nifas(new.tata_laksana);
    return new;
end $$;

revoke all on function public.home_visit_sebelum_insert() from public, anon, authenticated;
