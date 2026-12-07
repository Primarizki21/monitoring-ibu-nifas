"use client";

import { useFormStatus } from "react-dom";
import { LoaderCircle, LogIn } from "lucide-react";

// Umpan balik langsung saat login diproses, supaya klik tidak terasa diabaikan.
export function TombolMasuk() {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary w-full" disabled={pending} aria-busy={pending}>
      {pending ? <LoaderCircle className="size-4.5 animate-spin" aria-hidden="true" /> : <LogIn className="size-4.5" aria-hidden="true" />}
      {pending ? "Memeriksa…" : "Masuk"}
    </button>
  );
}
