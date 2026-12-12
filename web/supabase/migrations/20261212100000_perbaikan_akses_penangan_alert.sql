-- DRAFT untuk direview — belum diterapkan ke production.
--
-- Masalah: nama penangan alert (tr_emergency_alert.resolved_by) tampil kosong
-- untuk sebagian role karena policy users_baca hanya membuka baris users dalam
-- cakupan tertentu (diri sendiri, Superadmin, satu puskesmas, sesama BK, dan
-- BK untuk RS-nya). Contoh nyata: alert ditangani Superadmin dibaca Bidan
-- Kelurahan, atau alert ditangani Kapus/Bikor dibaca akun RS asal pasien.
--
-- Batasan yang disengaja: hanya cabang penangan. Cabang penginput
-- (tr_discharge.bidan_rs_id) tidak dimasukkan karena nama penginput tidak
-- ditampilkan di UI mana pun dan satu-satunya jalur logika yang memakainya
-- (koreksi klinis oleh Kepala Puskesmas atas pasien catatan Bikor) sudah
-- berfungsi lewat policy users_baca yang ada.
--
-- Dampak perubahan: menambah satu policy SELECT. Akun yang sedang login
-- boleh membaca baris users milik penangan alert hanya dari pasien yang
-- memang boleh dilihatnya (boleh_lihat_discharge). Tidak ada policy
-- insert/update/delete yang diubah, tidak ada data yang diubah.
--
-- Rollback bila diperlukan:
--   drop policy users_baca_penangan_alert on public.users;

create policy users_baca_penangan_alert on public.users for select to authenticated
    using (
        exists (
            select 1 from public.tr_emergency_alert a
            join public.tr_discharge d on d.id = a.discharge_id
            where a.resolved_by = users.id
              and public.boleh_lihat_discharge(d.puskesmas_id, d.kelurahan_id, d.rs_asal_id)
        )
    );
