"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, CalendarCheck, Check, House, LayoutDashboard, ShieldAlert, Stethoscope, UserRound, X, type LucideIcon } from "lucide-react";
import { dischargeSchema } from "@/lib/validasi";
import { formatTanggal } from "@/lib/wa/template";
import { Field } from "@/components/form";
import { PilihCari } from "@/components/pilih-cari";
import { SlaRing } from "@/components/sla-ring";

export type Kelurahan = {
  id: string;
  nama_kelurahan: string;
  kecamatan: string;
  puskesmas_nama: string;
  bidan: string[];
  bidan_sepuskesmas: string[];
};
type Rs = { id: string; nama_rs: string };
type Input = z.input<typeof dischargeSchema>;
type Output = z.output<typeof dischargeSchema>;
type Hasil = { message: string; data: { discharge_id: string; deadline_sla: string; waktu_krs?: string } };

// Draf hanya di sessionStorage (hilang saat tab ditutup) agar data pasien tidak tertinggal di perangkat bersama.
const KUNCI_DRAF = "sinifa:draf-krs";

// Bikor memilih asal: default Puskesmas-nya sendiri, atau RS (wajib dipilih bila RS).
// Bidan RS tanpa isian asal — server memakai RS-nya sendiri.
const skemaPilihAsal = dischargeSchema
  .extend({ asal_faskes: z.enum(["RS", "PUSKESMAS"]).default("PUSKESMAS") })
  .superRefine((v, ctx) => {
    if (v.asal_faskes === "RS" && !v.rs_asal_id)
      ctx.addIssue({ code: "custom", path: ["rs_asal_id"], message: "Pilih rumah sakit asal" });
    if (v.asal_faskes === "PUSKESMAS" && v.faskes_kunjungan_ulang === "RS" && !v.rs_kunjungan_ulang_id)
      ctx.addIssue({ code: "custom", path: ["rs_kunjungan_ulang_id"], message: "Pilih rumah sakit tujuan kontrol" });
  });

const LANGKAH: { judul: string; ikon: LucideIcon; field: (keyof Input)[] }[] = [
  { judul: "Identitas ibu", ikon: UserRound, field: ["asal_faskes", "rs_asal_id", "nik", "nama_ibu", "no_whatsapp_ibu"] },
  { judul: "Alamat tinggal", ikon: House, field: ["kelurahan_id", "alamat_lengkap"] },
  { judul: "Data klinis", ikon: Stethoscope, field: ["diagnosis_sebelum_pulang", "diagnosis_perawatan", "rekomendasi_perawatan_rumah"] },
  { judul: "Kontrol ulang", ikon: CalendarCheck, field: ["jadwal_kunjungan_ulang", "faskes_kunjungan_ulang", "rs_kunjungan_ulang_id"] },
];

function hariIni() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

export function FormKrs({ kelurahan, rumahSakit, kelurahanTetap = false, namaPuskesmasSendiri }: { kelurahan: Kelurahan[]; rumahSakit: Rs[] | null; kelurahanTetap?: boolean; namaPuskesmasSendiri?: string }) {
  const pilihAsal = rumahSakit !== null;
  const kelTetap = kelurahanTetap ? kelurahan[0] : undefined;
  const [langkah, setLangkah] = useState(0);
  const [arah, setArah] = useState(1);
  const [readmission, setReadmission] = useState<{ data: Output; waktu: string } | null>(null);
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const [errorServer, setErrorServer] = useState("");
  const [drafDipulihkan, setDrafDipulihkan] = useState(false);
  const router = useRouter();
  const judulRef = useRef<HTMLHeadingElement>(null);
  const isiRef = useRef<HTMLDivElement>(null);

  const opsiKelurahan = useMemo(
    () =>
      kelurahan.map((k) => ({
        value: k.id,
        label: k.nama_kelurahan,
        hint: `Kec. ${k.kecamatan} · ${k.puskesmas_nama}`,
      })),
    [kelurahan],
  );
  const opsiRs = useMemo(() => (rumahSakit ?? []).map((r) => ({ value: r.id, label: r.nama_rs })), [rumahSakit]);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    trigger,
    getValues,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Input, unknown, Output>({
    resolver: zodResolver(pilihAsal ? skemaPilihAsal : dischargeSchema),
    defaultValues: { faskes_kunjungan_ulang: "PUSKESMAS", is_readmission: false, asal_faskes: "PUSKESMAS", kelurahan_id: kelTetap?.id ?? "" },
    shouldFocusError: true,
  });
  const asalFaskes = watch("asal_faskes") ?? "PUSKESMAS";
  const jenisKontrol = watch("faskes_kunjungan_ulang");
  const rsAsalId = watch("rs_asal_id") ?? "";
  const rsKontrolId = watch("rs_kunjungan_ulang_id") ?? "";
  const kelurahanId = watch("kelurahan_id") ?? "";

  // Pulihkan draf sekali saat dibuka, lalu simpan setiap perubahan.
  useEffect(() => {
    const draf = sessionStorage.getItem(KUNCI_DRAF);
    if (draf) {
      try {
        const dataDraf = JSON.parse(draf);
        if (pilihAsal && !dataDraf.asal_faskes && dataDraf.rs_asal_id) dataDraf.asal_faskes = "RS";
        reset({ ...dataDraf, ...(kelTetap ? { kelurahan_id: kelTetap.id } : {}) }, { keepDefaultValues: true });
        setDrafDipulihkan(true);
      } catch {
        sessionStorage.removeItem(KUNCI_DRAF);
      }
    }
    const langganan = watch((nilai) => sessionStorage.setItem(KUNCI_DRAF, JSON.stringify(nilai)));
    return () => langganan.unsubscribe();
  }, [reset, watch, kelTetap, pilihAsal]);

  // Peringatan saat tab ditutup/dimuat ulang di tengah pengisian.
  useEffect(() => {
    if (!isDirty || hasil) return;
    const cegah = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", cegah);
    return () => window.removeEventListener("beforeunload", cegah);
  }, [isDirty, hasil]);

  function hapusDraf() {
    sessionStorage.removeItem(KUNCI_DRAF);
    reset();
    setDrafDipulihkan(false);
    setLangkah(0);
  }

  function batal() {
    if (isDirty && !window.confirm("Batalkan pengisian? Data yang sudah diketik akan dihapus.")) return;
    sessionStorage.removeItem(KUNCI_DRAF);
    router.push("/dashboard");
  }

  function pindah(ke: number) {
    setArah(ke > langkah ? 1 : -1);
    setLangkah(ke);
    // Setelah transisi: di komputer langsung ke isian pertama (bisa terus mengetik),
    // di ponsel ke judul langkah agar keyboard tidak tiba-tiba muncul. Pembaca layar mengumumkan keduanya.
    setTimeout(() => {
      const isian = isiRef.current?.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea");
      if (isian && window.matchMedia("(pointer: fine)").matches) isian.focus();
      else judulRef.current?.focus();
    }, 260);
  }

  async function lanjut() {
    if (!(await trigger(LANGKAH[langkah].field))) return;
    // Field PilihCari tidak terdaftar di RHF; error superRefine untuk field seperti ini
    // tidak selalu menghentikan langkah, jadi tiga aturan ini dijaga eksplisit.
    // Submit penuh tetap divalidasi skema (superRefine) lewat handleSubmit.
    if (langkah === 0 && pilihAsal && asalFaskes === "RS" && !rsAsalId) {
      setError("rs_asal_id", { message: "Pilih rumah sakit asal" });
      return;
    }
    if (langkah === 1 && !kelTetap && !kelurahanId) {
      setError("kelurahan_id", { message: "Kelurahan belum dipilih. Ketik nama kelurahan, lalu pilih dari daftar." });
      return;
    }
    if (langkah === 3 && pilihAsal && asalFaskes === "PUSKESMAS" && jenisKontrol === "RS" && !rsKontrolId) {
      setError("rs_kunjungan_ulang_id", { message: "Pilih rumah sakit tujuan kontrol" });
      return;
    }
    pindah(langkah + 1);
  }

  async function kirim(data: Output) {
    setErrorServer("");
    const res = await fetch("/api/v1/discharge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const body = await res.json().catch(() => ({}));

    if (res.status === 409 && body.code === "KEMUNGKINAN_READMISSION") {
      setReadmission({ data, waktu: body.data.waktu_krs_sebelumnya });
      return;
    }
    if (!res.ok) {
      setErrorServer(body.message ?? "Data belum tersimpan. Periksa koneksi lalu coba lagi.");
      return;
    }
    setReadmission(null);
    sessionStorage.removeItem(KUNCI_DRAF);
    setDrafDipulihkan(false);
    setHasil(body);
  }

  if (hasil) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="panel space-y-5 rounded-[var(--radius-kaca)] p-6 text-center sm:p-8"
        role="status"
      >
        <div className="mx-auto w-fit">
          <SlaRing waktuKrs={hasil.data.waktu_krs ?? new Date().toISOString()} deadline={hasil.data.deadline_sla} statusKunjungan="PENDING" />
        </div>
        <h2 className="text-2xl font-extrabold text-tinta">{pilihAsal ? "Pasien sudah tercatat" : "Pasien sudah dipulangkan"}</h2>
        <p className="mx-auto max-w-[48ch] text-tinta-redup">{hasil.message}</p>
        <p className="mx-auto max-w-sm rounded-2xl bg-waspada-50 px-4 py-3 text-sm text-tinta">
          Batas kunjungan rumah
          <strong className="mt-0.5 block text-lg text-kunyit-tua" suppressHydrationWarning>
            {new Date(hasil.data.deadline_sla).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} WIB
          </strong>
        </p>
        <div className="flex flex-col justify-center gap-2 sm:flex-row">
          <Link href={`/dashboard/pasien/${hasil.data.discharge_id}`} className="btn-primary">
            Lihat data ibu ini
          </Link>
          <button
            className="btn-secondary"
            onClick={() => {
              reset();
              setLangkah(0);
              setHasil(null);
            }}
          >
            Catat ibu berikutnya
          </button>
        </div>
        <Link href="/dashboard" className="tautan inline-flex min-h-11 items-center gap-1.5 text-sm">
          <LayoutDashboard className="size-4" aria-hidden="true" />
          Kembali ke dashboard
        </Link>
      </motion.div>
    );
  }

  const L = LANGKAH[langkah];
  const terakhir = langkah === LANGKAH.length - 1;
  const v = getValues();
  const kelTerpilih = kelurahan.find((k) => k.id === v.kelurahan_id);
  const bidanKelurahan = kelTerpilih?.bidan ?? [];
  const bidanSekantor = kelTerpilih?.bidan_sepuskesmas ?? [];

  return (
    <>
      {drafDipulihkan && (
        <p role="status" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-info-50 px-4 py-3 text-sm text-tinta">
          Isian sebelumnya dipulihkan dari draf.
          <button type="button" onClick={hapusDraf} className="tautan font-semibold">
            Mulai dari awal
          </button>
        </p>
      )}
      {/* Penanda langkah: jumlah, nama, dan bilah kemajuan */}
      <ol className="mb-5 grid grid-cols-4 gap-2" aria-label="Langkah formulir">
        {LANGKAH.map((s, i) => (
          <li key={s.judul}>
            <button
              type="button"
              onClick={() => i < langkah && pindah(i)}
              disabled={i >= langkah}
              aria-current={i === langkah ? "step" : undefined}
              className="group block w-full text-left disabled:cursor-default"
            >
              <span className="block h-1.5 overflow-hidden rounded-full bg-garis">
                <motion.span
                  className="block h-full rounded-full bg-selat"
                  initial={false}
                  animate={{ width: i <= langkah ? "100%" : "0%" }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                />
              </span>
              <span className={`mt-2 hidden text-xs font-semibold sm:block ${i === langkah ? "text-selat" : i < langkah ? "text-tinta group-hover:underline" : "text-tinta-redup"}`}>
                {s.judul}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <form
        onSubmit={(e) => {
          // Enter di langkah awal = Lanjut, bukan kirim seluruh formulir.
          if (!terakhir) {
            e.preventDefault();
            lanjut();
          } else handleSubmit(kirim)(e);
        }}
        noValidate
      >
        <div ref={isiRef} className="panel overflow-hidden rounded-[var(--radius-kaca)]">
          <AnimatePresence mode="wait" custom={arah} initial={false}>
            <motion.fieldset
              key={langkah}
              custom={arah}
              variants={{
                masuk: (a: number) => ({ opacity: 0, x: 24 * a }),
                tampil: { opacity: 1, x: 0 },
                keluar: (a: number) => ({ opacity: 0, x: -24 * a }),
              }}
              initial="masuk"
              animate="tampil"
              exit="keluar"
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
              className="space-y-4 p-5 sm:p-7"
            >
              <legend className="sr-only">{L.judul}</legend>
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-selat-50 text-selat" aria-hidden="true">
                  <L.ikon className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-tinta-redup">
                    Langkah {langkah + 1} dari {LANGKAH.length}
                  </p>
                  <h2 ref={judulRef} tabIndex={-1} className="text-xl font-bold text-tinta outline-none">
                    {L.judul}
                  </h2>
                </div>
              </div>

              {langkah === 0 && (
                <>
                  {pilihAsal && (
                    <div className="space-y-3">
                      <fieldset>
                        <legend className="text-sm font-semibold text-tinta">Asal pemulangan</legend>
                        <div className="mt-1.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Asal pemulangan">
                          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-garis bg-white px-3 text-sm font-medium has-checked:border-teal-700 has-checked:bg-selat-50">
                            <input type="radio" value="PUSKESMAS" {...register("asal_faskes")} className="size-4 shrink-0 accent-teal-700" />
                            Puskesmas {namaPuskesmasSendiri ?? "saya"}
                          </label>
                          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-garis bg-white px-3 text-sm font-medium has-checked:border-teal-700 has-checked:bg-selat-50">
                            <input type="radio" value="RS" {...register("asal_faskes")} className="size-4 shrink-0 accent-teal-700" />
                            Rumah sakit
                          </label>
                        </div>
                        {errors.asal_faskes?.message && <p className="mt-1.5 text-sm font-medium text-bahaya">{errors.asal_faskes.message}</p>}
                      </fieldset>
                      {asalFaskes === "RS" ? (
                        <Field label="Rumah sakit asal" wajib={asalFaskes === "RS"} hint="Klik kotak ini, ketik nama rumah sakit, lalu pilih dari daftar." error={errors.rs_asal_id?.message}>
                          <PilihCari
                            options={opsiRs}
                            value={rsAsalId}
                            onChange={(v) => setValue("rs_asal_id", v, { shouldValidate: true, shouldDirty: true })}
                            placeholder="Cari rumah sakit…"
                          />
                        </Field>
                      ) : (
                        <p className="rounded-2xl bg-selat-50 px-4 py-3 text-sm text-tinta">
                          Ibu melahirkan dan pulang dari <strong>Puskesmas {namaPuskesmasSendiri}</strong>. Pilih Rumah sakit bila ibu pulang dari RS.
                        </p>
                      )}
                    </div>
                  )}
                  <Field label="NIK" wajib hint="16 digit sesuai KTP" error={errors.nik?.message}>
                    <input {...register("nik")} inputMode="numeric" autoComplete="off" maxLength={16} className="input tabular-nums tracking-wider" aria-invalid={!!errors.nik} />
                  </Field>
                  <Field label="Nama lengkap ibu" wajib error={errors.nama_ibu?.message}>
                    <input {...register("nama_ibu")} autoComplete="off" className="input" aria-invalid={!!errors.nama_ibu} />
                  </Field>
                  <Field label="Nomor WhatsApp aktif" wajib error={errors.no_whatsapp_ibu?.message} hint="Contoh: 081234567890. Pengingat dan edukasi nifas dikirim ke nomor ini.">
                    <input {...register("no_whatsapp_ibu")} type="tel" inputMode="tel" autoComplete="off" className="input" aria-invalid={!!errors.no_whatsapp_ibu} />
                  </Field>
                </>
              )}

              {langkah === 1 && (
                <>
                  {kelTetap ? (
                    <div className="rounded-2xl bg-selat-50 px-4 py-3 text-sm text-tinta">
                      <p className="font-semibold">
                        Kel. {kelTetap.nama_kelurahan}, Kec. {kelTetap.kecamatan}
                      </p>
                      <p className="text-tinta-redup">Hanya ibu yang tinggal di kelurahan ini yang dapat dicatat di sini.</p>
                    </div>
                  ) : (
                    <>
                      <p className="rounded-2xl bg-kapas px-4 py-3 text-sm text-tinta-redup">
                        Pilih kelurahan sesuai <strong>KTP/KK</strong> ibu, bukan nama jalan atau kampung. Kalau ragu, tanyakan ke Bidan Koordinator.
                      </p>
                      <Field label="Kelurahan tempat ibu tinggal" wajib hint="Ketik nama kelurahan, lalu pilih dari daftar. Contoh: Airlangga." error={errors.kelurahan_id?.message}>
                        <PilihCari
                          options={opsiKelurahan}
                          value={kelurahanId}
                          onChange={(v) => setValue("kelurahan_id", v, { shouldValidate: true, shouldDirty: true })}
                          placeholder="Cari kelurahan…"
                        />
                      </Field>
                      {kelTerpilih && (
                        <div className="rounded-2xl bg-selat-50 px-4 py-3 text-sm text-tinta">
                          <p className="font-semibold">
                            Kel. {kelTerpilih.nama_kelurahan}, Kec. {kelTerpilih.kecamatan}
                          </p>
                          <p>
                            Puskesmas pembina: <strong>{kelTerpilih.puskesmas_nama}</strong>
                          </p>
                          <p className="text-tinta-redup">
                            Bidan Kelurahan:{" "}
                            {bidanKelurahan.length
                              ? bidanKelurahan.join(", ")
                              : "Belum ada bidan aktif — Kepala Puskesmas akan menerima penugasan."}
                          </p>
                          <p className="mt-1 text-xs text-tinta-redup">
                            Pastikan puskesmas ini sesuai alamat ibu. Kalau tidak, ganti kelurahan di atas.
                          </p>
                        </div>
                      )}
                    </>
                  )}
                  <Field label="Alamat lengkap" wajib hint="Nama jalan, nomor rumah/gang, RT/RW. Contoh: Jl. Dharmawangsa Dalam No. 12 RT 02/RW 05." error={errors.alamat_lengkap?.message}>
                    <textarea {...register("alamat_lengkap")} rows={2} autoComplete="street-address" className="input" aria-invalid={!!errors.alamat_lengkap} />
                  </Field>
                </>
              )}

              {langkah === 2 && (
                <>
                  <Field label="Diagnosis sebelum dipulangkan" wajib hint="Kondisi ibu saat pulang dari faskes. Contoh: Post partum normal hari ke-2." error={errors.diagnosis_sebelum_pulang?.message}>
                    <input {...register("diagnosis_sebelum_pulang")} className="input" aria-invalid={!!errors.diagnosis_sebelum_pulang} />
                  </Field>
                  <Field label="Diagnosis perawatan" wajib hint="Kondisi yang masih perlu dipantau selama nifas. Contoh: Luka jahitan perineum derajat 2." error={errors.diagnosis_perawatan?.message}>
                    <input {...register("diagnosis_perawatan")} className="input" aria-invalid={!!errors.diagnosis_perawatan} />
                  </Field>
                  <Field label="Anjuran perawatan di rumah" wajib hint="Pesan ini dikirim ke WhatsApp ibu. Gunakan titik koma atau tanda hubung untuk daftar; baris baru akan digabung menjadi satu baris di WhatsApp." error={errors.rekomendasi_perawatan_rumah?.message}>
                    <textarea {...register("rekomendasi_perawatan_rumah")} rows={3} className="input" aria-invalid={!!errors.rekomendasi_perawatan_rumah} />
                  </Field>
                </>
              )}

              {langkah === 3 && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Tanggal kontrol ulang" wajib hint="Pilih tanggal jadwal periksa berikutnya." error={errors.jadwal_kunjungan_ulang && "Pilih tanggal"}>
                      <input {...register("jadwal_kunjungan_ulang")} type="date" min={hariIni()} className="input" aria-invalid={!!errors.jadwal_kunjungan_ulang} />
                    </Field>
                    <Field label="Tempat kontrol ulang" hint="Jika memilih RS, rumah sakit tujuan wajib dipilih.">
                      <select {...register("faskes_kunjungan_ulang")} className="input">
                        <option value="PUSKESMAS">Puskesmas</option>
                        <option value="RS">Rumah sakit</option>
                      </select>
                    </Field>
                    {pilihAsal && asalFaskes === "PUSKESMAS" && jenisKontrol === "RS" && (
                      <Field label="Rumah sakit tujuan kontrol" wajib hint="Klik kotak ini, ketik nama rumah sakit, lalu pilih dari daftar." error={errors.rs_kunjungan_ulang_id?.message}>
                        <PilihCari
                          options={opsiRs}
                          value={rsKontrolId}
                          onChange={(v) => setValue("rs_kunjungan_ulang_id", v, { shouldValidate: true, shouldDirty: true })}
                          placeholder="Cari rumah sakit…"
                          panelStatis
                        />
                      </Field>
                    )}
                  </div>
                  <p className="text-sm text-tinta">Mohon periksa kembali ringkasan data di bawah ini sebelum menyimpan:</p>
                  <dl className="grid gap-x-6 gap-y-2 rounded-2xl bg-kapas p-4 text-sm sm:grid-cols-2">
                    <Ringkas label="Ibu">{v.nama_ibu}</Ringkas>
                    <Ringkas label="WhatsApp">{v.no_whatsapp_ibu}</Ringkas>
                    <Ringkas label="Kecamatan">{kelTerpilih?.kecamatan}</Ringkas>
                    <Ringkas label="Kelurahan">{kelTerpilih?.nama_kelurahan}</Ringkas>
                    <Ringkas label="Puskesmas pembina">{kelTerpilih?.puskesmas_nama}</Ringkas>
                    <div className="min-w-0 sm:col-span-2">
                      <dt className="text-xs text-tinta-redup">Bidan Kelurahan</dt>
                      <dd className="font-semibold text-tinta">
                        {bidanKelurahan.length > 0
                          ? bidanKelurahan.join(", ")
                          : bidanSekantor.length > 0
                            ? `${bidanSekantor.join(", ")} (bidan kelurahan lain)`
                            : "Belum ada bidan kelurahan aktif"}
                        {bidanKelurahan.length > 1 && (
                          <span className="mt-0.5 block text-xs font-normal text-tinta-redup">Salah satu ditugaskan secara bergiliran.</span>
                        )}
                      </dd>
                    </div>
                    {pilihAsal && (
                      <Ringkas label="Asal">
                        {asalFaskes === "RS" ? rumahSakit?.find((r) => r.id === rsAsalId)?.nama_rs : `Puskesmas ${namaPuskesmasSendiri ?? ""}`}
                      </Ringkas>
                    )}
                    <Ringkas label="Diagnosis">{v.diagnosis_sebelum_pulang}</Ringkas>
                  </dl>
                  {kelTerpilih && bidanKelurahan.length === 0 && (
                    <div role="status" className="rounded-2xl bg-waspada-50 px-4 py-3 text-sm text-tinta">
                      <p className="font-semibold text-kunyit-tua">
                        {bidanSekantor.length > 0
                          ? "Belum ada Bidan Kelurahan aktif di kelurahan ini"
                          : `Belum ada Bidan Kelurahan aktif di ${kelTerpilih.puskesmas_nama}`}
                      </p>
                      <p className="mt-1">
                        {bidanSekantor.length > 0
                          ? `Sistem akan menugaskan bidan kelurahan lain di puskesmas yang sama secara bergiliran: ${bidanSekantor.join(", ")}.`
                          : "Pasien tetap dapat disimpan. Notifikasi diteruskan ke Kepala Puskesmas/Bidan Koordinator aktif; segera beri tahu admin Dinas Kesehatan bila belum ada."}
                      </p>
                    </div>
                  )}
                </>
              )}
            </motion.fieldset>
          </AnimatePresence>

          {errorServer && (
            <p role="alert" className="mx-5 mb-4 rounded-2xl bg-bahaya-50 px-4 py-3 text-sm font-medium text-bahaya sm:mx-7">
              {errorServer}
            </p>
          )}

          <div className="flex items-center gap-3 border-t border-garis bg-kapas/60 p-4 sm:px-7">
            {langkah > 0 ? (
              <button type="button" onClick={() => pindah(langkah - 1)} className="btn-secondary">
                <ArrowLeft className="size-4" aria-hidden="true" />
                Kembali
              </button>
            ) : (
              <button type="button" onClick={batal} className="btn-secondary">
                <X className="size-4" aria-hidden="true" />
                Batal
              </button>
            )}
            <p className="hidden flex-1 text-sm text-tinta-redup sm:block">
              {terakhir ? "Bidan kelurahan, Kepala Puskesmas, dan Bidan Koordinator langsung menerima tugas lewat WhatsApp." : ""}
            </p>
            {/* key wajib beda: tanpa itu React memakai ulang elemen yang sama, sehingga klik "Lanjut"
                yang sedang berjalan berubah menjadi submit dan data terkirim tanpa sempat diperiksa. */}
            {terakhir ? (
              <button key="simpan" type="submit" disabled={isSubmitting} className="btn-primary ml-auto">
                <Check className="size-4" aria-hidden="true" />
                {isSubmitting ? "Menyimpan…" : "Simpan & pulangkan pasien"}
              </button>
            ) : (
              <button key="lanjut" type="button" onClick={lanjut} className="btn-primary ml-auto">
                Lanjut
              </button>
            )}
          </div>
        </div>
      </form>

      <AnimatePresence>
        {readmission && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 flex items-end justify-center bg-tinta/40 p-4 sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="judul-readmisi"
          >
            <motion.div initial={{ y: 24 }} animate={{ y: 0 }} exit={{ y: 24 }} className="w-full max-w-md space-y-4 rounded-[var(--radius-kaca)] bg-white p-6 shadow-xl">
              <span className="grid size-11 place-items-center rounded-xl bg-waspada-50 text-waspada">
                <ShieldAlert className="size-6" aria-hidden="true" />
              </span>
              <h2 id="judul-readmisi" className="text-xl font-bold text-tinta">
                Pasien ini baru saja dipulangkan
              </h2>
              <p className="text-tinta">
                NIK ini tercatat dipulangkan pada <strong>{formatTanggal(readmission.waktu)}</strong>. Apakah ini kasus perawatan berulang (readmission)?
              </p>
              <p className="rounded-2xl bg-waspada-50 px-4 py-3 text-sm text-tinta">
                <strong>Hanya ingin membetulkan data, misalnya alamat?</strong> Jangan pilih perawatan berulang, karena data dan tugas kunjungannya menjadi ganda.{" "}
                {pilihAsal
                  ? "Buka data ibu ini di dashboard, lalu gunakan “Ubah data ibu”."
                  : "Minta Kepala Puskesmas atau Bidan Koordinator wilayah ibu, atau Dinas Kesehatan, mengubah data yang sudah ada."}
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  className="btn-secondary"
                  onClick={() => {
                    setReadmission(null);
                    pindah(0);
                  }}
                >
                  Periksa NIK lagi
                </button>
                <button className="btn-primary" disabled={isSubmitting} onClick={() => kirim({ ...readmission.data, is_readmission: true })}>
                  Ya, ini perawatan berulang
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function Ringkas({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-tinta-redup">{label}</dt>
      <dd className="truncate font-semibold text-tinta">{children || "–"}</dd>
    </div>
  );
}

