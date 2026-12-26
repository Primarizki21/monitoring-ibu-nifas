-- Riwayat koreksi wilayah pasien untuk panel detail pasien.
-- RPC sempit agar Kapus/Bikor/Bidan yang berhak melihat pasien tidak membuka tabel audit.
create or replace function public.riwayat_koreksi_pasien(p_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v_profil public.users%rowtype;
    v_baris public.tr_discharge%rowtype;
    v_hasil jsonb;
begin
    v_profil := profil_saya();
    if v_profil.id is null then
        raise exception 'Sesi tidak valid.';
    end if;
    select * into v_baris from public.tr_discharge where id = p_id;
    if not found or not boleh_lihat_discharge(v_baris.puskesmas_id, v_baris.kelurahan_id, v_baris.rs_asal_id) then
        raise exception 'Data pasien tidak dapat diakses.';
    end if;

    select coalesce(jsonb_agg(
        jsonb_build_object(
            'id', a.id,
            'waktu', a.created_at,
            'aktor', a.aktor_nama,
            'aktor_role', a.aktor_role::text,
            'alasan', a.detail->>'alasan',
            'setelah_kunjungan', nullif(a.detail->>'setelah_kunjungan', '')::boolean,
            'kelurahan_lama', a.detail->>'kelurahan_lama',
            'kelurahan_lama_nama', kl.nama_kelurahan,
            'puskesmas_lama', a.detail->>'puskesmas_lama',
            'puskesmas_lama_nama', pl.nama_puskesmas,
            'kelurahan_baru', a.detail->>'kelurahan_baru',
            'kelurahan_baru_nama', kb.nama_kelurahan,
            'puskesmas_baru', a.detail->>'puskesmas_baru',
            'puskesmas_baru_nama', pb.nama_puskesmas,
            'lengkap', a.detail ? 'kelurahan_lama'
        ) order by a.created_at
    ), '[]'::jsonb)
    into v_hasil
    from public.log_audit_admin a
    left join public.m_kelurahan kl on kl.id = nullif(a.detail->>'kelurahan_lama', '')::uuid
    left join public.m_puskesmas pl on pl.id = nullif(a.detail->>'puskesmas_lama', '')::uuid
    left join public.m_kelurahan kb on kb.id = nullif(a.detail->>'kelurahan_baru', '')::uuid
    left join public.m_puskesmas pb on pb.id = nullif(a.detail->>'puskesmas_baru', '')::uuid
    where a.target_id = p_id
      and a.aksi = 'ubah_data_ibu'
      and a.detail ? 'field_berubah'
      and a.detail->'field_berubah' ? 'kelurahan_id';

    return v_hasil;
end;
$$;

revoke all on function public.riwayat_koreksi_pasien(uuid) from public, anon;
grant execute on function public.riwayat_koreksi_pasien(uuid) to authenticated;

create index if not exists idx_audit_admin_target_ubah
    on public.log_audit_admin (target_id, created_at)
    where aksi = 'ubah_data_ibu';
