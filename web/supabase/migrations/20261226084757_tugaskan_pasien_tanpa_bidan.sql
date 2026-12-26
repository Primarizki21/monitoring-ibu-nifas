-- =====================================================================
-- SI-NIFA — Penugasan ulang pasien tanpa bidan setelah akun bidan
-- dibuat, diaktifkan, atau dipindahkan kelurahannya.
-- Aturan sama dengan KRS/ubah kelurahan: utamakan bidan kelurahan ibu,
-- lalu bidan aktif se-puskesmas bergiliran. Jangan menumpuk semua pasien
-- satu puskesmas ke bidan yang baru diaktifkan.
-- =====================================================================

create or replace function public.tugaskan_pasien_tanpa_bidan(p_bidan uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
    v_puskesmas uuid;
    v_bidan uuid;
    v_jumlah integer := 0;
    r record;
begin
    select k.puskesmas_id into v_puskesmas
      from public.users u
      join public.m_kelurahan k on k.id = u.kelurahan_id
     where u.id = p_bidan
       and u.role = 'BIDAN_KELURAHAN'
       and u.is_active;

    if v_puskesmas is null then
        return 0;
    end if;

    for r in
        select d.id, d.kelurahan_id
          from public.tr_discharge d
         where d.puskesmas_id = v_puskesmas
           and d.bidan_kelurahan_id is null
           and d.status_kunjungan in ('PENDING', 'NOT_VISITED')
           and d.dihapus_pada is null
         order by d.waktu_krs, d.id
           for update skip locked
    loop
        v_bidan := public.pilih_bidan_kelurahan(r.kelurahan_id);
        if v_bidan is not null then
            update public.tr_discharge
               set bidan_kelurahan_id = v_bidan
             where id = r.id;
            v_jumlah := v_jumlah + 1;
        end if;
    end loop;

    return v_jumlah;
end $$;

revoke all on function public.tugaskan_pasien_tanpa_bidan(uuid) from public, anon, authenticated;
grant execute on function public.tugaskan_pasien_tanpa_bidan(uuid) to service_role;
