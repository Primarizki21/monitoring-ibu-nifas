-- Fungsi SECURITY DEFINER hanya boleh dipanggil peran yang memang membutuhkannya.
-- Postgres memberi EXECUTE ke PUBLIC secara bawaan, jadi cabut dari PUBLIC juga.

-- Cek NIK (nama ibu + tanggal pulang) hanya untuk server (service role).
revoke all on function public.cek_krs_terakhir(text) from public, anon, authenticated;
grant execute on function public.cek_krs_terakhir(text) to service_role;

-- Fungsi trigger tidak pernah dipanggil langsung lewat API.
revoke all on function public.discharge_sebelum_insert() from public, anon, authenticated;
revoke all on function public.home_visit_sebelum_insert() from public, anon, authenticated;
revoke all on function public.enkripsi_pesan_wa() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
alter function public.set_updated_at() set search_path = public;

-- Dipakai kebijakan RLS & aplikasi untuk pengguna login saja.
revoke all on function public.profil_saya() from public, anon;
grant execute on function public.profil_saya() to authenticated, service_role;
revoke all on function public.boleh_lihat_discharge(uuid, uuid, uuid) from public, anon;
grant execute on function public.boleh_lihat_discharge(uuid, uuid, uuid) to authenticated, service_role;
revoke all on function public.hitung_analitik_dashboard(timestamptz, timestamptz, uuid, uuid) from public, anon;
grant execute on function public.hitung_analitik_dashboard(timestamptz, timestamptz, uuid, uuid) to authenticated, service_role;

-- Dekripsi massal: hanya akun petugas aktif, bukan sembarang sesi.
create or replace function public.dekripsi_nifas_banyak(p_teks text[])
returns text[] language plpgsql stable security definer set search_path = public as $$
begin
    if auth.role() <> 'service_role'
       and not exists (select 1 from users where id = auth.uid() and is_active) then
        raise exception 'akses ditolak' using errcode = '42501';
    end if;
    return array(select dekripsi_nifas_satu(t) from unnest(p_teks) with ordinality as x(t, i) order by i);
end $$;
revoke all on function public.dekripsi_nifas_banyak(text[]) from public, anon;
grant execute on function public.dekripsi_nifas_banyak(text[]) to authenticated, service_role;

-- pg_net tidak boleh di schema public (Supabase advisor). Fungsinya tetap di schema "net".
drop extension if exists pg_net;
create extension pg_net with schema extensions;
