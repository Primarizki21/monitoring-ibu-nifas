-- Seed 52 ibu dummy "(Dummy)" ke production. Jalankan SETELAH 01.
-- Satu transaksi penuh: bila assertion di tengah gagal, semua rollback.
--
-- Enkripsi NIK/WA/diagnosis dan perhitungan deadline/token/puskesmas/bidan
-- kelurahan dilakukan trigger discharge_sebelum_insert yang sudah ada;
-- status kunjungan dan triase laporan dihitung trigger home_visit_sebelum_insert.
-- Insert SQL langsung tidak melewati aplikasi, jadi tidak ada antrean WA yang dibuat.
--
-- Komposisi: 7 wilayah BK x 4 (tepat, terlambat, tidak, menunggu)
--          + 6 wilayah Bikor x 4 (tepat, terlambat, tidak, +1 bergilir)
--          = 15 tepat waktu, 15 terlambat, 15 tidak dikunjungi, 7 menunggu.
-- Semua SEHAT; laporan kunjungan normal (suhu <= 37,2, checklist kosong, BAIK).

begin;

create temp table dummy_plan (
    idx                 int primary key,
    jenis               text not null,
    grup_ke             int not null,
    slot                int not null,
    kategori            text not null,
    nama_ibu            text not null,
    nik                 text not null,
    no_whatsapp_ibu     text not null,
    alamat_lengkap      text not null,
    kelurahan_id        uuid not null,
    puskesmas_id        uuid not null,
    rs_asal_id          uuid not null,
    bidan_rs_id         uuid not null,
    puskesmas_asal_id   uuid,
    rs_kunjungan_ulang_id uuid,
    jadwal_kunjungan_ulang date not null,
    faskes_kunjungan_ulang text not null,
    diagnosis_sebelum_pulang text not null,
    diagnosis_perawatan text not null,
    rekomendasi_perawatan_rumah text not null,
    waktu_krs           timestamptz not null,
    waktu_kunjungan     timestamptz,
    suhu_tubuh          numeric(4,1),
    catatan_kebidanan   text
) on commit drop;

insert into dummy_plan
with anchor as (
    select * from (values
        ('BK',    1, 'Puskesmas Tembok Dukuh',   'Tembok Dukuh'),
        ('BK',    2, 'Puskesmas Pucang Sewu',    'Pucang Sewu'),
        ('BK',    3, 'Puskesmas Tambak Wedi',    'Tambak Wedi'),
        ('BK',    4, 'Puskesmas Sidotopo Wetan', 'Sidotopo Wetan'),
        ('BK',    5, 'Puskesmas Bulak Banteng',  'Bulak Banteng'),
        ('BK',    6, 'Puskesmas Gundih',         'Gundih'),
        ('BK',    7, 'Puskesmas Mulyorejo',      'Mulyorejo'),
        ('BIKOR', 1, 'Puskesmas Tambak Rejo',    null),
        ('BIKOR', 2, 'Puskesmas Dupak',          null),
        ('BIKOR', 3, 'Puskesmas Simolawang',     null),
        ('BIKOR', 4, 'Puskesmas Rangkah',        null),
        ('BIKOR', 5, 'Puskesmas Pacar Keling',   null),
        ('BIKOR', 6, 'Puskesmas Gading',         null)
    ) a(jenis, grup_ke, nama_puskesmas, kelurahan_bk)
),
base as (
    select
        a.jenis, a.grup_ke, a.nama_puskesmas, a.kelurahan_bk, slot,
        case
            when a.jenis = 'BK'
                then (array['VISITED_ON_TIME','VISITED_LATE','NOT_VISITED','PENDING'])[slot]
            else (array[
                'VISITED_ON_TIME', 'VISITED_LATE', 'NOT_VISITED',
                (array['VISITED_ON_TIME','VISITED_LATE','NOT_VISITED'])[1 + ((a.grup_ke - 1) % 3)]
            ])[slot]
        end as kategori,
        row_number() over (order by (a.jenis = 'BK') desc, a.grup_ke, slot) as idx
    from anchor a
    cross join generate_series(1, 4) as slot
),
timing as (
    select
        b.*,
        (select count(*) from base b2 where b2.idx <= b.idx and b2.kategori <> 'PENDING') as np_seq,
        (select count(*) from base b2 where b2.idx <= b.idx and b2.kategori = 'PENDING') as pend_seq
    from base b
),
timed as (
    select
        t.*,
        case
            when t.kategori = 'PENDING'
                then now() - make_interval(hours => (3 + t.pend_seq * 4)::int)
            else date_trunc('day', now())
                 + make_interval(hours => (10 + (t.idx % 9))::int)
                 - make_interval(days => greatest(
                       (array[28,28,26,25,25,23,22,22,20,19,19,17,16,16,14,14,13,11,11,10,
                              9,9,7,7,6,5,5,4,3,3,3,12,8,15,21,24,27,18,10,6,2,3,4,5,29,26])[greatest(1, least(45, t.np_seq))],
                       case t.kategori when 'VISITED_LATE' then 4 when 'VISITED_ON_TIME' then 3 else 0 end)::int)
        end as waktu_krs
    from timing t
)
select
    t.idx,
    t.jenis,
    t.grup_ke,
    t.slot,
    t.kategori,
    (array[
        'Ayu Lestari','Dewi Anggraini','Siti Rahmawati','Fitri Handayani','Nur Hidayati',
        'Rina Marlina','Maya Putri','Sari Wulandari','Intan Permatasari','Ratna Sari',
        'Wulan Dari','Mega Utami','Lia Amelia','Putri Ayu','Citra Dewi',
        'Eka Fitriani','Ani Sulistiani','Budiarti Rahayu','Sri Wahyuni','Endang Lestari',
        'Tutik Handayani','Yuni Astuti','Ani Maryati','Rini Supriyati','Tini Hartini',
        'Sulastri','Watini','Jumirah','Suparmi','Lasmi',
        'Rukmini','Aminah','Khadijah','Fatimah','Aisyah',
        'Maryam','Zainab','Halimah','Sumarni','Darsini',
        'Puji Lestari','Rudiarti','Nining Surani','Euis Komariah','Lasmini',
        'Painem','Karsini','Suminem','Tukiyem','Jarini',
        'Kusmini','Sartini'
    ])[t.idx] || ' (Dummy)' as nama_ibu,
    '3578' || lpad(t.idx::text, 12, '0') as nik,
    '+62812' || lpad(t.idx::text, 8, '0') as no_whatsapp_ibu,
    'Jl. ' || kel.nama || ' No. ' || (8 + t.idx)
        || ' RT ' || lpad(((t.idx % 9) + 1)::text, 2, '0')
        || '/RW ' || lpad(((t.idx % 5) + 1)::text, 2, '0')
        || ', Kelurahan ' || kel.nama as alamat_lengkap,
    kel.id as kelurahan_id,
    p.id as puskesmas_id,
    rs.id as rs_asal_id,
    case when t.jenis = 'BK' then coalesce(
        (select u.id from users u
          where u.role = 'BIDAN_RS' and u.rumah_sakit_id = rs.id and u.is_active
          order by u.created_at limit 1),
        (select u.id from users u
          where u.role = 'SUPERADMIN_DINKES' and u.is_active
          order by u.created_at limit 1)
    ) else coalesce(
        (select u.id from users u
          where u.role = 'BIDAN_KOORDINATOR' and u.puskesmas_id = p.id and u.is_active
          order by u.created_at limit 1),
        (select u.id from users u
          where u.role = 'SUPERADMIN_DINKES' and u.is_active
          order by u.created_at limit 1)
    ) end as bidan_rs_id,
    null::uuid as puskesmas_asal_id,
    case when t.idx % 4 = 0 then rs.id end as rs_kunjungan_ulang_id,
    ((t.waktu_krs at time zone 'Asia/Jakarta')::date + case when t.idx % 3 = 0 then 14 else 7 end) as jadwal_kunjungan_ulang,
    case when t.idx % 4 = 0 then 'RS' else 'PUSKESMAS' end as faskes_kunjungan_ulang,
    case t.idx % 4
        when 0 then 'Persalinan normal aterm, ibu dan bayi sehat'
        when 1 then 'Pasca operasi caesar, kondisi umum baik'
        when 2 then 'Persalinan normal dengan jahitan perineum'
        else 'Persalinan normal aterm, anemia ringan teratasi'
    end as diagnosis_sebelum_pulang,
    case t.idx % 4
        when 0 then 'Involusi uterus baik, lokhea normal, menyusui eksklusif'
        when 1 then 'Luka operasi kering, nyeri terkontrol, ASI mulai lancar'
        when 2 then 'Jahitan perineum baik, tidak ada tanda infeksi'
        else 'Kadar HB membaik, nutrisi baik, laktasi berjalan'
    end as diagnosis_perawatan,
    case t.idx % 4
        when 0 then 'Perawatan payudara, mobilisasi bertahap, kontrol ulang sesuai jadwal'
        when 1 then 'Perawatan luka operasi, hindari angkat berat, kontrol ulang sesuai jadwal'
        when 2 then 'Jaga kebersihan perineum, senam nifas ringan, kontrol ulang sesuai jadwal'
        else 'Tablet tambah darah, nutrisi seimbang, kontrol ulang sesuai jadwal'
    end as rekomendasi_perawatan_rumah,
    t.waktu_krs,
    case t.kategori
        when 'VISITED_ON_TIME' then t.waktu_krs + make_interval(hours => (16 + (t.idx % 18))::int)
        when 'VISITED_LATE'    then t.waktu_krs + make_interval(hours => (50 + (t.idx % 20))::int)
    end as waktu_kunjungan,
    round((36.5 + (t.idx % 8) * 0.1)::numeric, 1) as suhu_tubuh,
    case t.idx % 4
        when 0 then 'Ibu sehat, menyusui lancar, tidak ada keluhan.'
        when 1 then 'Luka baik, ibu dapat beraktivitas ringan di rumah.'
        when 2 then 'Perawatan jahitan baik, ibu merasa nyaman.'
        else 'Nafsu makan baik, ibu istirahat cukup.'
    end as catatan_kebidanan
from timed t
join m_puskesmas p on p.nama_puskesmas = t.nama_puskesmas
cross join lateral (
    select array_agg(k.id order by k.nama_kelurahan) as ids,
           array_agg(k.nama_kelurahan order by k.nama_kelurahan) as names
    from m_kelurahan k
    where k.puskesmas_id = p.id and k.aktif
) kl
cross join lateral (
    select array_agg(r.id order by r.nama_rs) as ids from m_rumah_sakit r
) rsl
join lateral (
    select id, nama_kelurahan as nama
    from (
        select k.id, k.nama_kelurahan,
               row_number() over (order by k.nama_kelurahan) as rn
        from m_kelurahan k
        where k.puskesmas_id = p.id and k.aktif
          and (t.jenis = 'BIKOR' or k.nama_kelurahan = t.kelurahan_bk)
    ) s
    where rn = case when t.jenis = 'BK' then 1
                    else 1 + ((t.grup_ke + t.slot) % cardinality(kl.ids)) end
) kel on true
join m_rumah_sakit rs on rs.id = rsl.ids[1 + ((t.idx - 1) % cardinality(rsl.ids))];

-- Assertion: jumlah, komposisi kategori, dan penginput tidak boleh kosong.
do $$
declare
    v_total int; v_null int; v_ok int; v_late int; v_not int; v_pend int;
begin
    select count(*) into v_total from dummy_plan;
    select count(*) into v_null from dummy_plan
        where bidan_rs_id is null or kelurahan_id is null;
    select count(*) into v_ok from dummy_plan where kategori = 'VISITED_ON_TIME';
    select count(*) into v_late from dummy_plan where kategori = 'VISITED_LATE';
    select count(*) into v_not from dummy_plan where kategori = 'NOT_VISITED';
    select count(*) into v_pend from dummy_plan where kategori = 'PENDING';
    if v_total <> 52 or v_null > 0 or v_ok <> 15 or v_late <> 15 or v_not <> 15 or v_pend <> 7 then
        raise exception 'Rencana dummy tidak valid: total=% hasil=% null=% tepat=% terlambat=% tidak=% menunggu=%',
            v_total, v_total, v_null, v_ok, v_late, v_not, v_pend;
    end if;
end $$;

insert into tr_discharge (
    nik, nama_ibu, alamat_lengkap, kelurahan_id, puskesmas_id,
    no_whatsapp_ibu, diagnosis_sebelum_pulang, diagnosis_perawatan,
    rekomendasi_perawatan_rumah, jadwal_kunjungan_ulang, faskes_kunjungan_ulang,
    rs_asal_id, rs_kunjungan_ulang_id, puskesmas_asal_id, bidan_rs_id,
    waktu_krs, status_kunjungan, status_kesehatan, is_emergency, is_readmission
)
select
    nik, nama_ibu, alamat_lengkap, kelurahan_id, puskesmas_id,
    no_whatsapp_ibu, diagnosis_sebelum_pulang, diagnosis_perawatan,
    rekomendasi_perawatan_rumah, jadwal_kunjungan_ulang,
    faskes_kunjungan_ulang::tipe_faskes_rujukan,
    rs_asal_id, rs_kunjungan_ulang_id, puskesmas_asal_id, bidan_rs_id,
    waktu_krs,
    case when kategori = 'NOT_VISITED' then 'NOT_VISITED' else 'PENDING' end::status_sla_kunjungan,
    'SEHAT'::status_kesehatan_ibu, false, false
from dummy_plan;

-- Trigger kunjungan menetapkan VISITED_ON_TIME/VISITED_LATE dan status SEHAT.
insert into tr_home_visit (
    discharge_id, bidan_pelaksana_id, waktu_kunjungan, suhu_tubuh,
    perdarahan_abnormal, nyeri_perut_hebat, luka_berbau_infeksi, pusing_muntah_lemas,
    status_hasil, catatan_kebidanan, konfirmasi_jadwal_kontrol
)
select
    d.id, null, p.waktu_kunjungan, p.suhu_tubuh,
    false, false, false, false,
    'BAIK'::status_hasil_kunjungan, p.catatan_kebidanan, p.jadwal_kunjungan_ulang
from dummy_plan p
join tr_discharge d on d.nama_ibu = p.nama_ibu and d.waktu_krs = p.waktu_krs
where p.kategori in ('VISITED_ON_TIME', 'VISITED_LATE');

commit;
