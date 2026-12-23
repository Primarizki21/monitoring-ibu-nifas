import type { Role } from "@/lib/auth";

export const LABEL_ROLE: Record<Role, string> = {
  SUPERADMIN_DINKES: "Dinkes",
  KEPALA_PUSKESMAS: "Kepala Puskesmas",
  BIDAN_KELURAHAN: "Bidan Kelurahan",
  BIDAN_RS: "Bidan RS",
  BIDAN_KOORDINATOR: "Bidan Koordinator",
};

export const LABEL_AKSI: Record<string, string> = {
  tambah: "Tambah",
  ubah: "Ubah",
  aktifkan: "Aktifkan",
  nonaktifkan: "Nonaktifkan",
  reset_sandi: "Reset sandi",
  kirim_ulang_wa: "Kirim ulang WA",
};

export const LABEL_TARGET: Record<string, string> = {
  m_puskesmas: "Puskesmas",
  m_rumah_sakit: "RS",
  m_kelurahan: "Kelurahan",
  users: "Akun",
  log_notifikasi_wa: "WhatsApp",
};

export type PenggunaAdmin = {
  id: string;
  nama_lengkap: string;
  email: string;
  no_whatsapp: string;
  role: Role;
  puskesmas_id: string | null;
  rumah_sakit_id: string | null;
  kelurahan_id: string | null;
  is_active: boolean;
  created_at: string;
};

export type AuditAdmin = {
  id: number;
  aktor_nama: string;
  aksi: string;
  target_tabel: string;
  created_at: string;
};
