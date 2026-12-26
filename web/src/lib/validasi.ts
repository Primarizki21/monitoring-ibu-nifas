import { z } from "zod";

export const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

// Tanggal hari ini menurut WIB (YYYY-MM-DD), dipakai klien & server.
export const hariIniWib = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Rentang filter dashboard: tanggal WIB, maksimal 366 hari agar RPC tetap ringan.
export const filterTanggalSchema = z
  .object({ mulai: z.string().regex(TANGGAL), selesai: z.string().regex(TANGGAL) })
  .refine((f) => f.mulai <= f.selesai, { message: "Tanggal mulai harus sebelum tanggal selesai", path: ["selesai"] })
  .refine(
    (f) => Date.parse(f.selesai) - Date.parse(f.mulai) <= 366 * 86_400_000,
    { message: "Rentang maksimal 366 hari", path: ["selesai"] },
  );

// Normalisasi 08xx / 628xx / +628xx -> +628xx
export const nomorWhatsapp = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, "").replace(/^0/, "+62").replace(/^62/, "+62"))
  .pipe(z.string().regex(/^\+628[0-9]{7,11}$/, "Nomor WhatsApp harus nomor seluler Indonesia (08...)"));

export const dischargeSchema = z.object({
  nik: z.string().regex(/^[0-9]{16}$/, "NIK harus 16 digit angka"),
  nama_ibu: z.string().trim().min(2, "Wajib diisi"),
  alamat_lengkap: z.string().trim().min(5, "Isi alamat lengkap"),
  kelurahan_id: z.uuid(),
  no_whatsapp_ibu: nomorWhatsapp,
  diagnosis_sebelum_pulang: z.string().trim().min(2, "Wajib diisi"),
  diagnosis_perawatan: z.string().trim().min(2, "Wajib diisi"),
  rekomendasi_perawatan_rumah: z.string().trim().min(2, "Wajib diisi"),
  jadwal_kunjungan_ulang: z.iso.date(),
  faskes_kunjungan_ulang: z.enum(["RS", "PUSKESMAS"]),
  is_readmission: z.boolean().default(false),
  // Hanya dipakai bila penginput Bidan Koordinator; Bidan RS selalu dari RS-nya sendiri.
  // asal_faskes PUSKESMAS = Puskesmas Bikor sendiri (default); RS = rs_asal_id wajib.
  asal_faskes: z.enum(["RS", "PUSKESMAS"]).optional(),
  rs_asal_id: z.uuid("Pilih rumah sakit asal").optional(),
  rs_kunjungan_ulang_id: z.uuid("Pilih rumah sakit tujuan kontrol").optional(),
});

// Koreksi data ibu/KRS oleh admin wilayah; alasan wajib dicatat di audit.
export const ubahDataIbuSchema = z.object({
  nama_ibu: z.string().trim().min(2, "Wajib diisi"),
  nik: z.string().regex(/^[0-9]{16}$/, "NIK harus 16 digit angka"),
  no_whatsapp_ibu: nomorWhatsapp,
  alamat_lengkap: z.string().trim().min(5, "Isi alamat lengkap"),
  kelurahan_id: z.uuid(),
  jadwal_kunjungan_ulang: z.iso.date(),
  faskes_kunjungan_ulang: z.enum(["RS", "PUSKESMAS"]),
  diagnosis_sebelum_pulang: z.string().trim().min(2, "Wajib diisi").optional(),
  diagnosis_perawatan: z.string().trim().min(2, "Wajib diisi").optional(),
  rekomendasi_perawatan_rumah: z.string().trim().min(2, "Wajib diisi").optional(),
  alasan: z.string().trim().min(5, "Alasan wajib diisi (minimal 5 huruf)"),
});

export const kunjunganSchema = z.object({
  token_kunjungan: z.string().length(64),
  suhu_tubuh: z.number({ error: "Isi suhu tubuh" }).min(30, "Suhu tidak wajar").max(45, "Suhu tidak wajar"),
  perdarahan_abnormal: z.boolean(),
  nyeri_perut_hebat: z.boolean(),
  luka_berbau_infeksi: z.boolean(),
  pusing_muntah_lemas: z.boolean(),
  status_hasil: z.enum(["BAIK", "ADA_MASALAH"], { error: "Pilih hasil kunjungan" }),
  hasil_anamnesis: z.string().trim().min(1, "Wajib diisi").max(1000, "Maksimal 1000 karakter"),
  hasil_pemeriksaan: z.string().trim().min(1, "Wajib diisi").max(1000, "Maksimal 1000 karakter"),
  tata_laksana: z.string().trim().min(1, "Wajib diisi").max(1000, "Maksimal 1000 karakter"),
  catatan_kebidanan: z.string().trim().max(1000, "Maksimal 1000 karakter").optional(),
  konfirmasi_jadwal_kontrol: z.iso
    .date({ error: "Pilih tanggal" })
    .refine((t) => t >= hariIniWib(), "Jadwal kontrol tidak boleh tanggal yang sudah lewat"),
});

// Kunjungan yang tidak bertemu ibu: hanya catatan, tidak menutup tugas kunjungan.
export const ALASAN_GAGAL = {
  TIDAK_DI_RUMAH: "Ibu tidak ada di rumah",
  ALAMAT_TIDAK_DITEMUKAN: "Alamat tidak ditemukan",
  PINDAH_ALAMAT: "Ibu sudah pindah alamat",
  LAINNYA: "Alasan lain",
} as const;
export type AlasanGagal = keyof typeof ALASAN_GAGAL;

export const tidakBertemuSchema = z
  .object({
    token_kunjungan: z.string().regex(/^[0-9a-f]{64}$/),
    alasan: z.enum(Object.keys(ALASAN_GAGAL) as [AlasanGagal, ...AlasanGagal[]], { error: "Pilih salah satu" }),
    catatan: z.string().trim().max(500, "Maksimal 500 karakter").optional(),
  })
  .refine((v) => v.alasan !== "LAINNYA" || (v.catatan?.length ?? 0) >= 5, { path: ["catatan"], message: "Jelaskan alasannya, minimal 5 huruf" });

// Form admin Dinkes. Semua field faskes opsional di level skema; aturan role
// ditegakkan di superRefine agar payload tidak bergantung pada UI.
export const rolePenggunaSchema = z.enum(["SUPERADMIN_DINKES", "KEPALA_PUSKESMAS", "BIDAN_KELURAHAN", "BIDAN_RS", "BIDAN_KOORDINATOR"]);

export const adminPuskesmasSchema = z.object({
  nama_puskesmas: z.string().trim().min(2, "Nama Puskesmas wajib diisi"),
  kecamatan: z.string().trim().min(2, "Kecamatan wajib diisi"),
  no_telp_operasional: z.string().trim().max(20, "Nomor telepon maksimal 20 karakter").optional(),
});

export const adminRsSchema = z.object({
  nama_rs: z.string().trim().min(2, "Nama RS wajib diisi"),
  tipe_rs: z.string().trim().max(10, "Tipe RS maksimal 10 karakter").optional(),
  kecamatan: z.string().trim().max(50, "Kecamatan maksimal 50 karakter").optional(),
  alamat_rs: z.string().trim().max(500, "Alamat maksimal 500 karakter").optional(),
});

export const adminKelurahanSchema = z.object({
  puskesmas_id: z.uuid("Pilih Puskesmas"),
  nama_kelurahan: z.string().trim().min(2, "Nama kelurahan wajib diisi"),
  kecamatan: z.string().trim().min(2, "Kecamatan wajib diisi"),
});

const adminAkunDasar = z.object({
  nama_lengkap: z.string().trim().min(2, "Nama wajib diisi"),
  no_whatsapp: nomorWhatsapp,
  role: rolePenggunaSchema,
  puskesmas_id: z.uuid().optional(),
  rumah_sakit_id: z.uuid().optional(),
  kelurahan_id: z.uuid().optional(),
});

function aturanFaskes(v: z.infer<typeof adminAkunDasar>, ctx: z.RefinementCtx) {
  if (v.role === "KEPALA_PUSKESMAS" && !v.puskesmas_id) {
    ctx.addIssue({ code: "custom", path: ["puskesmas_id"], message: "Pilih Puskesmas untuk Kepala Puskesmas" });
  }
  if (v.role === "BIDAN_KOORDINATOR" && !v.puskesmas_id) {
    ctx.addIssue({ code: "custom", path: ["puskesmas_id"], message: "Pilih Puskesmas untuk Bidan Koordinator" });
  }
  if (v.role === "BIDAN_RS" && !v.rumah_sakit_id) {
    ctx.addIssue({ code: "custom", path: ["rumah_sakit_id"], message: "Pilih RS untuk Bidan RS" });
  }
  if (v.role === "BIDAN_KELURAHAN" && !v.kelurahan_id) {
    ctx.addIssue({ code: "custom", path: ["kelurahan_id"], message: "Pilih kelurahan untuk Bidan Kelurahan" });
  }
}

export const adminAkunSchema = adminAkunDasar
  .extend({
    email: z.string().trim().email("Email tidak valid"),
    password: z.string().refine((v) => v.trim().length >= 8, "Kata sandi minimal 8 karakter"),
  })
  .superRefine(aturanFaskes);

export const adminAkunEditSchema = adminAkunDasar
  .extend({
    email: z.string().trim().email("Email tidak valid"),
    password: z.string().refine((v) => v.trim().length >= 8, "Kata sandi minimal 8 karakter").optional().or(z.literal("")),
  })
  .superRefine(aturanFaskes);
