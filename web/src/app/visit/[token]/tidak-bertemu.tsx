"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Field } from "@/components/form";
import { ALASAN_GAGAL, tidakBertemuSchema, type AlasanGagal } from "@/lib/validasi";

// Dipakai saat bidan sudah datang tetapi ibu tidak ditemui. Terpisah dari laporan kunjungan
// karena tidak ada hasil pemeriksaan dan tugasnya belum selesai.
export function FormTidakBertemu({ token }: { token: string }) {
  const router = useRouter();
  const [buka, setBuka] = useState(false);
  const [alasan, setAlasan] = useState<AlasanGagal | "">("");
  const [catatan, setCatatan] = useState("");
  const [galat, setGalat] = useState<{ alasan?: string; catatan?: string; server?: string }>({});
  const [mengirim, setMengirim] = useState(false);
  const [tersimpan, setTersimpan] = useState(false);

  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    const parsed = tidakBertemuSchema.safeParse({ token_kunjungan: token, alasan: alasan || undefined, catatan });
    if (!parsed.success) {
      const isi = (k: string) => parsed.error.issues.find((i) => i.path[0] === k)?.message;
      setGalat({ alasan: isi("alasan"), catatan: isi("catatan") });
      return;
    }
    setGalat({});
    setMengirim(true);
    const res = await fetch("/api/v1/visit/tidak-bertemu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    }).catch(() => null);
    setMengirim(false);
    if (!res?.ok) {
      const body = await res?.json().catch(() => null);
      setGalat({ server: res ? (body?.message ?? "Catatan gagal disimpan. Coba lagi.") : "Tidak ada koneksi. Coba simpan lagi saat sinyal kembali." });
      return;
    }
    setBuka(false);
    setAlasan("");
    setCatatan("");
    setTersimpan(true);
    router.refresh();
  }

  return (
    <section className="panel rounded-[var(--radius-kaca)] p-5">
      <h2 className="text-lg font-semibold text-tinta">Ibu tidak bisa ditemui?</h2>
      <p className="mt-1 text-sm text-tinta-redup">Catat di sini bila Anda sudah datang tetapi ibu tidak ada atau alamatnya tidak ditemukan.</p>
      {tersimpan && !buka && (
        <p role="status" className="mt-3 rounded-2xl bg-aman-50 px-4 py-3 text-sm font-medium text-aman">
          Catatan tersimpan. Tugas ini tetap terbuka: isi laporan kunjungan setelah ibu berhasil ditemui.
        </p>
      )}
      {!buka ? (
        <button type="button" onClick={() => { setBuka(true); setTersimpan(false); }} className="btn-secondary mt-4 w-full">
          Catat ibu tidak ditemui
        </button>
      ) : (
        <form onSubmit={kirim} className="mt-4 space-y-4" noValidate>
          <fieldset>
            <legend className="text-sm font-semibold text-tinta">
              Apa yang terjadi? <span className="text-bahaya" aria-hidden="true">*</span>
              <span className="sr-only">(wajib diisi)</span>
            </legend>
            <div className="mt-1.5 grid gap-2">
              {(Object.entries(ALASAN_GAGAL) as [AlasanGagal, string][]).map(([nilai, label]) => (
                <label key={nilai} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-garis bg-white px-4 py-2.5 text-sm font-medium text-tinta has-checked:border-selat has-checked:bg-selat-50 has-focus-visible:outline-3 has-focus-visible:outline-kunyit">
                  <input type="radio" name="alasan" value={nilai} checked={alasan === nilai} onChange={() => setAlasan(nilai)} className="size-4 accent-selat" />
                  {label}
                </label>
              ))}
            </div>
            {galat.alasan && <p className="mt-1.5 text-sm font-medium text-bahaya">{galat.alasan}</p>}
          </fieldset>
          <Field label="Keterangan" wajib={alasan === "LAINNYA"} hint="Contoh: menurut tetangga, ibu sedang di rumah orang tua." error={galat.catatan}>
            <textarea value={catatan} onChange={(e) => setCatatan(e.target.value)} rows={2} maxLength={500} className="input" aria-invalid={!!galat.catatan} />
          </Field>
          {galat.server && <p role="alert" className="rounded-2xl bg-bahaya-50 px-4 py-3 text-sm font-medium text-bahaya">{galat.server}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { setBuka(false); setGalat({}); }} className="btn-secondary">Batal</button>
            <button type="submit" disabled={mengirim} className="btn-primary">{mengirim ? "Menyimpan…" : "Simpan catatan"}</button>
          </div>
        </form>
      )}
    </section>
  );
}
