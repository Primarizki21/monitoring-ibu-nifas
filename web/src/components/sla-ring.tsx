// Cincin SLA 2x24 jam: busur menyusut seiring waktu menuju batas kunjungan.
// Waktu "sekarang" dihitung saat render, jadi server & browser bisa beda sedikit: suppressHydrationWarning.

const SLA_JAM = 48;

// teks: ringkas untuk di dalam cincin; panjang: kalimat untuk di samping cincin.
type Keadaan = { sisaJam: number; warna: string; teksWarna?: string; teks: string; panjang: string; sub: string; porsi: number };

function hitung(waktuKrs: string, deadline: string, statusKunjungan: string, durasiJam?: number | null): Keadaan {
  if (statusKunjungan === "VISITED_ON_TIME" || statusKunjungan === "VISITED_LATE") {
    const jam = Number(durasiJam ?? 0);
    const tepat = statusKunjungan === "VISITED_ON_TIME";
    return {
      sisaJam: 0,
      warna: tepat ? "#1d7a4c" : "#e8952b",
      teksWarna: tepat ? "#1d7a4c" : "#8a520a",
      teks: `${Math.round(jam)} j`,
      panjang: `Dikunjungi jam ke-${Math.round(jam)}`,
      sub: "dikunjungi",
      porsi: Math.min(jam / SLA_JAM, 1),
    };
  }
  const sisa = (new Date(deadline).getTime() - Date.now()) / 3_600_000;
  if (sisa <= 0) {
    const lewat = (Date.now() - new Date(deadline).getTime()) / 3_600_000;
    // lewat lebih dari sehari dibaca dalam hari: "+347 j" sulit dicerna
    const hari = lewat >= 24;
    const n = hari ? Math.floor(lewat / 24) : Math.max(1, Math.round(lewat));
    return {
      sisaJam: 0,
      warna: "#c42b3c",
      teks: hari ? `+${n} hr` : `+${n} j`,
      panjang: `Lewat ${n} ${hari ? "hari" : "jam"}`,
      sub: "terlewat",
      porsi: 1,
    };
  }
  const total = (new Date(deadline).getTime() - new Date(waktuKrs).getTime()) / 3_600_000 || SLA_JAM;
  return {
    sisaJam: sisa,
    warna: sisa <= 6 ? "#c42b3c" : sisa <= 24 ? "#e8952b" : "#0a6b5d",
    // amber gagal kontras sebagai teks, jadi angka memakai versi tuanya
    teksWarna: sisa > 6 && sisa <= 24 ? "#8a520a" : undefined,
    teks: sisa < 1 ? `${Math.max(1, Math.round(sisa * 60))} m` : `${Math.floor(sisa)} j`,
    panjang: sisa < 1 ? `${Math.max(1, Math.round(sisa * 60))} menit lagi` : `${Math.floor(sisa)} jam lagi`,
    sub: "tersisa",
    porsi: sisa / total,
  };
}

export function SlaRing({
  waktuKrs,
  deadline,
  statusKunjungan,
  durasiJam,
  ukuran = "besar",
}: {
  waktuKrs: string;
  deadline: string;
  statusKunjungan: string;
  durasiJam?: number | null;
  ukuran?: "besar" | "sedang" | "kecil";
}) {
  const k = hitung(waktuKrs, deadline, statusKunjungan, durasiJam);
  const r = 42;
  const keliling = 2 * Math.PI * r;
  const label =
    k.sub === "tersisa" ? `Batas kunjungan ${k.panjang}` : k.sub === "terlewat" ? `Batas kunjungan ${k.panjang.toLowerCase()}` : `${k.panjang} setelah pulang`;

  const cincin = (
    <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
      <circle cx="50" cy="50" r={r} fill="none" stroke="#0e2a2f" strokeOpacity=".1" strokeWidth={ukuran === "besar" ? 9 : 12} />
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        stroke={k.warna}
        strokeWidth={ukuran === "besar" ? 9 : 12}
        strokeLinecap="round"
        strokeDasharray={keliling}
        strokeDashoffset={keliling * (1 - Math.max(k.porsi, 0.02))}
        className="motion-safe:animate-[isi-cincin_900ms_ease-out]"
        suppressHydrationWarning
        style={{ ["--keliling" as string]: keliling }}
      />
    </svg>
  );

  // Baris antrean: cincin polos + kalimat di sampingnya, lebar tetap agar kolom nama sejajar.
  if (ukuran === "sedang") {
    return (
      <span className="flex w-[9.5rem] shrink-0 items-center gap-3" title={label} suppressHydrationWarning>
        <span className="size-9 shrink-0">{cincin}</span>
        <span className="text-sm font-semibold leading-tight" style={{ color: k.teksWarna ?? k.warna }} suppressHydrationWarning>
          {k.panjang}
        </span>
      </span>
    );
  }

  if (ukuran === "kecil") {
    return (
      <span className="inline-flex items-center gap-2" title={label} suppressHydrationWarning>
        <span className="size-6 shrink-0">{cincin}</span>
        <span className="text-xs font-semibold tabular-nums" style={{ color: k.teksWarna ?? k.warna }} suppressHydrationWarning>
          {k.teks}
          <span className="sr-only"> {k.sub}</span>
        </span>
      </span>
    );
  }

  return (
    <div className="relative size-28 shrink-0" role="img" aria-label={label}>
      {cincin}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold leading-none tabular-nums" style={{ color: k.teksWarna ?? k.warna }} suppressHydrationWarning>
          {k.teks}
        </span>
        <span className="mt-1 text-[11px] font-medium text-tinta-redup">{k.sub}</span>
      </div>
    </div>
  );
}
