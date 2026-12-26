-- Cegah perubahan puskesmas pembina pada master kelurahan yang sudah dipakai pasien.
-- Perpindahan wilayah harus lewat migrasi khusus yang memindahkan pasien dan master bersama-sama.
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
             from public.tr_discharge
            where kelurahan_id = new.id
              and puskesmas_id is distinct from new.puskesmas_id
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

