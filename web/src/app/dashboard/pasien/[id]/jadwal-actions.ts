"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { dekripsi } from "@/lib/kripto";
import { TANGGAL, UUID } from "@/lib/validasi-dasar";
import { antrekanWaJadwalKontrol } from "@/lib/wa/jadwal";
import { prosesAntreanWa } from "@/lib/wa/worker";

export async function simpanJadwalKontrolAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  if (!UUID.test(id)) redirect("/dashboard");
  const db = await createClient();
  const { data: profil } = await db.rpc("profil_saya").maybeSingle<{ id: string }>();
  if (!profil?.id) redirect("/login");

  const tujuan = (pesan: string) => `/dashboard/pasien/${id}?pesan=${pesan}`;

  if (formData.get("tanpa_jadwal") === "1") {
    const { error } = await db.rpc("tutup_jadwal_kontrol", { p_discharge_id: id });
    revalidatePath(`/dashboard/pasien/${id}`);
    revalidatePath("/dashboard");
    redirect(tujuan(error ? "jadwal-gagal" : "jadwal-tutup-ok"));
  }

  const mode = formData.get("mode") === "koreksi" ? "koreksi" : "catat";
  const tanggal = String(formData.get("tanggal") || "");
  const faskes = String(formData.get("faskes") || "");
  const alasan = String(formData.get("alasan") || "").trim();
  const [jenis, faskesId] = faskes.split(":");
  if (!TANGGAL.test(tanggal) || (jenis !== "RS" && jenis !== "PUSKESMAS") || !UUID.test(faskesId ?? "")) {
    redirect(tujuan("jadwal-gagal"));
  }
  if (mode === "koreksi" && alasan.length < 5) redirect(tujuan("jadwal-gagal"));

  const { data: hasil, error } = await db.rpc("simpan_jadwal_kontrol", {
    p_discharge_id: id,
    p_tanggal: tanggal,
    p_faskes_rs: jenis === "RS" ? faskesId : null,
    p_faskes_puskesmas: jenis === "PUSKESMAS" ? faskesId : null,
    p_alasan_koreksi: mode === "koreksi" ? alasan : null,
  });
  if (error || !hasil) redirect(tujuan("jadwal-gagal"));

  after(async () => {
    try {
      const admin = createAdminClient();
      const { data: pasien } = await admin
        .from("tr_discharge")
        .select("nama_ibu, no_whatsapp_ibu, puskesmas_id, bidan_kelurahan_id")
        .eq("id", id)
        .single();
      if (!pasien) return;
      const waIbu = await dekripsi(admin, pasien.no_whatsapp_ibu);
      await antrekanWaJadwalKontrol(admin, {
        discharge_id: id,
        nama_ibu: pasien.nama_ibu,
        no_whatsapp_ibu: waIbu,
        puskesmas_id: pasien.puskesmas_id,
        bidan_kelurahan_id: pasien.bidan_kelurahan_id,
        tanggal,
        faskes_jenis: jenis,
        faskes_id: faskesId,
      });
      await prosesAntreanWa();
    } catch (e) {
      console.error("WA jadwal kontrol", e);
    }
  });

  revalidatePath(`/dashboard/pasien/${id}`);
  revalidatePath("/dashboard");
  redirect(tujuan(mode === "koreksi" ? "jadwal-koreksi-ok" : "jadwal-ok"));
}
