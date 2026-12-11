-- SI-NIFA — Bidan Koordinator (Bikor) dapat mencatat pemulangan ibu yang
-- melahirkan di Puskesmas-nya sendiri, bukan hanya susulan dari RS.
-- 1. Kolom asal Puskesmas + RS tujuan kontrol ulang (keduanya nullable)
-- 2. rs_asal_id boleh kosong (asal Puskesmas), wajib tepat satu asal terisi
-- 3. Kontrol ke RS wajib punya RS tujuan (eksplisit atau RS asal)
-- 4. RLS discharge_input: cabang Bikor menerima kedua jenis asal
-- Baris lama semua punya rs_asal_id, jadi CHECK langsung berlaku tanpa backfill.

alter table public.tr_discharge
    add column if not exists puskesmas_asal_id uuid references public.m_puskesmas(id) on delete set null,
    add column if not exists rs_kunjungan_ulang_id uuid references public.m_rumah_sakit(id) on delete set null;

alter table public.tr_discharge
    alter column rs_asal_id drop not null;

create index if not exists idx_discharge_puskesmas_asal
    on public.tr_discharge(puskesmas_asal_id) where puskesmas_asal_id is not null;
create index if not exists idx_discharge_rs_kunjungan
    on public.tr_discharge(rs_kunjungan_ulang_id) where rs_kunjungan_ulang_id is not null;

alter table public.tr_discharge
    add constraint tr_discharge_asal_tunggal
    check (num_nonnulls(rs_asal_id, puskesmas_asal_id) = 1),
    add constraint tr_discharge_kontrol_rs_ada_tujuan
    check (faskes_kunjungan_ulang <> 'RS' or rs_kunjungan_ulang_id is not null or rs_asal_id is not null);

comment on column public.tr_discharge.puskesmas_asal_id is 'Puskesmas tempat ibu melahirkan bila pulang dari Puskesmas (diisi Bikor Puskesmas tersebut). Tepat satu dari rs_asal_id/puskesmas_asal_id terisi.';
comment on column public.tr_discharge.rs_kunjungan_ulang_id is 'RS tujuan kontrol ulang bila berbeda dari RS asal; NULL berarti RS asal.';

-- Input KRS: Bidan RS (RS sendiri) atau Bikor (kelurahan di puskesmasnya;
-- asal boleh RS mana saja atau Puskesmasnya sendiri).
drop policy if exists discharge_input on public.tr_discharge;
create policy discharge_input on public.tr_discharge for insert to authenticated
    with check (
        bidan_rs_id = (select auth.uid())
        and (
            ((select (profil_saya()).role) = 'BIDAN_RS'
                and rs_asal_id = (select (profil_saya()).rumah_sakit_id)
                and puskesmas_asal_id is null)
            or ((select (profil_saya()).role) = 'BIDAN_KOORDINATOR'
                and exists (
                    select 1 from public.m_kelurahan k
                     where k.id = kelurahan_id
                       and k.puskesmas_id = (select (profil_saya()).puskesmas_id)
                )
                and (
                    (rs_asal_id is not null and puskesmas_asal_id is null)
                    or (rs_asal_id is null and puskesmas_asal_id = (select (profil_saya()).puskesmas_id))
                ))
        )
    );
