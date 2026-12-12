-- Hapus seluruh data ibu lama di production. Jalankan SETELAH backup terverifikasi:
--   /home/primarizki/project/backup-prod-sebelum-dummy-2026-12-12T02-01-46-586Z/
-- Urutan penting: log_notifikasi_wa ber-FK ON DELETE SET NULL ke tr_discharge,
-- jadi log dihapus dulu agar tidak menjadi yatim. tr_home_visit dan
-- tr_emergency_alert ikut terhapus lewat ON DELETE CASCADE dari tr_discharge.
-- log_audit_admin dipertahankan: isinya audit tindakan admin (nama field saja,
-- tanpa data pasien). Master faskes/kelurahan dan tabel users tidak disentuh.

begin;

delete from log_notifikasi_wa;
delete from tr_discharge;

commit;
