import type { LucideIcon } from "lucide-react";

export function Bagian({ judul, ikon: Ikon, wajib, children }: { judul: string; ikon?: LucideIcon; wajib?: boolean; children: React.ReactNode }) {
  return (
    <fieldset className="panel space-y-4 rounded-[var(--radius-kaca)] p-5 sm:p-6">
      <legend className="float-left mb-2 flex w-full items-center gap-2.5 text-lg font-bold text-tinta">
        {Ikon && (
          <span className="grid size-8 place-items-center rounded-lg bg-selat-50 text-selat">
            <Ikon className="size-4.5" aria-hidden="true" />
          </span>
        )}
        {judul}
        {wajib && (
          <>
            {" "}
            <span className="text-bahaya" aria-hidden="true">*</span>
            <span className="sr-only">(wajib diisi)</span>
          </>
        )}
      </legend>
      <div className="clear-both space-y-4">{children}</div>
    </fieldset>
  );
}

export function Field({ label, hint, error, wajib, children }: { label: string; hint?: string; error?: string; wajib?: boolean; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-semibold text-tinta">
      {label}
      {wajib && (
        <>
          {" "}
          <span className="text-bahaya" aria-hidden="true">*</span>
          <span className="sr-only"> (wajib diisi)</span>
        </>
      )}
      <div className="mt-1.5">{children}</div>
      {error ? (
        <span className="mt-1.5 block font-medium text-bahaya">{error}</span>
      ) : (
        hint && <span className="mt-1.5 block font-normal text-tinta-redup">{hint}</span>
      )}
    </label>
  );
}
