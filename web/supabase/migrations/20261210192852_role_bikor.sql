-- =====================================================================
-- SIM-NIFAS — Peran Bidan Koordinator (Bikor)
-- 1. Constraint puskesmas wajib untuk Bikor
-- 2. boleh_lihat_discharge: cabang Bikor (seluruh puskesmasnya)
-- 3-4. Kebijakan discharge_input / discharge_update
-- 5. Komentar kolom penginput KRS
-- 6. Soft delete pada tr_discharge + indeks discharge aktif
-- 7. hitung_analitik_dashboard mengabaikan data terhapus
-- 8-11. RPC ubah_data_ibu, hapus_pasien, pulihkan_pasien, hapus_permanen_pasien
-- =====================================================================

-- 1. Bikor wajib terikat ke satu puskesmas --------------------------------
alter table public.users
    add constraint users_bikor_puskesmas
    check (role <> 'BIDAN_KOORDINATOR' or puskesmas_id is not null);

-- 2. Cakupan lihat discharge: Bikor melihat seluruh wilayah puskesmasnya --
create or replace function boleh_lihat_discharge(p_puskesmas uuid, p_kelurahan uuid, p_rs uuid)
returns boolean
language sql stable security definer set search_path = public as $$
    select case p.role
        when 'SUPERADMIN_DINKES' then true
        when 'KEPALA_PUSKESMAS'  then p.puskesmas_id = p_puskesmas
        when 'BIDAN_KOORDINATOR' then p.puskesmas_id = p_puskesmas
        when 'BIDAN_KELURAHAN'   then p.kelurahan_id = p_kelurahan
        when 'BIDAN_RS'          then p.rumah_sakit_id = p_rs
        else false end
      from profil_saya() p
     where p.id is not null;
$$;

-- 3. Input KRS: Bidan RS (RS sendiri) atau Bikor (kelurahan di puskesmasnya)
--    Bidan Kelurahan tidak lagi dapat menginput KRS.
drop policy if exists discharge_input on public.tr_discharge;
create policy discharge_input on public.tr_discharge for insert to authenticated
    with check (
        bidan_rs_id = (select auth.uid())
        and (
            ((select (profil_saya()).role) = 'BIDAN_RS'
                and rs_asal_id = (select (profil_saya()).rumah_sakit_id))
            or ((select (profil_saya()).role) = 'BIDAN_KOORDINATOR'
                and exists (
                    select 1 from public.m_kelurahan k
                     where k.id = kelurahan_id
                       and k.puskesmas_id = (select (profil_saya()).puskesmas_id)
                ))
        )
    );

-- 4. Pembaruan status lanjutan oleh nakes wilayah (termasuk Bikor) ---------
drop policy if exists discharge_update on public.tr_discharge;
create policy discharge_update on public.tr_discharge for update to authenticated
    using ((select (profil_saya()).role) in ('SUPERADMIN_DINKES', 'KEPALA_PUSKESMAS', 'BIDAN_KOORDINATOR', 'BIDAN_KELURAHAN')
        and boleh_lihat_discharge(puskesmas_id, kelurahan_id, rs_asal_id));

-- 5. Komentar kolom penginput ------------------------------------------------
comment on column public.tr_discharge.bidan_rs_id is 'Pengguna yang menginput KRS (Bidan RS atau Bidan Koordinator).';

-- 6. Soft delete: data terhapus nonaktif, tidak ikut daftar aktif/analitik -
alter table public.tr_discharge
    add column if not exists dihapus_pada timestamptz,
    add column if not exists dihapus_oleh uuid references public.users(id) on delete set null,
    add column if not exists alasan_dihapus text;

create index if not exists idx_discharge_aktif
    on public.tr_discharge (puskesmas_id, waktu_krs desc)
    where dihapus_pada is null;

-- 7. Analitik dashboard mengabaikan data terhapus --------------------------
create or replace function hitung_analitik_dashboard(
    p_mulai timestamptz,
    p_selesai timestamptz,
    p_puskesmas uuid default null,
    p_kelurahan uuid default null
)
returns json
language plpgsql
security invoker
set search_path = public
as $$
declare
    v_total bigint;
    v_tepat bigint;
    v_menunggu bigint;
    v_tidak_dikunjungi bigint;
    v_terlambat bigint;
    v_komplikasi bigint;
    v_tanda_bahaya bigint;
    v_meninggal bigint;
    v_sehat bigint;
    v_dirawat_kembali bigint;
    v_persentase numeric;
    v_chart_series json;
begin
    -- 1. Hitung 10 indikator KPI dalam 1 pemindaian tabel terindeks
    select
        count(*),
        count(*) filter (where status_kunjungan = 'VISITED_ON_TIME'),
        count(*) filter (where status_kunjungan = 'PENDING'),
        count(*) filter (where status_kunjungan = 'NOT_VISITED'),
        count(*) filter (where status_kunjungan = 'VISITED_LATE'),
        count(*) filter (where status_kesehatan = 'KOMPLIKASI'),
        count(*) filter (where status_kesehatan = 'TANDA_BAHAYA'),
        count(*) filter (where status_kesehatan = 'MENINGGAL'),
        count(*) filter (where status_kesehatan = 'SEHAT'),
        count(*) filter (where status_kesehatan = 'DIRAWAT_KEMBALI')
    into
        v_total,
        v_tepat,
        v_menunggu,
        v_tidak_dikunjungi,
        v_terlambat,
        v_komplikasi,
        v_tanda_bahaya,
        v_meninggal,
        v_sehat,
        v_dirawat_kembali
    from tr_discharge
    where waktu_krs >= p_mulai
      and waktu_krs < p_selesai
      and dihapus_pada is null
      and (p_puskesmas is null or puskesmas_id = p_puskesmas)
      and (p_kelurahan is null or kelurahan_id = p_kelurahan);

    v_persentase := case
        when v_total > 0 then round((v_tepat::numeric / v_total::numeric) * 1000) / 10.0
        else 0
    end;

    -- 2. Agregasi titik grafik per hari menurut zona waktu Asia/Jakarta (WIB)
    select coalesce(
        json_agg(
            json_build_object(
                'tanggal', to_char(d, 'YYYY-MM-DD'),
                'dipulangkan', coalesce(agg.dipulangkan, 0),
                'tepat_waktu', coalesce(agg.tepat_waktu, 0),
                'tidak_kunjungan', coalesce(agg.tidak_kunjungan, 0),
                'terlambat', coalesce(agg.terlambat, 0)
            )
            order by d
        ),
        '[]'::json
    )
    into v_chart_series
    from generate_series(
        date_trunc('day', p_mulai at time zone 'Asia/Jakarta'),
        date_trunc('day', (p_selesai - interval '1 second') at time zone 'Asia/Jakarta'),
        interval '1 day'
    ) d
    left join (
        select
            date_trunc('day', waktu_krs at time zone 'Asia/Jakarta') as tgl,
            count(*) as dipulangkan,
            count(*) filter (where status_kunjungan = 'VISITED_ON_TIME') as tepat_waktu,
            count(*) filter (where status_kunjungan = 'NOT_VISITED') as tidak_kunjungan,
            count(*) filter (where status_kunjungan = 'VISITED_LATE') as terlambat
        from tr_discharge
        where waktu_krs >= p_mulai
          and waktu_krs < p_selesai
          and dihapus_pada is null
          and (p_puskesmas is null or puskesmas_id = p_puskesmas)
          and (p_kelurahan is null or kelurahan_id = p_kelurahan)
        group by 1
    ) agg on agg.tgl = d;

    return json_build_object(
        'metrics', json_build_object(
            'total_dipulangkan', v_total,
            'kunjungan_tepat_waktu', v_tepat,
            'persentase_tepat_waktu', v_persentase,
            'menunggu_kunjungan', v_menunggu,
            'tidak_dikunjungi', v_tidak_dikunjungi,
            'kunjungan_terlambat', v_terlambat,
            'komplikasi', v_komplikasi,
            'tanda_bahaya', v_tanda_bahaya,
            'meninggal', v_meninggal,
            'sehat', v_sehat,
            'dirawat_kembali', v_dirawat_kembali
        ),
        'chart_series', v_chart_series
    );
end;
$$;

revoke all on function public.hitung_analitik_dashboard(timestamptz, timestamptz, uuid, uuid) from public, anon;
grant execute on function public.hitung_analitik_dashboard(timestamptz, timestamptz, uuid, uuid) to authenticated, service_role;

-- 8. RPC ubah_data_ibu: koreksi data administratif & klinis dengan audit ---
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
         where id = (p_data->>'kelurahan_id')::uuid;
        if v_pusk_baru is null then
            raise exception 'Kelurahan tujuan tidak ditemukan.';
        end if;
        select id into v_bidan_baru
          from public.users
         where role = 'BIDAN_KELURAHAN'
           and kelurahan_id = (p_data->>'kelurahan_id')::uuid
           and is_active
         order by created_at
         limit 1;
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

-- 9. RPC hapus_pasien: soft delete oleh Superadmin/Kepala/Bikor wilayahnya --
create or replace function public.hapus_pasien(p_id uuid, p_alasan text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v_profil public.users%rowtype;
    v_baris public.tr_discharge%rowtype;
begin
    v_profil := profil_saya();
    if v_profil.id is null then
        raise exception 'Sesi tidak valid.';
    end if;
    if coalesce(trim(p_alasan), '') = '' or length(trim(p_alasan)) < 5 then
        raise exception 'Alasan penghapusan wajib diisi (minimal 5 huruf).';
    end if;
    if v_profil.role not in ('SUPERADMIN_DINKES', 'KEPALA_PUSKESMAS', 'BIDAN_KOORDINATOR') then
        raise exception 'Peran ini tidak berwenang menghapus data ibu.';
    end if;

    select * into v_baris from public.tr_discharge where id = p_id for update;
    if not found then
        raise exception 'Data ibu tidak ditemukan.';
    end if;
    if v_baris.dihapus_pada is not null then
        raise exception 'Data ibu sudah dihapus.';
    end if;
    if not (v_profil.role = 'SUPERADMIN_DINKES'
            or boleh_lihat_discharge(v_baris.puskesmas_id, v_baris.kelurahan_id, v_baris.rs_asal_id)) then
        raise exception 'Ibu ini berada di luar wilayah Anda.';
    end if;

    update public.tr_discharge
       set dihapus_pada = now(), dihapus_oleh = auth.uid(), alasan_dihapus = p_alasan
     where id = p_id;

    insert into public.log_audit_admin (aktor_id, aktor_nama, aktor_role, aksi, target_tabel, target_id, detail)
    values (v_profil.id, v_profil.nama_lengkap, v_profil.role, 'hapus_pasien', 'tr_discharge', p_id,
            jsonb_build_object('alasan', p_alasan));

    return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.hapus_pasien(uuid, text) from public, anon;
grant execute on function public.hapus_pasien(uuid, text) to authenticated;

-- 10. RPC pulihkan_pasien: batalkan soft delete (Superadmin saja) -----------
create or replace function public.pulihkan_pasien(p_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v_profil public.users%rowtype;
    v_baris public.tr_discharge%rowtype;
begin
    v_profil := profil_saya();
    if v_profil.id is null then
        raise exception 'Sesi tidak valid.';
    end if;
    if v_profil.role <> 'SUPERADMIN_DINKES' then
        raise exception 'Peran ini tidak berwenang memulihkan data ibu.';
    end if;

    select * into v_baris from public.tr_discharge where id = p_id for update;
    if not found or v_baris.dihapus_pada is null then
        raise exception 'Data ibu tidak sedang terhapus.';
    end if;

    update public.tr_discharge
       set dihapus_pada = null, dihapus_oleh = null, alasan_dihapus = null
     where id = p_id;

    insert into public.log_audit_admin (aktor_id, aktor_nama, aktor_role, aksi, target_tabel, target_id, detail)
    values (v_profil.id, v_profil.nama_lengkap, v_profil.role, 'pulihkan_pasien', 'tr_discharge', p_id, '{}'::jsonb);

    return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.pulihkan_pasien(uuid) from public, anon;
grant execute on function public.pulihkan_pasien(uuid) to authenticated;

-- 11. RPC hapus_permanen_pasien: hapus fisik (Superadmin, dari soft delete) -
-- Audit ditulis lebih dulu agar jejaknya tetap ada setelah baris terhapus;
-- kunjungan & alert ikut terhapus lewat ON DELETE CASCADE di FK-nya.
create or replace function public.hapus_permanen_pasien(p_id uuid, p_alasan text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v_profil public.users%rowtype;
    v_baris public.tr_discharge%rowtype;
begin
    v_profil := profil_saya();
    if v_profil.id is null then
        raise exception 'Sesi tidak valid.';
    end if;
    if v_profil.role <> 'SUPERADMIN_DINKES' then
        raise exception 'Peran ini tidak berwenang menghapus permanen data ibu.';
    end if;
    if coalesce(trim(p_alasan), '') = '' or length(trim(p_alasan)) < 5 then
        raise exception 'Alasan penghapusan wajib diisi (minimal 5 huruf).';
    end if;

    select * into v_baris from public.tr_discharge where id = p_id for update;
    if not found or v_baris.dihapus_pada is null then
        raise exception 'Hapus permanen hanya untuk data yang sudah dihapus nonaktif.';
    end if;

    insert into public.log_audit_admin (aktor_id, aktor_nama, aktor_role, aksi, target_tabel, target_id, detail)
    values (v_profil.id, v_profil.nama_lengkap, v_profil.role, 'hapus_permanen_pasien', 'tr_discharge', p_id,
            jsonb_build_object('alasan', p_alasan));

    delete from public.tr_discharge where id = p_id;

    return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.hapus_permanen_pasien(uuid, text) from public, anon;
grant execute on function public.hapus_permanen_pasien(uuid, text) to authenticated;
