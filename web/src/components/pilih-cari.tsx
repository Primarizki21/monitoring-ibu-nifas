"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export type OpsiPilih = { value: string; label: string; hint?: string };

// Pilihan searchable: ketik untuk menyaring, klik/Enter untuk memilih.
// Tiga mode pakai: RHF (value+onChange), native form (name -> hidden input),
// controlled URL (value+onChange). Mengetik ulang membatalkan pilihan lama
// agar ID yang terkirim selalu cocok dengan teks yang terlihat.
export function PilihCari({
  options,
  value,
  defaultValue,
  onChange,
  name,
  placeholder = "Pilih…",
  kosongLabel,
  allowEmpty = false,
  className = "input w-full",
  disabled = false,
  panelStatis = false,
  ariaLabel,
}: {
  options: OpsiPilih[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  placeholder?: string;
  kosongLabel?: string;
  allowEmpty?: boolean;
  className?: string;
  disabled?: boolean;
  // Daftar mengalir di dokumen (bukan melayang) — untuk sel tabel & kontainer overflow-hidden.
  panelStatis?: boolean;
  ariaLabel?: string;
}) {
  const [internal, setInternal] = useState(defaultValue ?? "");
  const dipilih = value !== undefined ? value : internal;
  const labelDipilih = options.find((o) => o.value === dipilih)?.label ?? "";
  const [kueri, setKueri] = useState("");
  const [buka, setBuka] = useState(false);
  const [aktif, setAktif] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId().replace(/:/g, "");

  // FormTersimpan memulihkan pilihan dari submit yang gagal lewat event yang
  // membubbling dari hidden input di form asal, didengar hanya di kontainer ini
  // agar PilihCari lain bernama sama di halaman yang sama tidak ikut berubah.
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (value === undefined) return;
    if (inputRef.current === document.activeElement) return;
    const opsi = options.find((o) => o.value === value);
    setInternal(value);
    setKueri(opsi?.label ?? "");
  }, [value, options]);
  useEffect(() => {
    if (!name) return;
    function pulihkan(e: Event) {
      const detail = (e as CustomEvent<{ nama: string; nilai: string }>).detail;
      if (detail.nama !== name) return;
      if (detail.nilai === "") {
        setInternal("");
        onChange?.("");
        setKueri("");
        return;
      }
      const opsi = options.find((o) => o.value === detail.nilai);
      if (!opsi) return;
      setInternal(opsi.value);
      onChange?.(opsi.value);
      setKueri(opsi.label);
    }
    const node = containerRef.current;
    node?.addEventListener("sinifa:pilih-terpulihkan", pulihkan);
    return () => node?.removeEventListener("sinifa:pilih-terpulihkan", pulihkan);
  }, [name, options, onChange]);

  // Kueri yang sama dengan label terpilih (saat panel baru dibuka) berarti tampilkan semua.
  const kata = kueri.trim().toLowerCase();
  const efektif = kata && kata !== labelDipilih.toLowerCase() ? kata : "";
  const hasil = useMemo(
    () =>
      efektif
        ? options.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(efektif))
        : options,
    [options, efektif],
  );
  const daftar: OpsiPilih[] =
    allowEmpty && !efektif ? [{ value: "", label: kosongLabel ?? "—" }, ...hasil] : hasil;

  function pilih(v: string, label: string) {
    setInternal(v);
    onChange?.(v);
    setKueri(label);
    setBuka(false);
  }

  function tutup() {
    setBuka(false);
    setKueri(labelDipilih);
  }

  return (
    <div
      ref={containerRef}
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) tutup();
      }}
    >
      {name && <input type="hidden" name={name} value={dipilih} />}
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={buka}
          aria-controls={listId}
          aria-activedescendant={buka && daftar[aktif] ? `${listId}-opt-${aktif}` : undefined}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={buka ? kueri : labelDipilih || kueri}
          className={className}
          onFocus={() => {
            if (disabled) return;
            setKueri(labelDipilih);
            setAktif(0);
            setBuka(true);
            inputRef.current?.select();
          }}
          onChange={(e) => {
            const t = e.target.value;
            setKueri(t);
            setAktif(0);
            setBuka(true);
            if (t !== labelDipilih && dipilih) {
              setInternal("");
              onChange?.("");
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setBuka(true);
              setAktif((i) =>
                e.key === "ArrowDown" ? Math.min(i + 1, daftar.length - 1) : Math.max(i - 1, 0),
              );
            } else if (e.key === "Enter" && buka && daftar[aktif]) {
              e.preventDefault();
              pilih(daftar[aktif].value, daftar[aktif].label);
            } else if (e.key === "Escape" && buka) {
              e.preventDefault();
              e.stopPropagation();
              tutup();
            }
          }}
        />
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-tinta-redup"
          aria-hidden="true"
        />
      </div>
      {buka && !disabled && (
        <div
          id={listId}
          role="listbox"
          className={
            panelStatis
              ? "mt-1 max-h-60 overflow-auto rounded-xl border border-garis bg-white shadow-xl"
              : "absolute z-30 mt-1 max-h-60 w-full min-w-56 overflow-auto rounded-xl border border-garis bg-white shadow-xl"
          }
        >
          {daftar.length ? (
            daftar.map((o, i) => (
              <button
                key={o.value || "__kosong"}
                id={`${listId}-opt-${i}`}
                type="button"
                role="option"
                aria-selected={o.value === dipilih}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pilih(o.value, o.label);
                }}
                onMouseEnter={() => setAktif(i)}
                className={`block min-h-11 w-full px-3 py-2 text-left text-sm ${i === aktif ? "bg-selat-50" : ""} ${o.value === dipilih ? "font-semibold" : ""}`}
              >
                {o.label}
                {o.hint && <span className="block text-xs font-normal text-tinta-redup">{o.hint}</span>}
              </button>
            ))
          ) : (
            <p className="px-3 py-2.5 text-sm text-tinta-redup">Tidak ada yang cocok</p>
          )}
        </div>
      )}
    </div>
  );
}
