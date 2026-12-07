// Logo SI-NIFA: ibu menggendong bayi di dalam busur jam; busur amber = batas kunjungan 48 jam.

export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect width="48" height="48" rx="14" fill="#0a6b5d" />
      <circle cx="24" cy="24" r="16" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="3.5" />
      <path d="M24 8 A16 16 0 1 1 10.14 16" fill="none" stroke="#e8952b" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="21" cy="18.5" r="3.8" fill="#fff" />
      <path d="M13.8 31.6c2-6.6 9-8.8 16-6 3 1.2 4.3 4 3 6.1-5.5-3.1-12.4-3-19 0z" fill="#fff" />
      <circle cx="28" cy="25.4" r="2.8" fill="#fbe6e8" stroke="#0a6b5d" strokeWidth="1.2" />
    </svg>
  );
}

export function Logo({ terang = false, ringkas = false }: { terang?: boolean; ringkas?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5" translate="no">
      <LogoMark />
      <span className="leading-none">
        <span className={`block text-[1.05rem] font-extrabold tracking-tight ${terang ? "text-white" : "text-tinta"}`}>SI-NIFA</span>
        {!ringkas && (
          <span className={`mt-0.5 block text-[11px] font-medium ${terang ? "text-white/70" : "text-tinta-redup"}`}>Monitoring Nifas Surabaya</span>
        )}
      </span>
    </span>
  );
}
