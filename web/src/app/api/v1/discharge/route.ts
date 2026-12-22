import { after, NextResponse, type NextRequest } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { asalSah, galat } from "@/lib/http";
import { dischargeSchema } from "@/lib/validasi";
import type { Profil } from "@/lib/auth";
import { waEduPasien } from "@/lib/wa/template";
import { antrekanPenugasan } from "@/lib/wa/penugasan";
import { prosesAntreanWa } from "@/lib/wa/worker";

// Bearer token (klien API, PRD 9.1) atau cookie sesi (form web).
async function klienPengguna(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = env();
    return createSupabaseClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false },
    });
  }
  return createClient();
}

export async function POST(req: NextRequest) {
  // Mutasi ber-cookie harus dari origin sendiri; klien Bearer dikecualikan.
  if (!asalSah(req)) return galat(403, "forbidden", "Permintaan lintas situs ditolak.");

  const parsed = dischargeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return galat(422, "validation_error", "Data tidak valid.", { errors: z.flattenError(parsed.error).fieldErrors });
  }
  const input = parsed.data;

  const supabase = await klienPengguna(req);
  // Profil & cek NIK berjalan paralel (hemat satu round-trip); hasil cek NIK baru dipakai setelah peran lolos.
  // Soft constraint NIK < 40 hari (PRD 7.3) dicek dengan service role: fungsi ini tertutup bagi pengguna.
  const [{ data: profil }, { data: sebelumnya }] = await Promise.all([
    supabase.rpc("profil_saya").maybeSingle<Profil>(),
    input.is_readmission
      ? Promise.resolve({ data: null })
      : createAdminClient().rpc("cek_krs_terakhir", { p_nik: input.nik }).maybeSingle<{ discharge_id: string; waktu_krs: string }>(),
  ]);
  if (!profil?.id) return galat(401, "unauthorized", "Sesi tidak valid. Silakan masuk kembali.");
  if (profil.role !== "BIDAN_RS" && profil.role !== "BIDAN_KOORDINATOR") {
    return galat(403, "forbidden", "Hanya Bidan RS dan Bidan Koordinator yang dapat menginput data pemulangan.");
  }
  // Bidan RS: RS-nya sendiri (tanpa isian lokasi). Bidan Koordinator: default Puskesmas-nya
  // sendiri, atau RS mana saja di Surabaya untuk ibu di kelurahan wilayah puskesmasnya.
  let rsAsal: string | null = null;
  let puskesmasAsal: string | null = null;
  if (profil.role === "BIDAN_RS") {
    rsAsal = profil.rumah_sakit_id;
    if (!rsAsal) return galat(422, "validation_error", "Data tidak valid.", { errors: { rs_asal_id: ["RS asal tidak terisi pada akun Anda"] } });
  } else if (input.asal_faskes === "RS" || (input.rs_asal_id && input.asal_faskes !== "PUSKESMAS")) {
    rsAsal = input.rs_asal_id ?? null;
    if (!rsAsal) return galat(422, "validation_error", "Data tidak valid.", { errors: { rs_asal_id: ["Pilih rumah sakit asal"] } });
  } else {
    puskesmasAsal = profil.puskesmas_id ?? null;
    if (!puskesmasAsal) return galat(422, "validation_error", "Data tidak valid.", { errors: { asal_faskes: ["Puskesmas asal tidak terisi pada akun Anda"] } });
  }
  // Kelurahan wajib dikenal (menolak ID basi dari cache master); Bikor hanya untuk wilayah puskesmasnya.
  const { data: kel } = await createAdminClient().from("m_kelurahan").select("puskesmas_id").eq("id", input.kelurahan_id).eq("aktif", true).maybeSingle();
  if (!kel) {
    return galat(422, "validation_error", "Kelurahan tidak dikenal. Muat ulang halaman lalu coba lagi.", { errors: { kelurahan_id: ["Muat ulang halaman lalu coba lagi"] } });
  }
  if (profil.role === "BIDAN_KOORDINATOR" && (!profil.puskesmas_id || kel.puskesmas_id !== profil.puskesmas_id)) {
    return galat(403, "forbidden", "Bidan Koordinator hanya dapat menginput ibu di wilayah puskesmasnya.");
  }

  if (sebelumnya) {
    return galat(409, "conflict", "Pasien dengan NIK ini baru saja dipulangkan.", {
      // Kode domain dipertahankan di level atas untuk dialog readmission di formulir KRS.
      code: "KEMUNGKINAN_READMISSION",
      data: { waktu_krs_sebelumnya: sebelumnya.waktu_krs },
    });
  }
  const rsKontrol = input.faskes_kunjungan_ulang === "RS" ? (input.rs_kunjungan_ulang_id ?? rsAsal) : null;
  if (input.faskes_kunjungan_ulang === "RS" && !rsKontrol) {
    return galat(422, "validation_error", "Data tidak valid.", { errors: { rs_kunjungan_ulang_id: ["Pilih rumah sakit tujuan kontrol"] } });
  }
  const dataInput = { ...input };
  delete dataInput.asal_faskes;

  const { data: discharge, error } = await supabase
    .from("tr_discharge")
    .insert({ ...dataInput, rs_asal_id: rsAsal, puskesmas_asal_id: puskesmasAsal, rs_kunjungan_ulang_id: rsKontrol, bidan_rs_id: profil.id })
    .select("id, token_kunjungan, deadline_sla, waktu_krs, puskesmas_id, bidan_kelurahan_id")
    .single();
  if (error || !discharge) {
    console.error("insert tr_discharge", error);
    if (error?.code === "23503") {
      return galat(422, "validation_error", "Data wilayah (kelurahan/RS) tidak dikenal. Muat ulang halaman lalu coba lagi.", { errors: { kelurahan_id: ["Muat ulang halaman lalu coba lagi"] } });
    }
    return galat(500, "internal_error", "Gagal menyimpan data pemulangan.");
  }

  // Antre & kirim WA setelah respons dikembalikan (target < 1 menit, PRD 1.4); cron menjadi cadangan.
  after(async () => {
    try {
      await antrekanPenugasan(createAdminClient(), {
        id: discharge.id,
        token_kunjungan: discharge.token_kunjungan,
        deadline_sla: discharge.deadline_sla,
        puskesmas_id: discharge.puskesmas_id,
        bidan_kelurahan_id: discharge.bidan_kelurahan_id,
        rs_asal_id: rsAsal,
        puskesmas_asal_id: puskesmasAsal,
        rs_kunjungan_ulang_id: rsKontrol,
        nama_ibu: input.nama_ibu,
        nik: input.nik,
        alamat_lengkap: input.alamat_lengkap,
        no_whatsapp_ibu: input.no_whatsapp_ibu,
        diagnosis_sebelum_pulang: input.diagnosis_sebelum_pulang,
        diagnosis_perawatan: input.diagnosis_perawatan,
        rekomendasi_perawatan_rumah: input.rekomendasi_perawatan_rumah,
        jadwal_kunjungan_ulang: input.jadwal_kunjungan_ulang,
        faskes_kunjungan_ulang: input.faskes_kunjungan_ulang,
      });
      await antrekanEdukasi(discharge, input, rsKontrol);
      await prosesAntreanWa();
    } catch (e) {
      console.error("antrean/worker WA", e);
    }
  });

  // Pesan harus sesuai kenyataan: siapa yang benar-benar akan menerima tugas.
  const { count: jumlahKapusBikor } = discharge.bidan_kelurahan_id
    ? { count: null }
    : await createAdminClient()
        .from("users")
        .select("id", { count: "exact", head: true })
        .in("role", ["KEPALA_PUSKESMAS", "BIDAN_KOORDINATOR"])
        .eq("puskesmas_id", discharge.puskesmas_id)
        .eq("is_active", true);

  return NextResponse.json(
    {
      success: true,
      message: discharge.bidan_kelurahan_id
        ? "Data pemulangan ibu nifas berhasil disimpan. Tugas kunjungan sedang dikirim ke Bidan Kelurahan lewat WhatsApp."
        : jumlahKapusBikor
        ? "Data pemulangan tersimpan, tetapi puskesmas wilayah ini belum punya Bidan Kelurahan aktif. Kepala Puskesmas dan Bidan Koordinator sedang diberi tahu lewat WhatsApp."
        : "Data pemulangan tersimpan, tetapi puskesmas wilayah ini belum punya Bidan Kelurahan maupun Kepala Puskesmas aktif. Segera hubungi admin Dinas Kesehatan agar ibu ini ditugaskan.",
      data: {
        discharge_id: discharge.id,
        deadline_sla: discharge.deadline_sla,
        waktu_krs: discharge.waktu_krs,
        token_kunjungan: discharge.token_kunjungan,
      },
    },
    { status: 201 },
  );
}

type DischargeBaru = {
  id: string;
  token_kunjungan: string;
  deadline_sla: string;
  waktu_krs: string;
  puskesmas_id: string;
  bidan_kelurahan_id: string | null;
};

// Masukkan WA-EDU-PASIEN ke antrean log_notifikasi_wa; penugasan WA-ASSIGN-01 oleh antrekanPenugasan.
async function antrekanEdukasi(d: DischargeBaru, input: z.output<typeof dischargeSchema>, rsKontrolId: string | null) {
  const admin = createAdminClient();
  const [{ data: puskesmas }, { data: rs }, { data: bidan }] = await Promise.all([
    admin.from("m_puskesmas").select("nama_puskesmas, no_telp_operasional").eq("id", d.puskesmas_id).single(),
    rsKontrolId
      ? admin.from("m_rumah_sakit").select("nama_rs").eq("id", rsKontrolId).maybeSingle()
      : Promise.resolve({ data: null }),
    d.bidan_kelurahan_id
      ? admin
          .from("users")
          .select("nama_lengkap, no_whatsapp")
          .eq("id", d.bidan_kelurahan_id)
          .eq("is_active", true)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const faskesTujuan = input.faskes_kunjungan_ulang === "RS" ? rs?.nama_rs : puskesmas?.nama_puskesmas;
  const pesanEdu = waEduPasien({
    nama_ibu: input.nama_ibu,
    faskes_tujuan: faskesTujuan ?? "-",
    jadwal_kunjungan_ulang: input.jadwal_kunjungan_ulang,
    nama_bidan: bidan?.nama_lengkap ?? `di ${puskesmas?.nama_puskesmas ?? "Puskesmas"}`,
    // Tanpa bidan: nomor operasional Puskesmas, bukan nomor pribadi Kepala Puskesmas.
    no_whatsapp_bidan: bidan?.no_whatsapp ?? puskesmas?.no_telp_operasional ?? "-",
  });
  const { error } = await admin.from("log_notifikasi_wa").insert({
    discharge_id: d.id,
    nomor_tujuan: input.no_whatsapp_ibu,
    peran_penerima: "IBU_NIFAS",
    template_id: "WA-EDU-PASIEN",
    prioritas: "NORMAL",
    pesan_terkirim: pesanEdu.teks,
    parameter_template: JSON.stringify(pesanEdu.parameter),
    next_retry_at: new Date().toISOString(),
  });
  if (error) throw error;
}
