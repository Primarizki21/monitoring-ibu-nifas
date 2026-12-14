"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { AnimatePresence, motion } from "motion/react";
import { Check, ClipboardCheck, ShieldCheck, Siren, Thermometer } from "lucide-react";
import { IlustrasiSelesai } from "@/components/aset/ilustrasi";
import { Bagian, Field } from "@/components/form";
import { PEGAS } from "@/components/gerak";
import { hariIniWib, kunjunganSchema } from "@/lib/validasi";

type Input = z.input<typeof kunjunganSchema>;
type Output = z.output<typeof kunjunganSchema>;

const GEJALA: readonly (readonly ["perdarahan_abnormal" | "nyeri_perut_hebat" | "luka_berbau_infeksi" | "pusing_muntah_lemas", string])[] = [
  ["perdarahan_abnormal", "Perdarahan banyak dari jalan lahir"],
  ["nyeri_perut_hebat", "Nyeri hebat di perut"],
  ["luka_berbau_infeksi", "Luka jahitan berbau / bernanah"],
  ["pusing_muntah_lemas", "Pusing berat, muntah, atau lemas ekstrem"],
];

export function FormKunjungan({ token, jadwalKontrol, dischargeId }: { token: string; jadwalKontrol: string; dischargeId: string | null }) {
  const router = useRouter();
  const [errorServer, setErrorServer] = useState("");
  const [hasil, setHasil] = useState<{ darurat: boolean } | null>(null);
  const [periksa, setPeriksa] = useState<Output | null>(null);
  const [mengirim, setMengirim] = useState(false);
  const kunciDraf = `sinifa:draf-kunjungan:${token}`;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<Input, unknown, Output>({
    resolver: zodResolver(kunjunganSchema),
    defaultValues: {
      token_kunjungan: token,
      perdarahan_abnormal: false,
      nyeri_perut_hebat: false,
      luka_berbau_infeksi: false,
      pusing_muntah_lemas: false,
      konfirmasi_jadwal_kontrol: jadwalKontrol >= hariIniWib() ? jadwalKontrol : hariIniWib(),
    },
  });

  // Draf hanya di sessionStorage (hilang saat tab ditutup), sama seperti form
  // KRS, agar catatan klinis tidak tertinggal di perangkat bersama.
  useEffect(() => {
    try {
      localStorage.removeItem(kunciDraf);
    } catch {
      // Penyimpanan lokal tidak tersedia; abaikan.
    }
    const draf = sessionStorage.getItem(kunciDraf);
    if (draf) {
      try {
        reset({ ...JSON.parse(draf), token_kunjungan: token });
      } catch {
        sessionStorage.removeItem(kunciDraf);
      }
    }
    const langganan = watch((nilai) => sessionStorage.setItem(kunciDraf, JSON.stringify(nilai)));
    return () => langganan.unsubscribe();
  }, [kunciDraf, reset, token, watch]);

  const suhu = watch("suhu_tubuh");
  const demam = typeof suhu === "number" && suhu > 38;
  const jumlahBahaya = GEJALA.filter(([k]) => watch(k)).length + (demam ? 1 : 0);
  const bahaya = jumlahBahaya > 0;
  const statusHasil = watch("status_hasil");

  // Tanda bahaya berarti hasilnya pasti "Ada masalah": pilihkan agar bidan tidak perlu berpikir dua kali.
  useEffect(() => {
    if (bahaya) setValue("status_hasil", "ADA_MASALAH", { shouldValidate: !!errors.status_hasil });
  }, [bahaya, setValue, errors.status_hasil]);

  async function kirim(data: Output) {
    setErrorServer("");
    setMengirim(true);
    const res = await fetch("/api/v1/visit/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).catch(() => null);
    setMengirim(false);
    setPeriksa(null);
    if (!res) {
      setErrorServer("Tidak ada koneksi. Isian tersimpan di perangkat ini; coba kirim lagi saat sinyal kembali.");
      return;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrorServer(body.message ?? "Gagal mengirim laporan. Coba lagi.");
      return;
    }
    sessionStorage.removeItem(kunciDraf);
    setHasil({ darurat: Boolean(body.data?.is_emergency_triggered) });
  }

  if (hasil) {
    // Petugas login kembali ke data pasien; bidan dari tautan WA cukup menutup halaman.
    const lihat = dischargeId ? (
      <div className="mt-4 grid gap-2">
        <Link href={`/dashboard/pasien/${dischargeId}`} className="btn-secondary w-full">
          Lihat data pasien
        </Link>
        <Link href="/dashboard" className="btn-secondary w-full">
          Kembali ke dashboard
        </Link>
      </div>
    ) : (
      <div className="mt-4 grid gap-2">
        <p className="text-sm opacity-90">Anda sudah boleh menutup halaman ini.</p>
        <button className="btn-secondary w-full" onClick={() => router.refresh()}>
          Selesai
        </button>
      </div>
    );
    return (
      <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={PEGAS.lembut}>
        {hasil.darurat ? (
          <section role="alert" className="rounded-[var(--radius-kaca)] bg-bahaya p-6 text-white">
            <motion.span className="inline-block" animate={{ rotate: [0, -12, 12, -8, 0] }} transition={{ duration: 0.6, delay: 0.2 }}>
              <Siren className="size-10" aria-hidden="true" />
            </motion.span>
            <h2 className="mt-3 text-2xl font-extrabold">Tanda bahaya tercatat</h2>
            <p className="mt-1 text-white/90">Peringatan darurat sedang dikirim lewat WhatsApp ke Bidan Kelurahan, Kepala Puskesmas, dan Bidan Koordinator, dan muncul di dashboard. Tangani ibu di tempat atau dampingi rujukan ke IGD terdekat.</p>
            {lihat}
          </section>
        ) : (
          <section className="panel rounded-[var(--radius-kaca)] p-6 text-center">
            <IlustrasiSelesai className="mx-auto size-24" />
            <h2 className="mt-2 text-2xl font-extrabold">Laporan terkirim</h2>
            <p className="text-tinta-redup">Terima kasih. Data kunjungan sudah masuk ke dashboard Puskesmas.</p>
            {lihat}
          </section>
        )}
      </motion.div>
    );
  }

  return (
    <form onSubmit={handleSubmit(setPeriksa)} className="space-y-4" noValidate>
      {/* Status triase hidup: bidan selalu tahu dampak isian sebelum menyimpan. */}
      <motion.div
        aria-live="polite"
        animate={{ backgroundColor: bahaya ? "#c42b3c" : "#1d7a4c" }}
        transition={PEGAS.lembut}
        className="sticky top-3 z-10 flex items-center gap-3 rounded-2xl px-4 py-3 text-white shadow-[0_10px_24px_-14px_rgb(14_42_47/0.6)]"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={bahaya ? "b" : "a"}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.4, opacity: 0 }}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-white/20"
          >
            {bahaya ? <Siren className="size-5" aria-hidden="true" /> : <ShieldCheck className="size-5" aria-hidden="true" />}
          </motion.span>
        </AnimatePresence>
        <p className="text-sm leading-snug">
          <span className="block font-bold">{bahaya ? `${jumlahBahaya} tanda bahaya ditemukan` : "Belum ada tanda bahaya"}</span>
          {bahaya ? "Saat disimpan, peringatan darurat dikirim ke Bidan Kelurahan, Kepala Puskesmas, dan Bidan Koordinator." : "Isi suhu dan centang bila ada keluhan."}
        </p>
      </motion.div>

      <Bagian judul="Suhu tubuh ibu" ikon={Thermometer}>
        <Field label="Suhu tubuh (°C)" wajib error={errors.suhu_tubuh?.message}>
          <div className="relative">
            <input
              {...register("suhu_tubuh", { valueAsNumber: true })}
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder="36,8"
              className={`input pr-28 text-3xl font-extrabold tabular-nums ${demam ? "border-bahaya text-bahaya" : ""}`}
              aria-invalid={!!errors.suhu_tubuh}
            />
            {typeof suhu === "number" && !Number.isNaN(suhu) && (
              <span className={`absolute top-1/2 right-3 -translate-y-1/2 rounded-full px-3 py-1 text-xs font-bold ${demam ? "bg-bahaya-50 text-bahaya" : "bg-aman-50 text-aman"}`}>
                {demam ? "Demam" : "Normal"}
              </span>
            )}
          </div>
        </Field>
      </Bagian>

      <Bagian judul="Apa yang Anda temukan?" ikon={Siren}>
        <p className="-mt-1 text-sm text-tinta-redup">Ketuk kartu bila tanda itu ada. Biarkan kosong bila tidak ada.</p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {GEJALA.map(([k, label]) => {
            const aktif = watch(k);
            return (
              <motion.label
                key={k}
                whileTap={{ scale: 0.97 }}
                className="relative flex min-h-20 cursor-pointer items-center gap-3 rounded-2xl border-2 border-garis bg-white px-4 py-3 font-semibold text-tinta transition-colors has-checked:border-bahaya has-checked:bg-bahaya-50 has-checked:text-bahaya has-focus-visible:outline-3 has-focus-visible:outline-kunyit"
              >
                <input type="checkbox" {...register(k)} className="sr-only" />
                <span className="flex-1 leading-snug">{label}</span>
                <AnimatePresence>
                  {aktif && (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={PEGAS.sigap} className="grid size-6 place-items-center rounded-full bg-bahaya text-white">
                      <Check className="size-4" aria-hidden="true" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.label>
            );
          })}
        </div>
      </Bagian>

      <Bagian judul="Hasil kunjungan" ikon={ClipboardCheck} wajib>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["BAIK", "Baik"],
              ["ADA_MASALAH", "Ada masalah"],
            ] as const
          ).map(([v, label]) => (
            <label
              key={v}
              className={`relative flex min-h-14 cursor-pointer items-center justify-center rounded-2xl border-2 p-3 font-bold transition-colors has-focus-visible:outline-3 has-focus-visible:outline-kunyit ${
                statusHasil === v ? (v === "BAIK" ? "border-aman bg-aman text-white" : "border-bahaya bg-bahaya text-white") : "border-garis bg-white text-tinta"
              }`}
            >
              <input type="radio" value={v} {...register("status_hasil")} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
        {bahaya && statusHasil === "ADA_MASALAH" && <p className="-mt-1 text-sm text-tinta-redup">Dipilih otomatis karena ada tanda bahaya.</p>}
        {errors.status_hasil && <p className="text-sm font-medium text-bahaya">{errors.status_hasil.message}</p>}
        <Field label="Jadwal kontrol ulang" wajib error={errors.konfirmasi_jadwal_kontrol?.message}>
          <input {...register("konfirmasi_jadwal_kontrol")} type="date" min={hariIniWib()} className="input" aria-invalid={!!errors.konfirmasi_jadwal_kontrol} />
        </Field>
        <Field label="Hasil anamnesis" wajib hint="Maksimal 1.000 karakter." error={errors.hasil_anamnesis?.message}>
          <textarea {...register("hasil_anamnesis")} rows={2} maxLength={1000} className="input" aria-invalid={!!errors.hasil_anamnesis} />
          <Penghitung nilai={watch("hasil_anamnesis")} />
        </Field>
        <Field label="Hasil pemeriksaan" wajib hint="Maksimal 1.000 karakter." error={errors.hasil_pemeriksaan?.message}>
          <textarea {...register("hasil_pemeriksaan")} rows={2} maxLength={1000} className="input" aria-invalid={!!errors.hasil_pemeriksaan} />
          <Penghitung nilai={watch("hasil_pemeriksaan")} />
        </Field>
        <Field label="Tata laksana" wajib hint="Maksimal 1.000 karakter." error={errors.tata_laksana?.message}>
          <textarea {...register("tata_laksana")} rows={2} maxLength={1000} className="input" aria-invalid={!!errors.tata_laksana} />
          <Penghitung nilai={watch("tata_laksana")} />
        </Field>
        <Field label="Catatan lain" hint="Kosongkan bila tidak ada catatan tambahan. Maksimal 1.000 karakter." error={errors.catatan_kebidanan?.message}>
          <textarea {...register("catatan_kebidanan")} rows={2} maxLength={1000} className="input" aria-invalid={!!errors.catatan_kebidanan} />
          <Penghitung nilai={watch("catatan_kebidanan")} />
        </Field>
      </Bagian>

      {errorServer && <p role="alert" className="rounded-2xl bg-bahaya-50 px-4 py-3 text-sm font-medium text-bahaya">{errorServer}</p>}

      <AnimatePresence>
        {periksa && (
          <motion.div key="latar" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPeriksa(null)} className="fixed inset-0 z-[60] bg-tinta/40" aria-hidden="true" />
        )}
        {periksa && (
          <motion.section
            key="periksa"
            role="dialog"
            aria-modal="true"
            aria-labelledby="judul-periksa"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed inset-x-0 bottom-0 z-[70] mx-auto max-w-xl rounded-t-[var(--radius-kaca)] border-t border-garis bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-20px_40px_-20px_rgb(14_42_47/0.4)]"
          >
            <h2 id="judul-periksa" className="text-lg font-bold text-tinta">Periksa sebelum mengirim</h2>
            <p className="text-sm text-tinta-redup">Laporan tidak bisa diubah setelah dikirim.</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-kapas p-2.5"><dt className="text-xs text-tinta-redup">Suhu</dt><dd className="font-bold">{periksa.suhu_tubuh} °C</dd></div>
              <div className="rounded-xl bg-kapas p-2.5"><dt className="text-xs text-tinta-redup">Hasil</dt><dd className="font-bold">{periksa.status_hasil === "BAIK" ? "Baik" : "Ada masalah"}</dd></div>
              <div className="col-span-2 rounded-xl bg-kapas p-2.5">
                <dt className="text-xs text-tinta-redup">Tanda bahaya</dt>
                <dd className={`font-bold ${bahaya ? "text-bahaya" : ""}`}>
                  {[...(periksa.suhu_tubuh > 38 ? ["Demam"] : []), ...GEJALA.filter(([k]) => periksa[k]).map(([, l]) => l)].join(", ") || "Tidak ada"}
                </dd>
              </div>
              <div className="col-span-2 rounded-xl bg-kapas p-2.5">
                <dt className="text-xs text-tinta-redup">Hasil anamnesis</dt>
                <dd className="font-bold">{periksa.hasil_anamnesis}</dd>
              </div>
              <div className="col-span-2 rounded-xl bg-kapas p-2.5">
                <dt className="text-xs text-tinta-redup">Hasil pemeriksaan</dt>
                <dd className="font-bold">{periksa.hasil_pemeriksaan}</dd>
              </div>
              <div className="col-span-2 rounded-xl bg-kapas p-2.5">
                <dt className="text-xs text-tinta-redup">Tata laksana</dt>
                <dd className="font-bold">{periksa.tata_laksana}</dd>
              </div>
              {periksa.catatan_kebidanan && (
                <div className="col-span-2 rounded-xl bg-kapas p-2.5">
                  <dt className="text-xs text-tinta-redup">Catatan lain</dt>
                  <dd className="font-bold">{periksa.catatan_kebidanan}</dd>
                </div>
              )}
            </dl>
            {bahaya && <p className="mt-3 rounded-xl bg-bahaya-50 px-3 py-2 text-sm font-medium text-bahaya">Mengirim laporan ini memicu peringatan darurat.</p>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setPeriksa(null)} className="btn-secondary">Periksa lagi</button>
              <button type="button" onClick={() => kirim(periksa)} disabled={mengirim} className={bahaya ? "btn-primary bg-bahaya" : "btn-primary"}>
                {mengirim ? "Mengirim…" : "Ya, kirim"}
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <motion.button
        type="submit"
        disabled={mengirim}
        whileTap={{ scale: 0.98 }}
        animate={{ backgroundColor: bahaya ? "#c42b3c" : "#0a6b5d" }}
        className="btn-primary sticky bottom-3 w-full py-4 text-base shadow-[0_12px_28px_-12px_rgb(6_74_64/0.6)]"
      >
        {mengirim ? "Menyimpan…" : "Simpan laporan kunjungan"}
      </motion.button>
    </form>
  );
}

// Menghapus draf localStorage warisan pada semua cabang halaman kunjungan,
// termasuk tautan tertutup yang tidak membuka form.
export function BersihDrafLama({ token }: { token: string }) {
  useEffect(() => {
    try {
      // Semua token warisan, bukan hanya yang sedang dibuka: draf plaintext
      // tidak boleh tertinggal di perangkat bersama.
      for (const kunci of Object.keys(localStorage).filter((k) => k.startsWith("sinifa:draf-kunjungan:"))) {
        localStorage.removeItem(kunci);
      }
    } catch {
      // Penyimpanan lokal tidak tersedia; abaikan.
    }
  }, [token]);
  return null;
}

// Penghitung 1000 karakter selalu terlihat; mendekati batas berubah warna.
// Batas juga ditegakkan di server (kunjunganSchema), ini hanya umpan balik langsung.
function Penghitung({ nilai }: { nilai?: string }) {
  const jumlah = nilai?.length ?? 0;
  return (
    <p aria-live="off" className={`mt-1 text-right text-xs tabular-nums ${jumlah > 900 ? "font-semibold text-bahaya" : "text-tinta-redup"}`}>
      {jumlah}/1000
    </p>
  );
}
