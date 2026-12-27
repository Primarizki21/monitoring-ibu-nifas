// Normalisasi input pencarian bersama untuk klien dan query server.
export function rapikanCari(nilai: string) {
  return nilai.trim().slice(0, 100).replace(/["\\]/g, "");
}
