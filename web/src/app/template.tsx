"use client";

import { useEffect } from "react";
import { motion } from "motion/react";

// Muat pertama tampil apa adanya (terlihat walau skrip gagal atau belum jalan).
// Perpindahan halaman berikutnya: isi baru naik sedikit dan memudar masuk.
let muatPertama = true;

export default function Template({ children }: { children: React.ReactNode }) {
  const awal = muatPertama ? false : { opacity: 0, y: 8 };
  useEffect(() => {
    muatPertama = false;
  }, []);
  return (
    <motion.div initial={awal} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
      {children}
    </motion.div>
  );
}
