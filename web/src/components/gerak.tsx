"use client";

import { MotionConfig } from "motion/react";

// Satu bahasa gerak untuk halaman yang masih beranimasi: pegas lembut, tidak ada gerak linear yang terasa kaku.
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
