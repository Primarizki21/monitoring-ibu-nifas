import type { SupabaseClient } from "@supabase/supabase-js";

export type StatusCron = { status: "ok" | "terlambat" | "tidak_terpasang" | "error"; terakhir: string | null; gagal24Jam: number };

// Cron SLA berjalan tiap menit; lewat 5 menit tanpa jalan berarti pengingat & eskalasi berhenti (audit E8).
export async function bacaStatusCron(db: SupabaseClient): Promise<StatusCron> {
  const { data, error } = await db.rpc("status_cron");
  if (error) return { status: "error", terakhir: null, gagal24Jam: 0 };
  const baris = (data as { terakhir_mulai: string | null; terakhir_status: string | null; gagal_24_jam: number }[] | null)?.[0];
  if (!baris?.terakhir_mulai) return { status: "tidak_terpasang", terakhir: null, gagal24Jam: 0 };
  const lambat = Date.now() - new Date(baris.terakhir_mulai).getTime() > 5 * 60_000 || baris.terakhir_status === "failed";
  return { status: lambat ? "terlambat" : "ok", terakhir: baris.terakhir_mulai, gagal24Jam: Number(baris.gagal_24_jam) };
}
