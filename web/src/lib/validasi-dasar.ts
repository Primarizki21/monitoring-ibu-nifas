// Konstanta dan helper tanpa dependensi, aman diimpor komponen klien.
export const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Tanggal hari ini menurut WIB (YYYY-MM-DD), dipakai klien & server.
export const hariIniWib = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

// Kunjungan yang tidak bertemu ibu: hanya catatan, tidak menutup tugas kunjungan.
export const ALASAN_GAGAL = {
  TIDAK_DI_RUMAH: "Ibu tidak ada di rumah",
  ALAMAT_TIDAK_DITEMUKAN: "Alamat tidak ditemukan",
  PINDAH_ALAMAT: "Ibu sudah pindah alamat",
  LAINNYA: "Alasan lain",
} as const;
export type AlasanGagal = keyof typeof ALASAN_GAGAL;
