-- Riwayat jadwal kontrol nifas (lihat PRD Tahap 4A & FR-04A).
-- Satu tabel riwayat; entri AKTIF terbaru adalah jadwal berikutnya.
-- Kolom jadwal lama di tr_discharge dipertahankan dan disinkronkan untuk kompatibilitas.
-- Tidak ada backfill DML untuk data production lama: fallback membaca kolom lama sampai ada entri baru.

create table if not exists public.tr_jadwal_kontrol (
    id uuid primary key default gen_random_uuid(),
    discharge_id uuid not null references public.tr_discharge(id) on delete cascade,
    tanggal_kontrol date,
    faskes_rs_id uuid references public.m_rumah_sakit(id) on delete restrict,
    faskes_puskesmas_id uuid references public.m_puskesmas(id) on delete restrict,
    sumber text not null check (sumber in ('KRS', 'KUNJUNGAN_RUMAH', 'POLI', 'KOREKSI', 'PENUTUPAN')),
    status text not null default 'AKTIF' check (status in ('AKTIF', 'DIGANTI', 'DITUTUP')),
    petugas_id uuid references public.users(id) on delete set null,
    alasan_koreksi text,
    dibuat_pada timestamptz not null default clock_timestamp(),
    check (
        (status = 'DITUTUP' and tanggal_kontrol is null and faskes_rs_id is null and faskes_puskesmas_id is null)
        or
        (status in ('AKTIF', 'DIGANTI') and tanggal_kontrol is not null and num_nonnulls(faskes_rs_id, faskes_puskesmas_id) = 1)
    )
);

create unique index if not exists uq_jadwal_kontrol_aktif
    on public.tr_jadwal_kontrol (discharge_id) where status = 'AKTIF';
create index if not exists idx_jadwal_kontrol_discharge
    on public.tr_jadwal_kontrol (discharge_id, dibuat_pada desc);
create index if not exists idx_jadwal_kontrol_rs
    on public.tr_jadwal_kontrol (faskes_rs_id) where faskes_rs_id is not null;
create index if not exists idx_jadwal_kontrol_puskesmas
    on public.tr_jadwal_kontrol (faskes_puskesmas_id) where faskes_puskesmas_id is not null;
create index if not exists idx_jadwal_kontrol_petugas
    on public.tr_jadwal_kontrol (petugas_id) where petugas_id is not null;

-- Jadwal dapat ditutup; kolom lama ikut dikosongkan agar tidak menjadi jadwal hantu.
alter table public.tr_discharge
    alter column jadwal_kunjungan_ulang drop not null;
alter table public.tr_discharge
    alter column faskes_kunjungan_ulang drop not null;

-- Akses baca pasien: faskes asal/wilayah ATAU faskes tujuan kontrol aktif.
create or replace function public.boleh_akses_discharge(p_discharge uuid)
returns boolean
language sql stable security definer set search_path = public as $$
    select exists (
        select 1
          from public.tr_discharge d
          join public.users p on p.id = auth.uid() and p.is_active
         where d.id = p_discharge
           and case p.role
               when 'SUPERADMIN_DINKES' then true
               when 'KEPALA_PUSKESMAS' then
                   p.puskesmas_id = d.puskesmas_id
                   or exists (
                       select 1 from public.tr_jadwal_kontrol j
                        where j.discharge_id = d.id and j.status = 'AKTIF'
                          and j.faskes_puskesmas_id = p.puskesmas_id
                   )
               when 'BIDAN_KOORDINATOR' then
                   p.puskesmas_id = d.puskesmas_id
                   or exists (
                       select 1 from public.tr_jadwal_kontrol j
                        where j.discharge_id = d.id and j.status = 'AKTIF'
                          and j.faskes_puskesmas_id = p.puskesmas_id
                   )
               when 'BIDAN_KELURAHAN' then
                   d.puskesmas_id = (select k.puskesmas_id from public.m_kelurahan k where k.id = p.kelurahan_id)
               when 'BIDAN_RS' then
                   p.rumah_sakit_id = d.rs_asal_id
                   or exists (
                       select 1 from public.tr_jadwal_kontrol j
                        where j.discharge_id = d.id and j.status = 'AKTIF'
                          and j.faskes_rs_id = p.rumah_sakit_id
                   )
               else false
           end
    );
$$;
revoke all on function public.boleh_akses_discharge(uuid) from public, anon;
grant execute on function public.boleh_akses_discharge(uuid) to authenticated, service_role;

-- Versi baris: dipakai policy SELECT tr_discharge. Evaluasi langsung dari kolom baris
-- agar INSERT ... RETURNING tetap lolos sebelum baris baru terlihat oleh query balik.
create or replace function public.boleh_akses_discharge_baris(
    p_id uuid, p_puskesmas uuid, p_kelurahan uuid, p_rs uuid
)
returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
    p public.users%rowtype;
begin
    select * into p from public.users where id = auth.uid() and is_active;
    if p.id is null then return false; end if;
    if p.role = 'SUPERADMIN_DINKES' then return true; end if;
    if p.role in ('KEPALA_PUSKESMAS', 'BIDAN_KOORDINATOR') and p.puskesmas_id = p_puskesmas then return true; end if;
    if p.role = 'BIDAN_KELURAHAN'
       and p_puskesmas = (select k.puskesmas_id from public.m_kelurahan k where k.id = p.kelurahan_id) then
        return true;
    end if;
    if p.role = 'BIDAN_RS' and p.rumah_sakit_id = p_rs then return true; end if;
    if p.role in ('KEPALA_PUSKESMAS', 'BIDAN_KOORDINATOR') then
        return exists (
            select 1 from public.tr_jadwal_kontrol j
             where j.discharge_id = p_id and j.status = 'AKTIF'
               and j.faskes_puskesmas_id = p.puskesmas_id
        );
    end if;
    if p.role = 'BIDAN_RS' then
        return exists (
            select 1 from public.tr_jadwal_kontrol j
             where j.discharge_id = p_id and j.status = 'AKTIF'
               and j.faskes_rs_id = p.rumah_sakit_id
        );
    end if;
    return false;
end;
$$;
revoke all on function public.boleh_akses_discharge_baris(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.boleh_akses_discharge_baris(uuid, uuid, uuid, uuid) to authenticated, service_role;

alter table public.tr_jadwal_kontrol enable row level security;

drop policy if exists jadwal_kontrol_baca on public.tr_jadwal_kontrol;
create policy jadwal_kontrol_baca on public.tr_jadwal_kontrol for select to authenticated
    using (public.boleh_akses_discharge(discharge_id));

revoke all on table public.tr_jadwal_kontrol from anon, authenticated;
grant select on table public.tr_jadwal_kontrol to authenticated;
grant all on table public.tr_jadwal_kontrol to service_role;

comment on table public.tr_jadwal_kontrol is 'Riwayat jadwal kontrol nifas; satu baris AKTIF per ibu.';
comment on column public.tr_jadwal_kontrol.sumber is 'KRS / KUNJUNGAN_RUMAH / POLI / KOREKSI / PENUTUPAN.';
comment on column public.tr_jadwal_kontrol.status is 'AKTIF = jadwal berikutnya; DIGANTI = riwayat; DITUTUP = penutupan jadwal.';

drop policy if exists discharge_baca on public.tr_discharge;
create policy discharge_baca on public.tr_discharge for select to authenticated
    using (public.boleh_akses_discharge_baris(id, puskesmas_id, kelurahan_id, rs_asal_id));

-- Fungsi baca detail yang sebelumnya memakai cakupan lama harus mengikuti akses baru.
create or replace function public.status_wa_pasien(p_discharge uuid)
returns table (
    template_id varchar,
    peran_penerima varchar,
    status_pengiriman varchar,
    kode_error text,
    jumlah_percobaan smallint,
    created_at timestamptz
)
language sql stable security definer set search_path = public as $$
    select l.template_id, l.peran_penerima, l.status_pengiriman, l.kode_error, l.jumlah_percobaan, l.created_at
      from log_notifikasi_wa l
      join tr_discharge d on d.id = l.discharge_id
     where l.discharge_id = p_discharge
       and boleh_akses_discharge(d.id)
     order by l.created_at;
$$;
revoke all on function public.status_wa_pasien(uuid) from public, anon;
grant execute on function public.status_wa_pasien(uuid) to authenticated, service_role;

create or replace function public.riwayat_koreksi_pasien(p_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v_profil public.users%rowtype;
    v_baris public.tr_discharge%rowtype;
    v_hasil jsonb;
begin
    v_profil := profil_saya();
    if v_profil.id is null then
        raise exception 'Sesi tidak valid.';
    end if;
    select * into v_baris from public.tr_discharge where id = p_id;
    if not found or not boleh_akses_discharge(p_id) then
        raise exception 'Data pasien tidak dapat diakses.';
    end if;

    select coalesce(jsonb_agg(
        jsonb_build_object(
            'id', a.id,
            'waktu', a.created_at,
            'aktor', a.aktor_nama,
            'aktor_role', a.aktor_role::text,
            'alasan', a.detail->>'alasan',
            'setelah_kunjungan', nullif(a.detail->>'setelah_kunjungan', '')::boolean,
            'kelurahan_lama', a.detail->>'kelurahan_lama',
            'kelurahan_lama_nama', kl.nama_kelurahan,
            'puskesmas_lama', a.detail->>'puskesmas_lama',
            'puskesmas_lama_nama', pl.nama_puskesmas,
            'kelurahan_baru', a.detail->>'kelurahan_baru',
            'kelurahan_baru_nama', kb.nama_kelurahan,
            'puskesmas_baru', a.detail->>'puskesmas_baru',
            'puskesmas_baru_nama', pb.nama_puskesmas,
            'lengkap', a.detail ? 'kelurahan_lama'
        ) order by a.created_at
    ), '[]'::jsonb)
    into v_hasil
    from public.log_audit_admin a
    left join public.m_kelurahan kl on kl.id = nullif(a.detail->>'kelurahan_lama', '')::uuid
    left join public.m_puskesmas pl on pl.id = nullif(a.detail->>'puskesmas_lama', '')::uuid
    left join public.m_kelurahan kb on kb.id = nullif(a.detail->>'kelurahan_baru', '')::uuid
    left join public.m_puskesmas pb on pb.id = nullif(a.detail->>'puskesmas_baru', '')::uuid
    where a.target_id = p_id
      and a.aksi = 'ubah_data_ibu'
      and a.detail ? 'field_berubah'
      and a.detail->'field_berubah' ? 'kelurahan_id';

    return v_hasil;
end;
$$;
revoke all on function public.riwayat_koreksi_pasien(uuid) from public, anon;
grant execute on function public.riwayat_koreksi_pasien(uuid) to authenticated;

-- Baseline riwayat dari kolom lama saat pasien lama pertama kali disentuh fitur ini.
-- Bukan backfill production: hanya dipanggil oleh trigger/RPC saat ada perubahan baru.
create or replace function public.snapshot_legacy_jadwal(p_discharge_id uuid, p_status text default 'DIGANTI')
returns boolean
language plpgsql security definer set search_path = public as $$
declare
    d public.tr_discharge%rowtype;
    v_rs uuid;
    v_pusk uuid;
begin
    if exists (select 1 from public.tr_jadwal_kontrol where discharge_id = p_discharge_id) then
        return false;
    end if;
    select * into d from public.tr_discharge where id = p_discharge_id;
    if not found then
        return false;
    end if;
    if d.faskes_kunjungan_ulang = 'RS' then
        v_rs := coalesce(d.rs_kunjungan_ulang_id, d.rs_asal_id);
        v_pusk := null;
    else
        v_rs := null;
        v_pusk := d.puskesmas_id;
    end if;
    if num_nonnulls(v_rs, v_pusk) <> 1 or d.jadwal_kunjungan_ulang is null then
        return false;
    end if;
    if p_status = 'AKTIF' and exists (
        select 1 from public.tr_jadwal_kontrol where discharge_id = p_discharge_id and status = 'AKTIF'
    ) then
        return false;
    end if;

    insert into public.tr_jadwal_kontrol (
        discharge_id, tanggal_kontrol, faskes_rs_id, faskes_puskesmas_id,
        sumber, status, petugas_id, dibuat_pada
    ) values (
        p_discharge_id, d.jadwal_kunjungan_ulang, v_rs, v_pusk,
        'KRS', p_status, d.bidan_rs_id, coalesce(d.waktu_krs, now())
    );
    return true;
end;
$$;
revoke all on function public.snapshot_legacy_jadwal(uuid, text) from public, anon, authenticated;

-- Internal: ganti jadwal aktif. Pemanggil sudah mengunci baris tr_discharge.
create or replace function public.ganti_jadwal_aktif_internal(
    p_discharge_id uuid,
    p_tanggal date,
    p_faskes_rs uuid,
    p_faskes_pusk uuid,
    p_sumber text,
    p_petugas uuid,
    p_alasan text,
    p_snapshot_legacy boolean default true
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
    v_id uuid;
begin
    if p_snapshot_legacy then
        perform public.snapshot_legacy_jadwal(p_discharge_id, 'DIGANTI');
    end if;

    update public.tr_jadwal_kontrol
       set status = 'DIGANTI'
     where discharge_id = p_discharge_id and status = 'AKTIF';

    insert into public.tr_jadwal_kontrol (
        discharge_id, tanggal_kontrol, faskes_rs_id, faskes_puskesmas_id,
        sumber, status, petugas_id, alasan_koreksi
    ) values (
        p_discharge_id, p_tanggal, p_faskes_rs, p_faskes_pusk,
        p_sumber, 'AKTIF', p_petugas, p_alasan
    )
    returning id into v_id;

    update public.tr_discharge
       set jadwal_kunjungan_ulang = p_tanggal,
           faskes_kunjungan_ulang = case when p_faskes_rs is not null then 'RS'::public.tipe_faskes_rujukan else 'PUSKESMAS'::public.tipe_faskes_rujukan end,
           rs_kunjungan_ulang_id = p_faskes_rs
     where id = p_discharge_id;

    return v_id;
end;
$$;
revoke all on function public.ganti_jadwal_aktif_internal(uuid, date, uuid, uuid, text, uuid, text, boolean) from public, anon, authenticated;

-- Trigger KRS: entri pertama riwayat jadwal.
create or replace function public.catat_jadwal_krs() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    if (
        (new.faskes_kunjungan_ulang = 'RS' and coalesce(new.rs_kunjungan_ulang_id, new.rs_asal_id) is not null)
        or (new.faskes_kunjungan_ulang = 'PUSKESMAS' and new.puskesmas_id is not null)
    ) then
        insert into public.tr_jadwal_kontrol (
            discharge_id, tanggal_kontrol, faskes_rs_id, faskes_puskesmas_id,
            sumber, status, petugas_id
        ) values (
            new.id,
            new.jadwal_kunjungan_ulang,
            case when new.faskes_kunjungan_ulang = 'RS' then coalesce(new.rs_kunjungan_ulang_id, new.rs_asal_id) end,
            case when new.faskes_kunjungan_ulang = 'PUSKESMAS' then new.puskesmas_id end,
            'KRS', 'AKTIF', new.bidan_rs_id
        );
    end if;
    return new;
end;
$$;
revoke all on function public.catat_jadwal_krs() from public, anon, authenticated;

drop trigger if exists trg_discharge_catat_jadwal_krs on public.tr_discharge;
create trigger trg_discharge_catat_jadwal_krs
after insert on public.tr_discharge
for each row execute function public.catat_jadwal_krs();

-- Kunjungan rumah: konfirmasi tanggal tetap; lokasi tidak berubah.
-- Bila tanggal berubah, buat entri KUNJUNGAN_RUMAH (atau baseline legacy dulu) + sinkron kolom lama.
create or replace function home_visit_sebelum_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
    d tr_discharge%rowtype;
    v_aktif public.tr_jadwal_kontrol%rowtype;
    v_petugas uuid;
    v_faskes_rs uuid;
    v_faskes_puskesmas uuid;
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
           is_emergency = status_baru <> 'SEHAT'
     where id = d.id;

    -- Pastikan baseline riwayat untuk pasien lama, lalu bandingkan tanggal konfirmasi.
    perform public.snapshot_legacy_jadwal(d.id, 'AKTIF');
    v_petugas := coalesce(new.bidan_pelaksana_id, d.bidan_kelurahan_id);
    select * into v_aktif
      from public.tr_jadwal_kontrol
     where discharge_id = d.id and status = 'AKTIF'
     limit 1;

    if v_aktif.id is not null then
        if v_aktif.tanggal_kontrol is distinct from new.konfirmasi_jadwal_kontrol then
            update public.tr_jadwal_kontrol set status = 'DIGANTI' where id = v_aktif.id;
            insert into public.tr_jadwal_kontrol (
                discharge_id, tanggal_kontrol, faskes_rs_id, faskes_puskesmas_id,
                sumber, status, petugas_id
            ) values (
                d.id, new.konfirmasi_jadwal_kontrol, v_aktif.faskes_rs_id, v_aktif.faskes_puskesmas_id,
                'KUNJUNGAN_RUMAH', 'AKTIF', v_petugas
            );
        end if;
    else
        -- Jadwal aktif sudah ditutup: pulihkan faskes dari riwayat terakhir yang punya lokasi,
        -- atau dari kolom lama bila pasien belum memiliki riwayat.
        select j.faskes_rs_id, j.faskes_puskesmas_id
          into v_faskes_rs, v_faskes_puskesmas
          from public.tr_jadwal_kontrol j
         where j.discharge_id = d.id
           and num_nonnulls(j.faskes_rs_id, j.faskes_puskesmas_id) = 1
         order by j.dibuat_pada desc, j.id desc
         limit 1;
        if num_nonnulls(v_faskes_rs, v_faskes_puskesmas) <> 1 then
            if d.faskes_kunjungan_ulang = 'RS' then
                v_faskes_rs := coalesce(d.rs_kunjungan_ulang_id, d.rs_asal_id);
                v_faskes_puskesmas := null;
            elsif d.faskes_kunjungan_ulang = 'PUSKESMAS' then
                v_faskes_rs := null;
                v_faskes_puskesmas := d.puskesmas_id;
            end if;
        end if;
        if num_nonnulls(v_faskes_rs, v_faskes_puskesmas) = 1 then
            insert into public.tr_jadwal_kontrol (
                discharge_id, tanggal_kontrol, faskes_rs_id, faskes_puskesmas_id,
                sumber, status, petugas_id
            ) values (
                d.id, new.konfirmasi_jadwal_kontrol, v_faskes_rs, v_faskes_puskesmas,
                'KUNJUNGAN_RUMAH', 'AKTIF', v_petugas
            );
        end if;
    end if;

    -- Sinkronkan kolom lama hanya bila ada jadwal aktif, agar dashboard tidak
    -- menampilkan tanggal tanpa riwayat ketika jadwal sudah ditutup.
    select * into v_aktif
      from public.tr_jadwal_kontrol
     where discharge_id = d.id and status = 'AKTIF'
     limit 1;
    if v_aktif.id is not null then
        update public.tr_discharge
           set jadwal_kunjungan_ulang = v_aktif.tanggal_kontrol,
               faskes_kunjungan_ulang = case when v_aktif.faskes_rs_id is not null then 'RS'::public.tipe_faskes_rujukan else 'PUSKESMAS'::public.tipe_faskes_rujukan end,
               rs_kunjungan_ulang_id = v_aktif.faskes_rs_id
         where id = d.id;
    end if;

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

-- RPC simpan/koreksi jadwal kontrol berikutnya.
create or replace function public.simpan_jadwal_kontrol(
    p_discharge_id uuid,
    p_tanggal date,
    p_faskes_rs uuid default null,
    p_faskes_puskesmas uuid default null,
    p_alasan_koreksi text default null
)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v_profil public.users%rowtype;
    v_baris public.tr_discharge%rowtype;
    v_koreksi boolean;
    v_alasan text;
    v_sumber text;
    v_id uuid;
    v_jenis text;
    v_faskes uuid;
begin
    v_profil := profil_saya();
    if v_profil.id is null then
        raise exception 'Sesi tidak valid.';
    end if;
    if num_nonnulls(p_faskes_rs, p_faskes_puskesmas) <> 1 then
        raise exception 'Pilih satu faskes tujuan kontrol.';
    end if;
    if p_faskes_rs is not null and not exists (select 1 from public.m_rumah_sakit where id = p_faskes_rs) then
        raise exception 'Rumah sakit tujuan tidak ditemukan.';
    end if;
    if p_faskes_puskesmas is not null and not exists (select 1 from public.m_puskesmas where id = p_faskes_puskesmas) then
        raise exception 'Puskesmas tujuan tidak ditemukan.';
    end if;

    select * into v_baris from public.tr_discharge where id = p_discharge_id for update;
    if not found then
        raise exception 'Data ibu tidak ditemukan.';
    end if;
    if v_baris.dihapus_pada is not null then
        raise exception 'Data ibu sudah dihapus.';
    end if;
    if not public.boleh_akses_discharge(p_discharge_id) then
        raise exception 'Ibu ini berada di luar cakupan fasilitas kesehatan Anda.';
    end if;

    v_koreksi := coalesce(trim(p_alasan_koreksi), '') <> '';
    if v_koreksi then
        if v_profil.role not in ('BIDAN_RS', 'BIDAN_KOORDINATOR', 'KEPALA_PUSKESMAS', 'SUPERADMIN_DINKES') then
            raise exception 'Peran ini tidak berwenang mengoreksi jadwal kontrol.';
        end if;
        if length(trim(p_alasan_koreksi)) < 5 then
            raise exception 'Alasan koreksi wajib diisi (minimal 5 huruf).';
        end if;
        if not exists (
            select 1 from public.tr_jadwal_kontrol where discharge_id = p_discharge_id and status = 'AKTIF'
        ) then
            perform public.snapshot_legacy_jadwal(p_discharge_id, 'AKTIF');
        end if;
        if not exists (
            select 1 from public.tr_jadwal_kontrol where discharge_id = p_discharge_id and status = 'AKTIF'
        ) then
            raise exception 'Belum ada jadwal kontrol aktif untuk dikoreksi.';
        end if;
        v_sumber := 'KOREKSI';
        v_alasan := trim(p_alasan_koreksi);
    else
        if v_profil.role not in ('BIDAN_RS', 'BIDAN_KOORDINATOR') then
            raise exception 'Hanya Bidan RS dan Bidan Koordinator yang dapat mencatat jadwal kontrol berikutnya.';
        end if;
        v_sumber := 'POLI';
        v_alasan := null;
    end if;

    if p_tanggal is null or p_tanggal <= (now() at time zone 'Asia/Jakarta')::date then
        raise exception 'Tanggal kontrol berikutnya harus setelah hari ini.';
    end if;

    v_id := public.ganti_jadwal_aktif_internal(
        p_discharge_id, p_tanggal, p_faskes_rs, p_faskes_puskesmas,
        v_sumber, v_profil.id, v_alasan, true
    );

    v_jenis := case when p_faskes_rs is not null then 'RS' else 'PUSKESMAS' end;
    v_faskes := coalesce(p_faskes_rs, p_faskes_puskesmas);

    return jsonb_build_object(
        'id', v_id,
        'discharge_id', p_discharge_id,
        'tanggal_kontrol', p_tanggal,
        'faskes_jenis', v_jenis,
        'faskes_id', v_faskes,
        'faskes_rs_id', p_faskes_rs,
        'faskes_puskesmas_id', p_faskes_puskesmas,
        'sumber', v_sumber,
        'koreksi', v_koreksi
    );
end;
$$;
revoke all on function public.simpan_jadwal_kontrol(uuid, date, uuid, uuid, text) from public, anon;
grant execute on function public.simpan_jadwal_kontrol(uuid, date, uuid, uuid, text) to authenticated;

-- RPC tutup jadwal aktif ("Tidak ada jadwal kontrol berikutnya"); tidak mengirim WA.
create or replace function public.tutup_jadwal_kontrol(p_discharge_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v_profil public.users%rowtype;
    v_baris public.tr_discharge%rowtype;
    v_id uuid;
begin
    v_profil := profil_saya();
    if v_profil.id is null then
        raise exception 'Sesi tidak valid.';
    end if;
    if v_profil.role not in ('BIDAN_RS', 'BIDAN_KOORDINATOR', 'KEPALA_PUSKESMAS', 'SUPERADMIN_DINKES') then
        raise exception 'Peran ini tidak berwenang menutup jadwal kontrol.';
    end if;

    select * into v_baris from public.tr_discharge where id = p_discharge_id for update;
    if not found then
        raise exception 'Data ibu tidak ditemukan.';
    end if;
    if v_baris.dihapus_pada is not null then
        raise exception 'Data ibu sudah dihapus.';
    end if;
    if not public.boleh_akses_discharge(p_discharge_id) then
        raise exception 'Ibu ini berada di luar cakupan fasilitas kesehatan Anda.';
    end if;

    -- Pasien lama: jadikan jadwal lama sebagai riwayat lalu tutup.
    if not exists (
        select 1 from public.tr_jadwal_kontrol where discharge_id = p_discharge_id and status = 'AKTIF'
    ) then
        perform public.snapshot_legacy_jadwal(p_discharge_id, 'AKTIF');
        if not exists (
            select 1 from public.tr_jadwal_kontrol where discharge_id = p_discharge_id and status = 'AKTIF'
        ) then
            raise exception 'Belum ada jadwal kontrol aktif.';
        end if;
    end if;

    update public.tr_jadwal_kontrol
       set status = 'DIGANTI'
     where discharge_id = p_discharge_id and status = 'AKTIF';

    insert into public.tr_jadwal_kontrol (discharge_id, sumber, status, petugas_id)
    values (p_discharge_id, 'PENUTUPAN', 'DITUTUP', v_profil.id)
    returning id into v_id;

    -- Kosongkan kolom lama agar dashboard, kunjungan rumah, dan sistem lama
    -- tidak membaca tanggal yang sudah ditutup.
    update public.tr_discharge
       set jadwal_kunjungan_ulang = null,
           faskes_kunjungan_ulang = null,
           rs_kunjungan_ulang_id = null
     where id = p_discharge_id;

    return jsonb_build_object('id', v_id, 'discharge_id', p_discharge_id, 'status', 'DITUTUP');
end;
$$;
revoke all on function public.tutup_jadwal_kontrol(uuid) from public, anon;
grant execute on function public.tutup_jadwal_kontrol(uuid) to authenticated;

-- 10 indikator tetap berbasis pasien asal/wilayah, meskipun RLS baca kini juga
-- membuka pasien lintas faskes yang dijadwalkan kontrol di faskes pengguna.
create or replace function public.hitung_analitik_dashboard(
    p_mulai timestamptz,
    p_selesai timestamptz,
    p_puskesmas uuid default null,
    p_kelurahan uuid default null
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
    v_profil public.users%rowtype;
    v_scope_pusk uuid;
    v_scope_rs uuid;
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
    if auth.role() is distinct from 'service_role' then
        v_profil := profil_saya();
        if v_profil.id is null then
            raise exception 'Sesi tidak valid.';
        end if;
        if v_profil.role in ('KEPALA_PUSKESMAS', 'BIDAN_KOORDINATOR') then
            v_scope_pusk := v_profil.puskesmas_id;
        elsif v_profil.role = 'BIDAN_KELURAHAN' then
            select k.puskesmas_id into v_scope_pusk from public.m_kelurahan k where k.id = v_profil.kelurahan_id;
        elsif v_profil.role = 'BIDAN_RS' then
            v_scope_rs := v_profil.rumah_sakit_id;
        elsif v_profil.role <> 'SUPERADMIN_DINKES' then
            raise exception 'Peran tidak dikenal.';
        end if;
    end if;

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
        v_total, v_tepat, v_menunggu, v_tidak_dikunjungi, v_terlambat,
        v_komplikasi, v_tanda_bahaya, v_meninggal, v_sehat, v_dirawat_kembali
    from public.tr_discharge
    where waktu_krs >= p_mulai
      and waktu_krs < p_selesai
      and dihapus_pada is null
      and (v_scope_pusk is null or puskesmas_id = v_scope_pusk)
      and (v_scope_rs is null or rs_asal_id = v_scope_rs)
      and (p_puskesmas is null or puskesmas_id = p_puskesmas)
      and (p_kelurahan is null or kelurahan_id = p_kelurahan);

    v_persentase := case
        when v_total > 0 then round((v_tepat::numeric / v_total::numeric) * 1000) / 10.0
        else 0
    end;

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
        from public.tr_discharge
        where waktu_krs >= p_mulai
          and waktu_krs < p_selesai
          and dihapus_pada is null
          and (v_scope_pusk is null or puskesmas_id = v_scope_pusk)
          and (v_scope_rs is null or rs_asal_id = v_scope_rs)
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
