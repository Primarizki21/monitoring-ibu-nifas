// Skema warna badge PRD 8.3. Label teks selalu ada, jadi status tidak bergantung pada warna saja.
const WARNA = {
  hijau: "bg-aman-50 text-aman ring-aman/25 [--titik:var(--color-aman)]",
  kuning: "bg-waspada-50 text-waspada ring-waspada/30 [--titik:var(--color-kunyit)]",
  merah: "bg-bahaya-50 text-bahaya ring-bahaya/25 [--titik:var(--color-bahaya)]",
  biru: "bg-info-50 text-info ring-info/25 [--titik:var(--color-info)]",
  abu: "bg-white text-tinta-redup ring-garis [--titik:#7b8c91]",
} as const;

const STATUS: Record<string, { label: string; warna: keyof typeof WARNA }> = {
  SEHAT: { label: "Sehat", warna: "hijau" },
  KOMPLIKASI: { label: "Komplikasi", warna: "kuning" },
  TANDA_BAHAYA: { label: "Tanda bahaya", warna: "merah" },
  DIRAWAT_KEMBALI: { label: "Dirawat kembali", warna: "biru" },
  MENINGGAL: { label: "Meninggal", warna: "abu" },
  PENDING: { label: "Menunggu kunjungan", warna: "abu" },
  VISITED_ON_TIME: { label: "Dikunjungi ≤ 48 jam", warna: "hijau" },
  VISITED_LATE: { label: "Dikunjungi > 48 jam", warna: "kuning" },
  NOT_VISITED: { label: "Tidak dikunjungi", warna: "merah" },
};

export function labelStatus(status: string) {
  return STATUS[status]?.label ?? status;
}

export function Badge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, warna: "abu" as const };
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${WARNA[s.warna]}`}>
      <span className={`size-1.5 rounded-full bg-[var(--titik)] ${status === "PENDING" ? "motion-safe:animate-[denyut_2s_ease-in-out_infinite]" : ""}`} aria-hidden="true" />
      {s.label}
    </span>
  );
}
