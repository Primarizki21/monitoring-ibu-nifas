import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { peranBerakses } from "@/lib/data/kunjungan";
import { asalSah, galat } from "@/lib/http";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { tidakBertemuSchema } from "@/lib/validasi";

// Mencatat kunjungan yang tidak bertemu ibu. Tugas kunjungan tetap terbuka dan SLA tidak berubah.
export async function POST(req: NextRequest) {
  if (!asalSah(req)) return galat(403, "forbidden", "Permintaan ditolak.");
  const parsed = tidakBertemuSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return galat(422, "validation_error", "Data tidak valid.", { errors: z.flattenError(parsed.error).fieldErrors });
  }
  const { token_kunjungan, alasan, catatan } = parsed.data;
  const db = createAdminClient();

  const { data: d } = await db
    .from("tr_discharge")
    .select("id, status_kunjungan, token_expires_at")
    .eq("token_kunjungan", token_kunjungan)
    .is("dihapus_pada", null)
    .maybeSingle();
  if (!d) return galat(404, "not_found", "Tautan kunjungan tidak ditemukan.");

  const peran = await peranBerakses(token_kunjungan);
  if (new Date(d.token_expires_at) < new Date() && peran !== "BIDAN_KELURAHAN") {
    return galat(410, "gone", "Tautan kunjungan sudah kadaluarsa (lebih dari 7 hari). Masuk sebagai bidan kelurahan untuk tetap mencatat.");
  }
  if (!["PENDING", "NOT_VISITED"].includes(d.status_kunjungan)) {
    return galat(409, "conflict", "Laporan kunjungan untuk ibu ini sudah dikirim, jadi catatan tidak diperlukan lagi.");
  }

  const pelapor = peran ? (await (await createClient()).auth.getUser()).data.user?.id : undefined;
  const { error } = await db.from("tr_kunjungan_gagal").insert({ discharge_id: d.id, alasan, catatan: catatan || null, pelapor_id: pelapor ?? null });
  if (error) {
    console.error("insert tr_kunjungan_gagal", error.message);
    return galat(500, "internal_error", "Catatan gagal disimpan. Coba lagi.");
  }
  return NextResponse.json({ success: true, message: "Catatan tersimpan." }, { status: 201, headers: { "cache-control": "no-store" } });
}
