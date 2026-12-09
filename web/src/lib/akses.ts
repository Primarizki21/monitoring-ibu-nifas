import { createAdminClient } from "@/lib/supabase/server";

export type AksiAkses = "LIHAT" | "UBAH_STATUS" | "TUTUP_ALERT";

// Jejak akses data pasien (audit H7). Gagal mencatat tidak menghalangi pekerjaan nakes.
export async function catatAkses(dischargeId: string, aktorId: string | undefined, aksi: AksiAkses) {
  const { error } = await createAdminClient().from("log_akses_pasien").insert({ discharge_id: dischargeId, aktor_id: aktorId ?? null, aksi });
  if (error) console.error("gagal mencatat akses pasien:", error.message);
}
