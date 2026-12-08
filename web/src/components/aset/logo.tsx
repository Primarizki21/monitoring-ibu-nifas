import Image from "next/image";

// Logo SI-NIFA: ibu menggendong bayi.

export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <Image
      src="/brand/logo-si-nifa.webp"
      alt=""
      width={200}
      height={200}
      aria-hidden="true"
      className={`shrink-0 rounded-[29%] object-cover ${className}`}
    />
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
