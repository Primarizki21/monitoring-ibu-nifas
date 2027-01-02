-- =====================================================================
-- SI-NIFA — Samakan validasi nomor WhatsApp petugas dengan aplikasi
-- Aplikasi menormalisasi 08xx/628xx/+628xx -> +628xx lalu mewajibkan
-- nomor seluler Indonesia: ^\+628[0-9]{7,11}$.
-- Constraint lama dibiarkan (aditif, non-destruktif); constraint baru
-- membuat database ikut menolak nomor non-seluler seperti +622...
-- Semua baris users.no_whatsapp saat ini sudah memenuhi aturan ini.
-- =====================================================================

do $$
begin
    if not exists (
        select 1
          from pg_constraint
         where conname = 'users_no_whatsapp_seluler_check'
           and conrelid = 'public.users'::regclass
    ) then
        alter table public.users
            add constraint users_no_whatsapp_seluler_check
            check (no_whatsapp ~ '^\+628[0-9]{7,11}$');
    end if;
end $$;
