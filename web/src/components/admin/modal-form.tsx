"use client";

import { useActionState, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { X } from "lucide-react";

export type ActionState = { ok?: boolean; error?: string; pesan?: string };

function serialisasi(form: HTMLFormElement) {
  const data = new FormData(form);
  const isian = [...data.entries()]
    .map(([k, v]) => `${k}=${typeof v === "string" ? v : v.name}`)
    .sort()
    .join("&");
  const kueri = [...form.querySelectorAll<HTMLInputElement>('input[role="combobox"]')]
    .map((el, i) => `__combo${i}=${el.value}`)
    .join("&");
  return `${isian}&${kueri}`;
}

function pulihkanIsian(form: HTMLFormElement, data: FormData) {
  for (const [nama, nilai] of data.entries()) {
    if (typeof nilai !== "string") continue;
    form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`[name="${CSS.escape(nama)}"]`).forEach((el) => {
      if (el instanceof HTMLInputElement && (el.type === "password" || el.hasAttribute("data-sandi") || el.autocomplete.includes("password"))) return;
      el.value = nilai;
      if (el instanceof HTMLInputElement && el.type === "hidden") {
        el.dispatchEvent(new CustomEvent("sinifa:pilih-terpulihkan", { bubbles: true, detail: { nama, nilai } }));
      }
    });
  }
}

export function ModalForm({
  judul,
  subjudul,
  action,
  onClose,
  onSuccess,
  children,
  labelSimpan = "Simpan",
}: {
  judul: string;
  subjudul?: string;
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  onClose: () => void;
  onSuccess?: (state: ActionState) => void;
  children: ReactNode;
  labelSimpan?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [konfirmasi, setKonfirmasi] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const wadahRef = useRef<HTMLDivElement>(null);
  const konfirmasiRef = useRef<HTMLDivElement>(null);
  const konfirmasiUtamaRef = useRef<HTMLButtonElement>(null);
  const fokusSebelumKonfirmasiRef = useRef<HTMLElement | null>(null);
  const sebelumnyaKonfirmasiRef = useRef(false);
  const awalRef = useRef("");
  const kotorRef = useRef(false);
  const kirimRef = useRef<FormData | null>(null);
  const fokusSebelumRef = useRef<HTMLElement | null>(null);
  const onSuccessRef = useRef(onSuccess);
  const onCloseRef = useRef(onClose);
  onSuccessRef.current = onSuccess;
  onCloseRef.current = onClose;

  useEffect(() => {
    const form = formRef.current;
    if (form) awalRef.current = serialisasi(form);
    fokusSebelumRef.current = document.activeElement as HTMLElement | null;
    const pertama =
      wadahRef.current?.querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea') ??
      wadahRef.current?.querySelector<HTMLElement>("button");
    pertama?.focus();
    return () => fokusSebelumRef.current?.focus();
  }, []);

  useEffect(() => {
    if (state.error && formRef.current && kirimRef.current) {
      pulihkanIsian(formRef.current, kirimRef.current);
    }
    if (!state.ok) return;
    onSuccessRef.current?.(state);
    onCloseRef.current();
  }, [state]);

  useEffect(() => {
    if (konfirmasi) {
      sebelumnyaKonfirmasiRef.current = true;
      konfirmasiUtamaRef.current?.focus();
      return;
    }
    if (!sebelumnyaKonfirmasiRef.current) return;
    sebelumnyaKonfirmasiRef.current = false;
    const target = fokusSebelumKonfirmasiRef.current;
    if (target?.isConnected) target.focus();
    else wadahRef.current?.querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea, button')?.focus();
  }, [konfirmasi]);

  const adaPerubahan = useCallback(() => {
    const form = formRef.current;
    if (!form) return false;
    return kotorRef.current || serialisasi(form) !== awalRef.current;
  }, []);

  const mintaTutup = useCallback(() => {
    if (adaPerubahan()) {
      fokusSebelumKonfirmasiRef.current = document.activeElement as HTMLElement | null;
      setKonfirmasi(true);
    } else onCloseRef.current();
  }, [adaPerubahan]);

  useEffect(() => {
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (konfirmasi) setKonfirmasi(false);
      else mintaTutup();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [konfirmasi, mintaTutup]);

  function jebakFokus(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Tab") return;
    const akar = konfirmasi ? konfirmasiRef.current : wadahRef.current;
    if (!akar) return;
    const elemen = [...akar.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]')];
    if (!elemen.length) return;
    const awal = elemen[0];
    const akhir = elemen[elemen.length - 1];
    if (e.shiftKey && document.activeElement === awal) {
      e.preventDefault();
      akhir.focus();
    } else if (!e.shiftKey && document.activeElement === akhir) {
      e.preventDefault();
      awal.focus();
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    // Biarkan server action menangani validasi; form tetap terbuka bila gagal.
    if (pending) {
      e.preventDefault();
      return;
    }
    kirimRef.current = new FormData(e.currentTarget);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-tinta/45 p-4 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) mintaTutup();
      }}
      onKeyDown={jebakFokus}
    >
      <div
        ref={wadahRef}
        role="dialog"
        aria-modal="true"
        aria-label={judul}
        className="my-auto w-full max-w-[560px] rounded-[var(--radius-kaca)] border border-garis bg-white"
      >
        <form
          ref={formRef}
          action={formAction}
          onSubmit={handleSubmit}
          onInput={() => {
            queueMicrotask(() => {
              const form = formRef.current;
              if (form) kotorRef.current = serialisasi(form) !== awalRef.current;
            });
          }}
          className="flex max-h-[calc(100dvh-2rem)] flex-col"
        >
          <div className="flex items-start justify-between gap-4 border-b border-garis px-5 py-4 sm:px-6">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-selat-tua">{judul}</h2>
              {subjudul && <p className="mt-0.5 text-xs text-tinta-redup">{subjudul}</p>}
            </div>
            <button
              type="button"
              onClick={mintaTutup}
              aria-label="Tutup"
              className="grid size-9 shrink-0 place-items-center rounded-lg text-tinta-redup transition-colors hover:bg-kapas hover:text-tinta"
            >
              <X className="size-4.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3.5 overflow-y-auto px-5 py-4 sm:px-6">
            {state.error && (
              <p role="alert" className="rounded-xl bg-bahaya-50 px-3 py-2.5 text-sm font-semibold text-bahaya">
                {state.error}
              </p>
            )}
            {children}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-garis px-5 py-4 sm:px-6">
            <button
              type="button"
              onClick={mintaTutup}
              disabled={pending}
              className="btn-secondary min-h-11 px-4 py-2 text-sm"
            >
              Batal
            </button>
            <button type="submit" disabled={pending} className="btn-primary min-h-11 px-4 py-2 text-sm">
              {pending ? "Menyimpan..." : labelSimpan}
            </button>
          </div>
        </form>
      </div>

      {konfirmasi && (
        <div
          ref={konfirmasiRef}
          role="alertdialog"
          aria-modal="true"
          aria-label="Buang perubahan?"
          className="fixed inset-0 z-[60] grid place-items-center bg-tinta/45 p-4"
        >
          <div className="w-full max-w-sm rounded-[var(--radius-kaca)] border border-garis bg-white p-6">
            <h2 className="font-display text-lg font-semibold text-selat-tua">Buang perubahan?</h2>
            <p className="mt-2 text-sm text-tinta-redup">
              Perubahan pada form ini belum disimpan. Jika dibuang, semua perubahan akan hilang.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setKonfirmasi(false)}
                className="btn-secondary min-h-11 px-4 py-2 text-sm"
              >
                Lanjut mengedit
              </button>
              <button
                ref={konfirmasiUtamaRef}
                type="button"
                onClick={onClose}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-bahaya px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-bahaya/90"
              >
                Buang perubahan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
