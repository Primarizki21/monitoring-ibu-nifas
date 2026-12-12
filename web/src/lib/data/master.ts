import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/server";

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
