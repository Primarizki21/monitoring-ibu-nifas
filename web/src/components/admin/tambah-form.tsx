"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { FormTersimpan } from "@/components/form-tersimpan";
import { Field } from "@/components/form";
import { InputSandi } from "@/components/input-sandi";
import { PilihCari } from "@/components/pilih-cari";
import { LABEL_ROLE, type PenggunaAdmin } from "@/lib/admin-labels";
import type { MasterFaskes } from "@/lib/data/master";

export type FormTambah = "akun" | "puskesmas" | "rs" | "kelurahan";
export type HasilTambah = { asal: FormTambah; ok: boolean; pesan: string; f: string };

const TABS: { kunci: FormTambah; label: string }[] = [
  { kunci: "akun", label: "Akun tenaga kesehatan" },
  { kunci: "puskesmas", label: "Puskesmas" },
  { kunci: "rs", label: "Rumah sakit" },
  { kunci: "kelurahan", label: "Kelurahan" },
];

// Hasil simpan tampil tepat di atas tombol: di situlah mata pengguna berada setelah menekannya.
function HasilSimpan({ hasil, akunBaru }: { hasil: HasilTambah; akunBaru?: PenggunaAdmin }) {
  const { pending } = useFormStatus();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "center" });
  }, [hasil.f, pending]);

  if (pending) return null;
  const Ikon = hasil.ok ? CircleCheck : CircleAlert;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={hasil.ok ? "status" : "alert"}
      className={`flex items-start gap-3 rounded-2xl px-4 py-3.5 text-sm outline-none ${hasil.ok ? "bg-aman-50 text-aman" : "bg-bahaya-50 text-bahaya"}`}
    >
      <Ikon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className="font-semibold">{hasil.pesan}</p>
        {akunBaru && (
          <>
            <p className="break-words text-tinta">
              <strong>{akunBaru.nama_lengkap}</strong> ({LABEL_ROLE[akunBaru.role]}) sudah bisa masuk dengan email {akunBaru.email}. Sampaikan email dan kata sandi awalnya secara pribadi.
            </p>
            <button
              type="button"
              onClick={() => document.getElementById("daftar-akun")?.scrollIntoView()}
              className="min-h-11 font-semibold text-selat underline"
            >
              Lihat di daftar akun
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function TombolSimpan({ label, proses }: { label: string; proses: string }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} aria-busy={pending} className="btn-primary w-full disabled:opacity-60 sm:w-auto sm:px-8">
      {pending && <LoaderCircle className="size-4.5 animate-spin" aria-hidden="true" />}
      {pending ? proses : label}
    </button>
  );
}

export function TambahForm({
  master,
  hasil,
  akunBaru,
  aksiTambahPuskesmas,
  aksiTambahRs,
  aksiTambahKelurahan,
  aksiTambahAkun,
}: {
  master: MasterFaskes;
  hasil?: HasilTambah;
  akunBaru?: PenggunaAdmin;
  aksiTambahPuskesmas: (formData: FormData) => void | Promise<void>;
  aksiTambahRs: (formData: FormData) => void | Promise<void>;
  aksiTambahKelurahan: (formData: FormData) => void | Promise<void>;
  aksiTambahAkun: (formData: FormData) => void | Promise<void>;
}) {
  const [tab, setTab] = useState<FormTambah>(hasil?.asal ?? "akun");
  // Pesan berhasil hilang begitu data berikutnya mulai diisi, agar tidak dikira milik data itu.
  const [ditutup, setDitutup] = useState("");
  const tampil = hasil && hasil.asal === tab && hasil.f !== ditutup ? hasil : undefined;
  const pesanHasil = tampil && <HasilSimpan hasil={tampil} akunBaru={akunBaru} />;
  // Kunci baru setelah berhasil mengosongkan semua isian, termasuk PilihCari dan kata sandi.
  const kunciForm = hasil?.ok ? hasil.f : "isi";

  return (
    <section className="rounded-[var(--radius-kaca)] border border-garis bg-white p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-selat">Tambah data &amp; akun</h2>
      <p className="mt-1 text-sm text-tinta-redup">
        Pilih salah satu form. Hanya form yang dipilih yang ditampilkan.
      </p>

      <div role="tablist" aria-label="Pilih form tambah data" className="mt-4 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const aktif = tab === t.kunci;
          return (
            <button
              key={t.kunci}
              type="button"
              role="tab"
              id={`tab-${t.kunci}`}
              aria-selected={aktif}
              aria-controls={`panel-${t.kunci}`}
              onClick={() => setTab(t.kunci)}
              className={`min-h-11 rounded-xl border px-3.5 text-sm font-semibold transition-colors ${
                aktif
                  ? "border-selat bg-selat-50 text-selat-tua"
                  : "border-garis bg-white text-tinta-redup hover:border-selat/40 hover:text-tinta"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="mt-5" id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} onInput={() => hasil?.ok && setDitutup(hasil.f)}>
        {tab === "akun" && (
          <FormTersimpan key={kunciForm} kunci="admin-buat-akun" action={aksiTambahAkun} className="space-y-3">
            <Field label="Nama lengkap" wajib>
              <input name="nama_lengkap" required className="input" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Email" wajib>
                <input name="email" type="email" required autoComplete="off" className="input" />
              </Field>
              <Field label="WhatsApp" wajib hint="Contoh: 081234567890">
                <input name="no_whatsapp" type="tel" required className="input" />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Role" wajib>
                <select name="role" required className="input" defaultValue="BIDAN_KELURAHAN">
                  {Object.entries(LABEL_ROLE).map(([role, label]) => (
                    <option key={role} value={role}>{label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Kata sandi awal" wajib hint="Minimal 8 karakter">
                <InputSandi name="password" aria-label="Kata sandi awal" required minLength={8} autoComplete="new-password" className="input" />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Puskesmas" hint="Untuk Kepala Puskesmas / Bidan Koordinator">
                <PilihCari
                  name="puskesmas_id"
                  options={master.puskesmas.map((p) => ({ value: p.id, label: p.nama_puskesmas }))}
                  allowEmpty
                  kosongLabel="-"
                  placeholder="-"
                />
              </Field>
              <Field label="RS" hint="Untuk Bidan RS">
                <PilihCari
                  name="rumah_sakit_id"
                  options={master.rs.map((r) => ({ value: r.id, label: r.nama_rs }))}
                  allowEmpty
                  kosongLabel="-"
                  placeholder="-"
                />
              </Field>
              <Field label="Kelurahan" hint="Untuk Bidan Kelurahan">
                <PilihCari
                  name="kelurahan_id"
                  options={master.kelurahan.map((k) => ({ value: k.id, label: k.nama_kelurahan, hint: `Kec. ${k.kecamatan}` }))}
                  allowEmpty
                  kosongLabel="-"
                  placeholder="-"
                />
              </Field>
            </div>
            {pesanHasil}
            <TombolSimpan label="Buat akun" proses="Membuat akun…" />
          </FormTersimpan>
        )}

        {tab === "puskesmas" && (
          <FormTersimpan key={kunciForm} kunci="admin-tambah-puskesmas" action={aksiTambahPuskesmas} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nama Puskesmas" wajib>
                <input name="nama_puskesmas" required className="input" />
              </Field>
              <Field label="Kecamatan" wajib>
                <input name="kecamatan" required className="input" />
              </Field>
            </div>
            <Field label="Nomor telepon" hint="Opsional">
              <input name="no_telp_operasional" className="input" />
            </Field>
            {pesanHasil}
            <TombolSimpan label="Simpan Puskesmas" proses="Menyimpan…" />
          </FormTersimpan>
        )}

        {tab === "rs" && (
          <FormTersimpan key={kunciForm} kunci="admin-tambah-rs" action={aksiTambahRs} className="space-y-3">
            <Field label="Nama RS" wajib>
              <input name="nama_rs" required className="input" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tipe RS" hint="Opsional">
                <input name="tipe_rs" className="input" />
              </Field>
              <Field label="Kecamatan" hint="Opsional">
                <input name="kecamatan" className="input" />
              </Field>
            </div>
            <Field label="Alamat" hint="Opsional">
              <textarea name="alamat_rs" rows={2} className="input" />
            </Field>
            {pesanHasil}
            <TombolSimpan label="Simpan RS" proses="Menyimpan…" />
          </FormTersimpan>
        )}

        {tab === "kelurahan" && (
          <FormTersimpan key={kunciForm} kunci="admin-tambah-kelurahan" action={aksiTambahKelurahan} className="space-y-3">
            <Field label="Puskesmas pembina" wajib>
              <PilihCari
                name="puskesmas_id"
                options={master.puskesmas.map((p) => ({ value: p.id, label: p.nama_puskesmas }))}
                placeholder="Cari Puskesmas…"
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nama kelurahan" wajib>
                <input name="nama_kelurahan" required className="input" />
              </Field>
              <Field label="Kecamatan" wajib>
                <input name="kecamatan" required className="input" />
              </Field>
            </div>
            {pesanHasil}
            <TombolSimpan label="Simpan kelurahan" proses="Menyimpan…" />
          </FormTersimpan>
        )}
      </div>
    </section>
  );
}
