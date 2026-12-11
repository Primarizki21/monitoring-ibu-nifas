-- Peran Bidan Koordinator (Bikor) per puskesmas. Statement ini harus di
-- migrasi terpisah: nilai enum baru tidak bisa dipakai pada transaksi yang sama.
alter type public.role_pengguna add value if not exists 'BIDAN_KOORDINATOR';
