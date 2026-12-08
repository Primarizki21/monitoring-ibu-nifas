// Kerangka halaman saat data dimuat: navigasi terasa instan walau Supabase butuh ~0,4 dtk.
export function Kerangka({ blok = [24, 72, 40] }: { blok?: number[] }) {
  return (
    <div aria-busy="true" aria-label="Memuat halaman">
      <div className="h-16 border-b border-garis bg-white" />
      <div className="mx-auto max-w-7xl space-y-5 px-4 pt-8">
        <div className="h-9 w-72 max-w-full animate-pulse rounded-xl bg-garis/70" />
        {blok.map((h, i) => (
          <div key={i} className="panel animate-pulse rounded-[var(--radius-kaca)]" style={{ height: `${h * 4}px` }} />
        ))}
      </div>
    </div>
  );
}
