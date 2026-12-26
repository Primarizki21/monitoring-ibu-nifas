-- Ringkasan pasien aktif per bidan untuk peringatan admin.
create or replace function public.ringkasan_pasien_aktif_bidan()
returns table (bidan_id uuid, jumlah bigint)
language sql
stable
security definer
set search_path = public
as $$
    select d.bidan_kelurahan_id, count(*)::bigint
      from public.tr_discharge d
     where d.status_kunjungan in ('PENDING', 'NOT_VISITED')
       and d.dihapus_pada is null
       and d.bidan_kelurahan_id is not null
     group by d.bidan_kelurahan_id;
$$;

revoke all on function public.ringkasan_pasien_aktif_bidan() from public, anon, authenticated;
grant execute on function public.ringkasan_pasien_aktif_bidan() to service_role;

-- Selaraskan trigger dengan server action/AGENTS: kelurahan yang sudah dipakai
-- pasien tidak boleh dipindah puskesmasnya dari UI; backfill dilakukan lewat migrasi.
create or replace function public.cegah_pindah_puskesmas_kelurahan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if new.puskesmas_id is distinct from old.puskesmas_id
       and exists (
           select 1
             from public.tr_discharge d
            where d.kelurahan_id = new.id
       ) then
        raise exception 'Kelurahan sudah dipakai data pasien. Puskesmas pembina tidak dapat diubah langsung; pindahkan pasien lewat migrasi backfill terlebih dahulu.';
    end if;
    return new;
end;
$$;

drop trigger if exists trg_cegah_pindah_puskesmas_kelurahan on public.m_kelurahan;
create trigger trg_cegah_pindah_puskesmas_kelurahan
 before update of puskesmas_id on public.m_kelurahan
 for each row execute function public.cegah_pindah_puskesmas_kelurahan();
