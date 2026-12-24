import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/server";

export type BidanKelurahanAktif = { kelurahan_id: string; nama_lengkap: string };

export type MasterFaskes = {
  puskesmas: { id: string; nama_puskesmas: string; kecamatan: string }[];
  kelurahan: { id: string; nama_kelurahan: string; puskesmas_id: string; kecamatan: string }[];
  rs: { id: string; nama_rs: string; tipe_rs: string | null; kecamatan: string | null }[];
};

// Data master RS, Puskesmas, dan Kelurahan di Surabaya bersifat statis.
// Cache selama 24 jam untuk menghindari 3 query berulang ke Supabase di setiap request halaman.
export const ambilMasterFaskes = unstable_cache(
  async (): Promise<MasterFaskes> => {
    const db = createAdminClient();
    const [pkm, kel, rs] = await Promise.all([
      db.from("m_puskesmas").select("id, nama_puskesmas, kecamatan").order("nama_puskesmas"),
      // Kelurahan nonaktif (di luar wilayah) tidak bisa dipilih lagi; riwayat pasiennya tetap terbaca lewat join.
      db.from("m_kelurahan").select("id, nama_kelurahan, puskesmas_id, kecamatan").eq("aktif", true).order("nama_kelurahan"),
      db.from("m_rumah_sakit").select("id,nama_rs,tipe_rs,kecamatan"),
    ]);

    return {
      puskesmas: pkm.data ?? [],
      kelurahan: kel.data ?? [],
      rs: rs.data ?? [],
    };
  },
  ["master-faskes-surabaya-v3"],
  { revalidate: 86400, tags: ["master_data"] },
);

// Sengaja tidak di-cache: penugasan bidan harus memakai status aktif terkini.
export async function ambilBidanKelurahanAktif(): Promise<BidanKelurahanAktif[]> {
  const db = createAdminClient();
  const { data, error } = await db
    .from("users")
    .select("kelurahan_id, nama_lengkap")
    .eq("role", "BIDAN_KELURAHAN")
    .eq("is_active", true)
    .not("kelurahan_id", "is", null)
    .order("nama_lengkap");
  if (error) {
    console.error("ambil bidan kelurahan aktif:", error.code, error.message);
    throw new Error("Gagal memuat data Bidan Kelurahan aktif.");
  }
  return (data ?? []) as BidanKelurahanAktif[];
}
