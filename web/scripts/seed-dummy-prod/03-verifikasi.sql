-- Query verifikasi setelah 02 dijalankan. Tempelkan outputnya untuk diperiksa.

-- 1) Total dummy dan kategori kunjungan (harus 52 = 43 tepat waktu, 1 terlambat, 1 tidak dikunjungi, 7 menunggu)
select status_kunjungan, count(*) as jumlah
from tr_discharge
where nama_ibu like '%(Dummy)'
group by status_kunjungan
order by status_kunjungan;

-- 2) Semua dummy sehat dan bukan darurat (harus 52 sehat, 0 emergency)
select status_kesehatan, is_emergency, count(*) as jumlah
from tr_discharge
where nama_ibu like '%(Dummy)'
group by status_kesehatan, is_emergency
order by status_kesehatan;

-- 3) Sebaran per puskesmas (13 puskesmas x 4; PENDING hanya boleh di 7 puskesmas BK)
select p.nama_puskesmas, d.status_kunjungan, count(*) as jumlah
from tr_discharge d
join m_puskesmas p on p.id = d.puskesmas_id
where d.nama_ibu like '%(Dummy)'
group by p.nama_puskesmas, d.status_kunjungan
order by p.nama_puskesmas, d.status_kunjungan;

-- 4) Ibu per bidan kelurahan penanggung jawab (7 bidan BK masing-masing 4;
--    wilayah Bikor tanpa BK aktif berpenanggung jawab NULL sebanyak 24)
select coalesce(u.nama_lengkap, '(belum ada bidan kelurahan)') as bidan_kelurahan,
       count(*) as jumlah
from tr_discharge d
left join users u on u.id = d.bidan_kelurahan_id
where d.nama_ibu like '%(Dummy)'
group by coalesce(u.nama_lengkap, '(belum ada bidan kelurahan)')
order by jumlah desc, bidan_kelurahan;

-- 5) Sebaran RS asal (15 RS; masing-masing minimal 1)
select r.nama_rs, count(*) as jumlah
from tr_discharge d
join m_rumah_sakit r on r.id = d.rs_asal_id
where d.nama_ibu like '%(Dummy)'
group by r.nama_rs
order by jumlah, r.nama_rs;

-- 6) Harus nol: alert darurat dan antrean WA untuk dummy
select
  (select count(*) from tr_emergency_alert a
     join tr_discharge d on d.id = a.discharge_id
    where d.nama_ibu like '%(Dummy)')) as alert_dummy,
  (select count(*) from log_notifikasi_wa w
     join tr_discharge d on d.id = w.discharge_id
    where d.nama_ibu like '%(Dummy)')) as wa_dummy;

-- 7) Laporan kunjungan dummy (harus 44 = 43 tepat waktu + 1 terlambat)
select count(*) as laporan_dummy
from tr_home_visit v
join tr_discharge d on d.id = v.discharge_id
where d.nama_ibu like '%(Dummy)';
