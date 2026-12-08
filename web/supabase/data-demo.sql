-- Data demo SI-NIFA yang realistis, relatif terhadap waktu sekarang.
-- HANYA untuk basis data demo/pilot: skrip ini MENGHAPUS SEMUA data pasien
-- (tr_discharge beserta kunjungan, Red Alert, dan antrean WA-nya), lalu mengisi ulang.
-- Data ditulis langsung lewat SQL, jadi tidak ada pesan WhatsApp yang diantrekan.
-- Jalankan ulang kapan saja agar tanggal mengikuti hari ini.

-- Nama petugas akun uji (email tetap, dipakai tes e2e).
update users set nama_lengkap = 'Endang Sulistyowati' where email = 'bidan.rs@uji.test';
update users set nama_lengkap = 'Siti Mariyam'        where email = 'bidan.gundih@uji.test';
update users set nama_lengkap = 'Hendra Wijaya'       where email = 'kapus.gundih@uji.test';
update users set nama_lengkap = 'Ratna Dewi Anggraeni' where email = 'dinkes@uji.test';

delete from log_notifikasi_wa where discharge_id is not null;
delete from tr_discharge;

do $$
declare
  depan text[] := array['Siti','Dewi','Rina','Fitria','Lailatul','Nur','Anisa','Yuliana','Maulidya','Khoirun','Ika','Eka','Novita','Dian','Ratna','Fatimatuz','Sri','Ayu','Nadia','Winda','Indah','Mega','Rohmah','Ulfa','Tri','Agustina','Vivi','Putri','Wulan','Nanda','Riska','Aprilia','Erna','Lusiana','Hanifah','Umi'];
  belakang text[] := array['Aisyah','Puspitasari','Wulandari','Ramadhani','Qomariyah','Hasanah','Rahmawati','Safitri','Putri Ayu','Nisa','Septiani','Rahayu','Anggraini','Permatasari','Kurniawati','Zahro','Wahyuni','Lestari','Maharani','Purnamasari','Pratiwi','Hidayati','Nur Laili','Wahyuningsih','Handayani','Oktaviani','Kusumawati','Susanti','Fadilah','Amelia','Febriyanti','Mardiyah'];
  jalan_gundih text[] := array['Jl. Gundih','Jl. Gundih Lebar','Jl. Kalibutuh','Jl. Kalibutuh Barat','Jl. Demak','Jl. Tembaan','Jl. Margodadi','Jl. Purwodadi'];
  diag text[][] := array[
    ['P1A0 post partum spontan hari ke-1, ruptur perineum grade II', 'Perawatan luka perineum, observasi perdarahan', 'ASI eksklusif, jaga kebersihan luka perineum, ganti pembalut tiap 4 jam'],
    ['P2A0 post SC hari ke-3 a.i. bekas SC', 'Perawatan luka SC, mobilisasi dini', 'Jaga luka operasi tetap kering, makan tinggi protein, ASI eksklusif'],
    ['P1A0 post partum spontan hari ke-1', 'Observasi nifas', 'ASI eksklusif, istirahat cukup, segera ke faskes bila demam atau perdarahan'],
    ['P3A0 post SC hari ke-3 a.i. preeklampsia berat', 'Kontrol tekanan darah, nifedipin 3x10 mg', 'Ukur tekanan darah tiap hari, kurangi garam, segera ke IGD bila pusing hebat atau pandangan kabur'],
    ['P2A1 post partum spontan hari ke-2 dengan anemia ringan (Hb 10,1 g/dL)', 'Tablet tambah darah 1x1, observasi nifas', 'Minum tablet tambah darah setelah makan, makan sayur hijau dan protein hewani'],
    ['P2A0 post partum spontan hari ke-1', 'Perawatan luka perineum', 'Jaga kebersihan luka, cebok dari depan ke belakang, ASI eksklusif'],
    ['P1A0 post SC hari ke-3 a.i. gawat janin', 'Perawatan luka SC', 'Jaga luka operasi tetap kering, jangan mengangkat beban berat, ASI eksklusif'],
    ['P4A0 post partum spontan hari ke-2, riwayat HPP', 'Observasi perdarahan, uterotonika oral', 'Pantau jumlah darah nifas, ke faskes bila ganti pembalut lebih dari 2 kali per jam']
  ];
  catatan_baik text[] := array[
    'TFU 2 jari bawah pusat, kontraksi baik, lokia rubra, ASI keluar lancar.',
    'Luka perineum kering, tidak ada tanda infeksi. Ibu menyusui on demand.',
    'TD 120/80 mmHg, luka SC kering dan bersih, ibu sudah mobilisasi mandiri.',
    'Kontraksi uterus baik, lokia normal. Edukasi tanda bahaya nifas sudah diberikan.',
    'Ibu tampak segar, makan dan minum baik. Bayi menyusu kuat.',
    'TD 130/85 mmHg, tidak ada keluhan pusing. Lanjut kontrol tensi di Puskesmas.',
    'Hb ulang dianjurkan saat kontrol. Tablet tambah darah diminum teratur.'
  ];
  tindakan text[] := array[
    'Dirujuk ke IGD RSUD Dr. Soetomo, didampingi suami. Sudah ditangani dokter jaga.',
    'Dikunjungi ulang oleh bidan, diberi antipiretik dan antibiotik sesuai advis dokter Puskesmas.',
    'Ibu dibawa ke IGD RSUD Soewandhie, dirawat inap 2 hari, kondisi membaik.',
    'Konsultasi dokter Puskesmas via telepon, ibu kontrol esok pagi. Kondisi stabil.'
  ];
  gundih uuid := (select id from m_kelurahan where nama_kelurahan = 'Gundih');
  kel_lain uuid[] := array(select id from m_kelurahan where nama_kelurahan <> 'Gundih' order by nama_kelurahan);
  rs uuid[] := array(select id from m_rumah_sakit order by nama_rs);
  bidan_rs uuid := (select id from users where role = 'BIDAN_RS' limit 1);
  kapus uuid := (select id from users where role = 'KEPALA_PUSKESMAS' limit 1);
  i int; k uuid; kec text; namakel text; krs timestamptz; jam_lalu numeric; d int; did uuid; nasib float; usia int; lahir date;
  suhu numeric; bahaya int; kunjung timestamptz;
begin
  perform setseed(0.48);
  for i in 1..72 loop
    -- 40% pasien di Kel. Gundih (wilayah akun uji), sisanya tersebar di kelurahan mitra lain.
    k := case when i % 5 < 2 then gundih else kel_lain[1 + floor(random() * array_length(kel_lain, 1))::int] end;
    select kecamatan, nama_kelurahan into kec, namakel from m_kelurahan where id = k;
    -- Pulang 0 sampai 34 hari lalu, pukul 07.00–20.00 WIB. Enam pasien pertama baru pulang (masih dalam 48 jam).
    if i <= 6 then
      jam_lalu := (array[3, 9, 17, 26, 33, 41])[i];
      krs := now() - make_interval(hours => jam_lalu::int, mins => floor(random() * 50)::int);
    else
      krs := date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta'
             - make_interval(days => 2 + floor(random() * 33)::int)
             + make_interval(hours => 7 + floor(random() * 13)::int, mins => floor(random() * 60)::int);
    end if;
    d := 1 + floor(random() * 8)::int;
    usia := 19 + floor(random() * 22)::int;
    lahir := (krs::date - make_interval(years => usia, days => floor(random() * 360)::int))::date;

    insert into tr_discharge (nik, nama_ibu, alamat_lengkap, kelurahan_id, no_whatsapp_ibu,
        diagnosis_sebelum_pulang, diagnosis_perawatan, rekomendasi_perawatan_rumah,
        jadwal_kunjungan_ulang, faskes_kunjungan_ulang, rs_asal_id, bidan_rs_id, waktu_krs, created_at)
    values (
      '3578' || case kec when 'Bubutan' then '05' when 'Gubeng' then '07' when 'Kenjeran' then '13'
                         when 'Mulyorejo' then '28' when 'Simokerto' then '06' else '08' end
             || lpad((extract(day from lahir)::int + 40)::text, 2, '0') || to_char(lahir, 'MMYY')
             || lpad((1 + floor(random() * 9000))::int::text, 4, '0'),
      depan[1 + floor(random() * array_length(depan, 1))::int] || ' ' || belakang[1 + floor(random() * array_length(belakang, 1))::int],
      case when k = gundih then jalan_gundih[1 + floor(random() * 8)::int] else 'Jl. ' || namakel end
        || ' Gg. ' || (array['I','II','III','IV','V','VI'])[1 + floor(random() * 6)::int] || ' No. ' || (1 + floor(random() * 60)::int),
      k,
      '+62' || (array['812','813','821','822','852','857','878','896'])[1 + floor(random() * 8)::int] || lpad(floor(random() * 1e8)::bigint::text, 8, '0'),
      diag[d][1], diag[d][2], diag[d][3],
      (krs at time zone 'Asia/Jakarta')::date + (case when d in (2, 4, 7) then 7 else 6 end),
      case when d in (2, 4, 7) then 'RS' else 'PUSKESMAS' end::tipe_faskes_rujukan,
      rs[1 + floor(random() * array_length(rs, 1))::int], bidan_rs, krs, krs
    ) returning id into did;

    if i <= 6 then continue; end if;   -- masih menunggu kunjungan

    -- Nasib kunjungan: ~80% tepat waktu, ~12% terlambat, ~8% tidak dikunjungi.
    nasib := random();
    if i in (12, 31) or nasib > 0.92 then continue; end if;
    kunjung := krs + make_interval(hours => case when nasib > 0.80 then 50 + floor(random() * 22)::int else 6 + floor(random() * 38)::int end,
                                   mins => floor(random() * 60)::int);
    if kunjung > now() - interval '30 minutes' then kunjung := now() - interval '2 hours'; end if;

    -- Hasil: ~87% sehat, ~6% ada masalah (komplikasi), ~7% tanda bahaya. Pasien 7 & 22 dipastikan bertanda bahaya.
    bahaya := case when i in (7, 22) then 2 when random() < 0.07 then 2 when random() < 0.065 then 1 else 0 end;
    suhu := case when bahaya = 2 and random() < 0.6 then 38.2 + round((random() * 0.9)::numeric, 1)
                 else 36.3 + round((random() * 1.2)::numeric, 1) end;
    insert into tr_home_visit (discharge_id, waktu_kunjungan, suhu_tubuh, perdarahan_abnormal, nyeri_perut_hebat,
        luka_berbau_infeksi, pusing_muntah_lemas, status_hasil, catatan_kebidanan, konfirmasi_jadwal_kontrol, created_at)
    values (did, kunjung, suhu,
      bahaya = 2 and d in (1, 5, 8) and suhu <= 38,
      bahaya = 2 and d in (2, 7) and random() < 0.5,
      bahaya = 2 and d in (2, 6, 7) and suhu <= 38,
      bahaya = 2 and d = 4,
      case when bahaya > 0 then 'ADA_MASALAH' else 'BAIK' end::status_hasil_kunjungan,
      case when bahaya = 1 then 'Payudara kanan bengkak dan nyeri, puting lecet. Diajarkan perlekatan dan kompres hangat.'
           when bahaya = 2 then 'Ibu tampak lemah. Keluarga diminta mendampingi ke faskes.'
           else catatan_baik[1 + floor(random() * array_length(catatan_baik, 1))::int] end,
      (krs at time zone 'Asia/Jakarta')::date + 7, kunjung);
  end loop;

  -- Pasien di luar 48 jam tanpa laporan menjadi "tidak dikunjungi".
  perform tandai_tidak_dikunjungi();

  -- Red Alert lama sudah ditindaklanjuti. Satu kasus terbaru di Gundih dibiarkan aktif agar terlihat di dashboard.
  update tr_emergency_alert a
     set is_resolved = true,
         resolved_at = a.waktu_laporan + make_interval(hours => 1 + floor(random() * 4)::int),
         catatan_tindakan = tindakan[1 + floor(random() * array_length(tindakan, 1))::int],
         resolved_by = case when t.kelurahan_id = gundih then kapus end
    from tr_discharge t
   where t.id = a.discharge_id
     and a.id <> (select a2.id from tr_emergency_alert a2 join tr_discharge t2 on t2.id = a2.discharge_id
                   where t2.kelurahan_id = gundih and a2.jenis_masalah not like 'Bidan%'
                   order by a2.waktu_laporan desc limit 1);

  -- Satu ibu dirawat kembali setelah tanda bahaya (perawatan berulang).
  update tr_discharge set status_kesehatan = 'DIRAWAT_KEMBALI'
   where id = (select discharge_id from tr_emergency_alert where is_resolved and catatan_tindakan like '%dirawat inap%' limit 1);
end $$;

select status_kunjungan, status_kesehatan, count(*) from tr_discharge group by 1, 2 order by 1, 2;
