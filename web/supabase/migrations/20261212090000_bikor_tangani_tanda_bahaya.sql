-- Bidan Koordinator ikut menindaklanjuti tanda bahaya (PRD: Bikor menerima WA-EMERGENCY
-- dan menindaklanjutinya). Kebijakan ini dibuat sebelum peran Bikor ada, sehingga tombol
-- "Tandai sudah ditangani" milik Bikor ditolak RLS. Cakupan baris tetap dibatasi oleh
-- RLS tr_discharge (boleh_lihat_discharge): Bikor hanya bisa menutup alert di puskesmasnya.
drop policy if exists alert_tindak_lanjut on tr_emergency_alert;
create policy alert_tindak_lanjut on tr_emergency_alert for update to authenticated
    using ((profil_saya()).role in ('SUPERADMIN_DINKES', 'KEPALA_PUSKESMAS', 'BIDAN_KOORDINATOR', 'BIDAN_KELURAHAN')
        and exists (select 1 from tr_discharge d where d.id = discharge_id));
