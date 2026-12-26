import type { SupabaseClient } from "@supabase/supabase-js";
import type { AlasanGagal } from "@/lib/validasi";
import { dekripsiBanyak } from "@/lib/kripto";

// Upaya kunjungan yang tidak bertemu ibu. Gagal membaca (mis. migrasi belum diterapkan)
// tidak boleh menutup halaman pasien, jadi kesalahan dicatat dan dianggap kosong.

export type UpayaKunjungan = {
  id: string;
  alasan: AlasanGagal;
  catatan: string | null;
  created_at: string;
  pelapor_id: string | null;
  pelapor: { nama_lengkap: string } | null;
};

export async function ambilUpayaPasien(db: SupabaseClient, dischargeId: string): Promise<UpayaKunjungan[]> {
  const { data, error } = await db
    .from("tr_kunjungan_gagal")
    .select("id, alasan, catatan, created_at, pelapor_id, pelapor:users(nama_lengkap)")
    .eq("discharge_id", dischargeId)
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<UpayaKunjungan[]>();
  if (error) {
    console.error("gagal membaca upaya kunjungan:", error.message);
    return [];
  }
  const catatan = await dekripsiBanyak(db, data.map((u) => u.catatan));
  return data.map((u, i) => ({ ...u, catatan: catatan[i] }));
}

// Upaya terakhir untuk setiap ibu yang masih menunggu kunjungan, sesuai cakupan RLS pengguna.
export type UpayaTerakhir = Record<string, { alasan: AlasanGagal; waktu: string }>;

export async function ambilUpayaTerakhir(db: SupabaseClient): Promise<UpayaTerakhir> {
  const { data, error } = await db
    .from("tr_kunjungan_gagal")
    .select("discharge_id, alasan, created_at, tr_discharge!inner(status_kunjungan)")
    .in("tr_discharge.status_kunjungan", ["PENDING", "NOT_VISITED"])
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    console.error("gagal membaca upaya kunjungan:", error.message);
    return {};
  }
  const hasil: UpayaTerakhir = {};
  for (const u of data) hasil[u.discharge_id] ??= { alasan: u.alasan as AlasanGagal, waktu: u.created_at };
  return hasil;
}
