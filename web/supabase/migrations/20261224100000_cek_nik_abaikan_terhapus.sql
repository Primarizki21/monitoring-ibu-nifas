-- Data yang sudah dihapus (soft delete) tidak lagi memicu dialog "Pasien ini baru saja
-- dipulangkan". Sebelumnya, menghapus data salah lalu menginput ulang NIK yang sama tetap
-- dianggap perawatan berulang selama 40 hari. Tidak ada perubahan data; hak akses fungsi tetap.
create or replace function public.cek_krs_terakhir(p_nik text)
returns table (discharge_id uuid, nama_ibu varchar, waktu_krs timestamptz)
language sql stable security definer set search_path = public as $$
    select id, nama_ibu, waktu_krs
      from tr_discharge
     where nik_hash = hash_nik(p_nik) and waktu_krs > now() - interval '40 days'
       and dihapus_pada is null
     order by waktu_krs desc
     limit 1;
$$;
