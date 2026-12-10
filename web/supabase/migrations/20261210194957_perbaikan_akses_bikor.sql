-- Perbaikan akses Bikor yang terlewat dari migrasi role_bikor:
-- discharge_baca memakai salinan inline CASE lama (optimasi indeks) tanpa cabang
-- BIDAN_KOORDINATOR, dan users_baca hanya membuka daftar akun untuk Kepala.
-- Keduanya membuat Bikor tidak dapat membaca discharge (termasuk RETURNING
-- saat insert) maupun nama pengguna binaannya.

drop policy if exists discharge_baca on public.tr_discharge;
create policy discharge_baca on public.tr_discharge for select to authenticated
    using (boleh_lihat_discharge(puskesmas_id, kelurahan_id, rs_asal_id));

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
    );
