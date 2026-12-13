"use client";

import { useEffect, useRef, type FormHTMLAttributes, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";

// Pembungkus form admin (server action + redirect ?error=): isian bukan kata
// sandi disimpan di sessionStorage tab ini saat submit, lalu dipulihkan bila
// server menolak, agar pengguna tidak mengetik ulang semua field karena satu
// kesalahan. Kata sandi tidak pernah disimpan: dikenali dari type=password,
// atribut data-sandi InputSandi (type berubah jadi text saat ditampilkan),
// atau autocomplete sandi. Berhasil (?ok=) menghapus semua.
function fieldSandi(el: HTMLInputElement) {
  return el.type === "password" || el.hasAttribute("data-sandi") || el.autocomplete.includes("password");
}
const PREFIX = "sinifa:isian-form:";

type Props = Omit<FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit"> & {
  kunci: string;
  action: (formData: FormData) => void | Promise<void>;
  children: ReactNode;
};

export function FormTersimpan({ kunci, action, children, ...props }: Props) {
  const ref = useRef<HTMLFormElement>(null);
  // Redirect server action adalah navigasi lunak: instance client bisa tetap
  // hidup, jadi pemulihan wajib mengikuti perubahan search params, bukan mount.
  const searchParams = useSearchParams();
  const statusSearch = searchParams.toString();

  useEffect(() => {
    const q = new URLSearchParams(statusSearch);
    if (q.has("ok")) {
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith(PREFIX))
        .forEach((k) => sessionStorage.removeItem(k));
      return;
    }
    if (!q.has("error") || !ref.current) return;
    let nilai: Record<string, string>;
    try {
      const mentah = sessionStorage.getItem(PREFIX + kunci);
      if (mentah === null) return;
      nilai = JSON.parse(mentah);
    } catch {
      return;
    }
    // Hanya form ini yang gagal disubmit (snapshot miliknya ada): sandinya
    // selalu dikosongkan. Pada navigasi lunak instance bisa tetap hidup,
    // jadi kosongkan eksplisit, jangan andalkan remount. Form lain di
    // halaman yang sama tidak tersentuh.
    ref.current.querySelectorAll<HTMLInputElement>("input").forEach((el) => {
      if (fieldSandi(el)) el.value = "";
    });
    for (const [nama, v] of Object.entries(nilai)) {
      ref.current.querySelectorAll(`[name="${CSS.escape(nama)}"]`).forEach((el) => {
        if (el instanceof HTMLInputElement) {
          if (fieldSandi(el) || (el.type === "hidden" && nama === "id")) return;
          if (el.type === "hidden") {
            el.value = v;
            el.dispatchEvent(new CustomEvent("sinifa:pilih-terpulihkan", { bubbles: true, detail: { nama, nilai: v } }));
          } else if (el.type === "checkbox" || el.type === "radio") el.checked = el.value === v;
          else el.value = v;
        } else if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
          el.value = v;
        }
      });
    }
    sessionStorage.removeItem(PREFIX + kunci);
  }, [kunci, statusSearch]);

  function simpan() {
    if (!ref.current) return;
    const nilai: Record<string, string> = {};
    ref.current.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("[name]").forEach((el) => {
      const nama = el.getAttribute("name");
      if (!nama) return;
      if (el instanceof HTMLInputElement) {
        if (fieldSandi(el) || (el.type === "hidden" && nama === "id")) return;
        if ((el.type === "checkbox" || el.type === "radio") && !el.checked) return;
      }
      nilai[nama] = el.value;
    });
    try {
      sessionStorage.setItem(PREFIX + kunci, JSON.stringify(nilai));
    } catch {
      // Penyimpanan penuh/tidak tersedia: form tetap berjalan tanpa pemulihan.
    }
    ref.current.querySelectorAll<HTMLInputElement>("input").forEach((el) => {
      if (fieldSandi(el)) el.value = "";
    });
  }

  return (
    <form ref={ref} action={action} onSubmit={() => simpan()} {...props}>
      {children}
    </form>
  );
}
