import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const PER_HALAMAN = 20;

const KELAS_TOMBOL =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-garis bg-white px-3.5 text-xs font-semibold text-selat-tua transition-colors hover:bg-selat-50 disabled:cursor-not-allowed disabled:opacity-45";

export function Pagination({
  halaman,
  total,
  perHalaman = PER_HALAMAN,
  onHalaman,
  hrefHalaman,
  className = "pt-4",
}: {
  halaman: number;
  total: number;
  perHalaman?: number;
  onHalaman?: (halaman: number) => void;
  hrefHalaman?: (halaman: number) => string;
  className?: string;
}) {
  const totalHalaman = Math.max(1, Math.ceil(total / perHalaman));
  const aman = Math.min(Math.max(1, halaman), totalHalaman);
  const mulai = total === 0 ? 0 : (aman - 1) * perHalaman + 1;
  const akhir = Math.min(total, aman * perHalaman);
  const bisaKembali = aman > 1;
  const bisaMaju = aman < totalHalaman;

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 ${className}`.trim()}>
      <p className="text-xs text-tinta-redup">
        {mulai}–{akhir} dari {total}
      </p>
      <div className="flex items-center gap-2">
        {hrefHalaman ? (
          bisaKembali ? (
            <Link href={hrefHalaman(aman - 1)} className={KELAS_TOMBOL}>
              <ChevronLeft className="size-4" aria-hidden="true" />
              Sebelumnya
            </Link>
          ) : (
            <span className={`${KELAS_TOMBOL} opacity-45`} aria-disabled="true">
              <ChevronLeft className="size-4" aria-hidden="true" />
              Sebelumnya
            </span>
          )
        ) : (
          <button type="button" className={KELAS_TOMBOL} disabled={!bisaKembali} onClick={() => onHalaman?.(aman - 1)}>
            <ChevronLeft className="size-4" aria-hidden="true" />
            Sebelumnya
          </button>
        )}
        {hrefHalaman ? (
          bisaMaju ? (
            <Link href={hrefHalaman(aman + 1)} className={KELAS_TOMBOL}>
              Berikutnya
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          ) : (
            <span className={`${KELAS_TOMBOL} opacity-45`} aria-disabled="true">
              Berikutnya
              <ChevronRight className="size-4" aria-hidden="true" />
            </span>
          )
        ) : (
          <button type="button" className={KELAS_TOMBOL} disabled={!bisaMaju} onClick={() => onHalaman?.(aman + 1)}>
            Berikutnya
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
