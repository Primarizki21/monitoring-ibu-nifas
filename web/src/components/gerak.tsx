"use client";

import { useEffect } from "react";
import { MotionConfig, motion, useMotionValue, useSpring, useTransform, type Variants } from "motion/react";

// Satu bahasa gerak untuk seluruh SI-NIFA: pegas lembut, tidak ada gerak linear yang terasa kaku.
export const PEGAS = {
  lembut: { type: "spring", stiffness: 260, damping: 30, mass: 0.9 },
  sigap: { type: "spring", stiffness: 520, damping: 34 },
  pelan: { type: "spring", stiffness: 90, damping: 22 },
} as const;

// Semua animasi motion mengikuti pengaturan "kurangi gerakan" di perangkat pengguna.
export function Gerak({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={PEGAS.lembut}>
      {children}
    </MotionConfig>
  );
}

// Daftar yang muncul berurutan (sekali, saat pertama tampil). Jeda kecil agar tidak memusingkan.
export const daftar: Variants = {
  awal: {},
  tampil: { transition: { staggerChildren: 0.05, delayChildren: 0.04 } },
};
export const butir: Variants = {
  awal: { opacity: 0, y: 10 },
  tampil: { opacity: 1, y: 0, transition: PEGAS.lembut },
};

// Angka yang berhitung naik dengan pegas, lalu berhenti tepat di nilainya.
export function Angka({ nilai, desimal = 0, className }: { nilai: number; desimal?: number; className?: string }) {
  const mv = useMotionValue(0);
  const halus = useSpring(mv, { stiffness: 70, damping: 20 });
  const teks = useTransform(halus, (v) => v.toLocaleString("id-ID", { minimumFractionDigits: desimal, maximumFractionDigits: desimal }));
  useEffect(() => {
    mv.set(nilai);
  }, [mv, nilai]);
  return <motion.span className={`tabular-nums ${className ?? ""}`}>{teks}</motion.span>;
}
