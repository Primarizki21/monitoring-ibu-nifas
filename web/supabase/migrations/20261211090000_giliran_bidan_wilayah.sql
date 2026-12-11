-- =====================================================================
-- SI-NIFA — Wilayah kerja puskesmas & penugasan bidan bergilir
-- 1. Kelurahan dapat dinonaktifkan (riwayat pasien tetap utuh)
-- 2. Wilayah kerja sesuai daftar resmi puskesmas (Desember 2026)
-- 3. pilih_bidan_giliran: bidan kelurahan se-puskesmas bergiliran;
--    yang paling lama tidak mendapat pasien menerima berikutnya
-- 4. Trigger KRS & RPC ubah_data_ibu memakai giliran per puskesmas
-- 5. Bidan kelurahan melihat seluruh pasien & rekan bidan se-puskesmas
-- 6. Pasien aktif di kelurahan yang pindah puskesmas ikut dipindahkan
-- Semua perubahan data berbasis nama, sehingga tanpa efek pada database kosong.
-- =====================================================================

-- 1. Kelurahan nonaktif ------------------------------------------------------
alter table public.m_kelurahan add column if not exists aktif boolean not null default true;

-- 2. Wilayah kerja puskesmas ---------------------------------------------------
update public.m_puskesmas set kecamatan = 'Krembangan' where nama_puskesmas = 'Puskesmas Dupak';
update public.m_puskesmas set kecamatan = 'Kenjeran' where nama_puskesmas = 'Puskesmas Sidotopo Wetan';

insert into public.m_kelurahan (puskesmas_id, nama_kelurahan, kecamatan)
select id, 'Dupak', 'Krembangan' from public.m_puskesmas where nama_puskesmas = 'Puskesmas Dupak'
on conflict (kecamatan, nama_kelurahan) do nothing;

update public.m_kelurahan k
   set puskesmas_id = p.id
  from (values
        ('Jepara', 'Puskesmas Tembok Dukuh'),
        ('Bubutan', 'Puskesmas Gundih'),
        ('Gubeng', 'Puskesmas Mojo'),
        ('Sidodadi', 'Puskesmas Simolawang'),
        ('Simokerto', 'Puskesmas Tambak Rejo'),
        ('Tambaksari', 'Puskesmas Rangkah')
       ) as v(nama_kelurahan, nama_puskesmas)
  join public.m_puskesmas p on p.nama_puskesmas = v.nama_puskesmas
 where k.nama_kelurahan = v.nama_kelurahan;

-- Di luar wilayah uji coba; sudah punya riwayat pasien sehingga tidak dihapus.
update public.m_kelurahan set aktif = false
 where nama_kelurahan in ('Dukuh Sutorejo', 'Kalijudan', 'Kalisari');

-- 3. Giliran bidan per puskesmas ------------------------------------------------
alter table public.users add column if not exists terakhir_ditugaskan_pada timestamptz;
comment on column public.users.terakhir_ditugaskan_pada is 'Waktu bidan kelurahan terakhir mendapat pasien; dasar giliran penugasan.';

-- Giliran berlanjut dari riwayat penugasan yang sudah ada.
update public.users u
   set terakhir_ditugaskan_pada = x.terakhir
  from (select bidan_kelurahan_id, max(created_at) as terakhir
          from public.tr_discharge
         where bidan_kelurahan_id is not null
         group by bidan_kelurahan_id) x
 where x.bidan_kelurahan_id = u.id;

create or replace function public.pilih_bidan_giliran(p_puskesmas uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
    v_id uuid;
begin
    if p_puskesmas is null then
        return null;
    end if;
    -- KRS bersamaan di satu puskesmas dilayani berurutan agar giliran tidak dobel.
    perform pg_advisory_xact_lock(hashtext('giliran_bidan'), hashtext(p_puskesmas::text));
    select u.id into v_id
      from public.users u
      join public.m_kelurahan k on k.id = u.kelurahan_id
     where u.role = 'BIDAN_KELURAHAN'
       and u.is_active
       and k.puskesmas_id = p_puskesmas
     order by u.terakhir_ditugaskan_pada nulls first, u.created_at, u.id
     limit 1;
    if v_id is not null then
        update public.users set terakhir_ditugaskan_pada = clock_timestamp() where id = v_id;
    end if;
    return v_id;
end $$;

revoke all on function public.pilih_bidan_giliran(uuid) from public, anon, authenticated;

-- 4a. Trigger KRS (versi 20261207010000, dengan enkripsi kolom) -----------------
create or replace function discharge_sebelum_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
    nik_asli text := new.nik;
begin
    new.deadline_sla := new.waktu_krs + interval '48 hours';
    new.token_expires_at := new.waktu_krs + interval '7 days';
    select puskesmas_id into new.puskesmas_id from m_kelurahan where id = new.kelurahan_id and aktif;
    if new.puskesmas_id is null then
        raise exception 'Kelurahan tidak aktif atau tidak dikenal.' using errcode = '23503';
    end if;
    new.bidan_kelurahan_id := pilih_bidan_giliran(new.puskesmas_id);

    new.nik_hash := hash_nik(nik_asli);
    new.nik := enkripsi_nifas(new.nik);
    new.no_whatsapp_ibu := enkripsi_nifas(new.no_whatsapp_ibu);
    new.diagnosis_sebelum_pulang := enkripsi_nifas(new.diagnosis_sebelum_pulang);
    new.diagnosis_perawatan := enkripsi_nifas(new.diagnosis_perawatan);
    new.rekomendasi_perawatan_rumah := enkripsi_nifas(new.rekomendasi_perawatan_rumah);
    return new;
end $$;

-- 4b. RPC ubah_data_ibu (versi 20261210192852): pindah puskesmas = giliran baru, se-puskesmas = bidan tetap

create or replace function public.ubah_data_ibu(p_id uuid, p_alasan text, p_data jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v_profil public.users%rowtype;
    v_baris public.tr_discharge%rowtype;
    v_has_visit boolean;
    v_berubah text[] := '{}';
    v_admin_berubah boolean := false;
    v_klinis_berubah boolean := false;
    v_kelurahan_berubah boolean := false;
    v_token_baru text;
    v_bidan_baru uuid;
    v_pusk_baru uuid;
begin
    v_profil := profil_saya();
    if v_profil.id is null then
        raise exception 'Sesi tidak valid.';
    end if;
    if coalesce(trim(p_alasan), '') = '' or length(trim(p_alasan)) < 5 then
        raise exception 'Alasan perubahan wajib diisi (minimal 5 huruf).';
    end if;
    if p_data is null then
        raise exception 'Data perubahan kosong.';
    end if;

    select * into v_baris from public.tr_discharge where id = p_id for update;
    if not found then
        raise exception 'Data ibu tidak ditemukan.';
    end if;
    if v_baris.dihapus_pada is not null then
        raise exception 'Data ibu sudah dihapus.';
    end if;

    v_has_visit := exists (select 1 from public.tr_home_visit where discharge_id = p_id);

    -- Deteksi perubahan bidang administratif (dibandingkan apa adanya;
    -- NIK & telepon adalah kolom terenkripsi sehingga dibandingkan hasil dekripsinya)
    if p_data ? 'nama_ibu' and (p_data->>'nama_ibu') is distinct from v_baris.nama_ibu then
        v_berubah := array_append(v_berubah, 'nama_ibu'); v_admin_berubah := true;
    end if;
    if p_data ? 'nik' and (p_data->>'nik') is distinct from dekripsi_nifas_satu(v_baris.nik) then
        v_berubah := array_append(v_berubah, 'nik'); v_admin_berubah := true;
    end if;
    if p_data ? 'no_whatsapp_ibu' and (p_data->>'no_whatsapp_ibu') is distinct from dekripsi_nifas_satu(v_baris.no_whatsapp_ibu) then
        v_berubah := array_append(v_berubah, 'no_whatsapp_ibu'); v_admin_berubah := true;
    end if;
    if p_data ? 'alamat_lengkap' and (p_data->>'alamat_lengkap') is distinct from v_baris.alamat_lengkap then
        v_berubah := array_append(v_berubah, 'alamat_lengkap'); v_admin_berubah := true;
    end if;
    if p_data ? 'jadwal_kunjungan_ulang' and (p_data->>'jadwal_kunjungan_ulang')::date is distinct from v_baris.jadwal_kunjungan_ulang then
        v_berubah := array_append(v_berubah, 'jadwal_kunjungan_ulang'); v_admin_berubah := true;
    end if;
    if p_data ? 'faskes_kunjungan_ulang' and (p_data->>'faskes_kunjungan_ulang')::public.tipe_faskes_rujukan is distinct from v_baris.faskes_kunjungan_ulang then
        v_berubah := array_append(v_berubah, 'faskes_kunjungan_ulang'); v_admin_berubah := true;
    end if;

    -- Deteksi perubahan bidang klinis (kolom terenkripsi)
    if p_data ? 'diagnosis_sebelum_pulang' and (p_data->>'diagnosis_sebelum_pulang') is distinct from dekripsi_nifas_satu(v_baris.diagnosis_sebelum_pulang) then
        v_berubah := array_append(v_berubah, 'diagnosis_sebelum_pulang'); v_klinis_berubah := true;
    end if;
    if p_data ? 'diagnosis_perawatan' and (p_data->>'diagnosis_perawatan') is distinct from dekripsi_nifas_satu(v_baris.diagnosis_perawatan) then
        v_berubah := array_append(v_berubah, 'diagnosis_perawatan'); v_klinis_berubah := true;
    end if;
    if p_data ? 'rekomendasi_perawatan_rumah' and (p_data->>'rekomendasi_perawatan_rumah') is distinct from dekripsi_nifas_satu(v_baris.rekomendasi_perawatan_rumah) then
        v_berubah := array_append(v_berubah, 'rekomendasi_perawatan_rumah'); v_klinis_berubah := true;
    end if;

    v_kelurahan_berubah := (p_data ? 'kelurahan_id')
        and (p_data->>'kelurahan_id')::uuid is distinct from v_baris.kelurahan_id;
    if v_kelurahan_berubah then
        v_berubah := array_append(v_berubah, 'kelurahan_id');
        v_admin_berubah := true;
    end if;

    -- Aturan kewenangan
    if v_admin_berubah and v_profil.role not in ('SUPERADMIN_DINKES', 'KEPALA_PUSKESMAS', 'BIDAN_KOORDINATOR') then
        raise exception 'Peran ini tidak berwenang mengubah data administratif ibu.';
    end if;
    if (v_admin_berubah or v_klinis_berubah)
       and not (v_profil.role = 'SUPERADMIN_DINKES'
                or boleh_lihat_discharge(v_baris.puskesmas_id, v_baris.kelurahan_id, v_baris.rs_asal_id)) then
        raise exception 'Ibu ini berada di luar wilayah Anda.';
    end if;
    if v_kelurahan_berubah and v_has_visit then
        raise exception 'Kelurahan tidak dapat diubah setelah laporan kunjungan masuk.';
    end if;
    if v_klinis_berubah and not (
        v_profil.role = 'SUPERADMIN_DINKES'
        or (not v_has_visit and (
            v_profil.id = v_baris.bidan_rs_id
            or (v_profil.role = 'KEPALA_PUSKESMAS'
                and exists (select 1 from public.users c
                             where c.id = v_baris.bidan_rs_id
                               and c.role = 'BIDAN_KOORDINATOR'
                               and c.puskesmas_id = v_profil.puskesmas_id))
        ))
    ) then
        raise exception 'Field klinis hanya dapat dikoreksi penginput sebelum laporan kunjungan masuk.';
    end if;

    -- Tanpa perubahan apa pun: tidak ada pembaruan dan tidak ada audit.
    if cardinality(v_berubah) = 0 then
        return jsonb_build_object(
            'berubah', to_jsonb(v_berubah),
            'kelurahan_berubah', false,
            'token_kunjungan', v_baris.token_kunjungan,
            'bidan_kelurahan_id', v_baris.bidan_kelurahan_id,
            'puskesmas_id', v_baris.puskesmas_id
        );
    end if;

    v_bidan_baru := v_baris.bidan_kelurahan_id;
    v_pusk_baru := v_baris.puskesmas_id;
    v_token_baru := v_baris.token_kunjungan;
    if v_kelurahan_berubah then
        select puskesmas_id into v_pusk_baru
          from public.m_kelurahan
         where id = (p_data->>'kelurahan_id')::uuid
           and aktif;
        if v_pusk_baru is null then
            raise exception 'Kelurahan tujuan tidak ditemukan.';
        end if;
        if v_pusk_baru is distinct from v_baris.puskesmas_id then
            v_bidan_baru := pilih_bidan_giliran(v_pusk_baru);
        end if;
        v_token_baru := encode(extensions.gen_random_bytes(32), 'hex');
    end if;

    update public.tr_discharge set
        nama_ibu = case when 'nama_ibu' = any (v_berubah) then p_data->>'nama_ibu' else nama_ibu end,
        nik = case when 'nik' = any (v_berubah) then enkripsi_nifas(p_data->>'nik') else nik end,
        nik_hash = case when 'nik' = any (v_berubah) then hash_nik(p_data->>'nik') else nik_hash end,
        no_whatsapp_ibu = case when 'no_whatsapp_ibu' = any (v_berubah) then enkripsi_nifas(p_data->>'no_whatsapp_ibu') else no_whatsapp_ibu end,
        alamat_lengkap = case when 'alamat_lengkap' = any (v_berubah) then p_data->>'alamat_lengkap' else alamat_lengkap end,
        jadwal_kunjungan_ulang = case when 'jadwal_kunjungan_ulang' = any (v_berubah) then (p_data->>'jadwal_kunjungan_ulang')::date else jadwal_kunjungan_ulang end,
        faskes_kunjungan_ulang = case when 'faskes_kunjungan_ulang' = any (v_berubah) then (p_data->>'faskes_kunjungan_ulang')::public.tipe_faskes_rujukan else faskes_kunjungan_ulang end,
        diagnosis_sebelum_pulang = case when 'diagnosis_sebelum_pulang' = any (v_berubah) then enkripsi_nifas(p_data->>'diagnosis_sebelum_pulang') else diagnosis_sebelum_pulang end,
        diagnosis_perawatan = case when 'diagnosis_perawatan' = any (v_berubah) then enkripsi_nifas(p_data->>'diagnosis_perawatan') else diagnosis_perawatan end,
        rekomendasi_perawatan_rumah = case when 'rekomendasi_perawatan_rumah' = any (v_berubah) then enkripsi_nifas(p_data->>'rekomendasi_perawatan_rumah') else rekomendasi_perawatan_rumah end,
        kelurahan_id = case when v_kelurahan_berubah then (p_data->>'kelurahan_id')::uuid else kelurahan_id end,
        puskesmas_id = v_pusk_baru,
        bidan_kelurahan_id = v_bidan_baru,
        token_kunjungan = v_token_baru
    where id = p_id;

    -- Audit hanya nama field (tanpa nilai), agar tidak membocorkan data ibu.
    insert into public.log_audit_admin (aktor_id, aktor_nama, aktor_role, aksi, target_tabel, target_id, detail)
    values (v_profil.id, v_profil.nama_lengkap, v_profil.role, 'ubah_data_ibu', 'tr_discharge', p_id,
            jsonb_build_object('alasan', p_alasan, 'field_berubah', to_jsonb(v_berubah)));

    return jsonb_build_object(
        'berubah', to_jsonb(v_berubah),
        'kelurahan_berubah', v_kelurahan_berubah,
        'token_kunjungan', v_token_baru,
        'bidan_kelurahan_id', v_bidan_baru,
        'puskesmas_id', v_pusk_baru
    );
end;
$$;

revoke all on function public.ubah_data_ibu(uuid, text, jsonb) from public, anon;
grant execute on function public.ubah_data_ibu(uuid, text, jsonb) to authenticated;

-- 5a. Cakupan lihat: bidan kelurahan melihat seluruh puskesmasnya -----------------
create or replace function boleh_lihat_discharge(p_puskesmas uuid, p_kelurahan uuid, p_rs uuid)
returns boolean
language sql stable security definer set search_path = public as $$
    select case p.role
        when 'SUPERADMIN_DINKES' then true
        when 'KEPALA_PUSKESMAS'  then p.puskesmas_id = p_puskesmas
        when 'BIDAN_KOORDINATOR' then p.puskesmas_id = p_puskesmas
        when 'BIDAN_KELURAHAN'   then p_puskesmas = (select k.puskesmas_id from m_kelurahan k where k.id = p.kelurahan_id)
        when 'BIDAN_RS'          then p.rumah_sakit_id = p_rs
        else false end
      from profil_saya() p
     where p.id is not null;
$$;

-- 5b. Nama bidan penanggung jawab terbaca oleh rekan se-puskesmas ----------------
drop policy if exists users_baca on public.users;
create policy users_baca on public.users for select to authenticated
    using (
        id = (select auth.uid())
        or (select (profil_saya()).role) = 'SUPERADMIN_DINKES'
        or (((select (profil_saya()).role) = 'KEPALA_PUSKESMAS'
                or (select (profil_saya()).role) = 'BIDAN_KOORDINATOR')
            and (
                puskesmas_id = (select (profil_saya()).puskesmas_id)
                or kelurahan_id in (
                    select m_kelurahan.id from public.m_kelurahan
                    where m_kelurahan.puskesmas_id = (select (profil_saya()).puskesmas_id)
                )
            ))
        or ((select (profil_saya()).role) = 'BIDAN_KELURAHAN'
            and role = 'BIDAN_KELURAHAN'
            and kelurahan_id in (
                select k.id from public.m_kelurahan k
                 where k.puskesmas_id = (select k2.puskesmas_id from public.m_kelurahan k2
                                          where k2.id = (select (profil_saya()).kelurahan_id))
            ))
    );

-- 6. Pasien aktif yang kelurahannya pindah puskesmas: ikut pindah & dapat giliran baru
update public.tr_discharge d
   set puskesmas_id = k.puskesmas_id,
       bidan_kelurahan_id = public.pilih_bidan_giliran(k.puskesmas_id)
  from public.m_kelurahan k
 where k.id = d.kelurahan_id
   and d.puskesmas_id is distinct from k.puskesmas_id
   and d.status_kunjungan in ('PENDING', 'NOT_VISITED')
   and d.dihapus_pada is null;
