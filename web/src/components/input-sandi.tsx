"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

// Field kata sandi dengan tombol mata: bidan bisa memeriksa ketikannya sendiri
// bila ragu, terutama saat mengetik perlahan. Default selalu tersembunyi.
export function InputSandi({ className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [tampil, setTampil] = useState(false);
  return (
    <div className="relative">
      <input {...props} data-sandi="true" type={tampil ? "text" : "password"} className={`${className ?? "input"} pr-11`} />
      <button
        type="button"
        onClick={() => setTampil((v) => !v)}
        aria-label={tampil ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        aria-pressed={tampil}
        className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-tinta-redup transition-colors hover:bg-kapas hover:text-tinta focus-visible:outline-3 focus-visible:outline-kunyit"
      >
        {tampil ? <EyeOff className="size-4.5" aria-hidden="true" /> : <Eye className="size-4.5" aria-hidden="true" />}
      </button>
    </div>
  );
}
