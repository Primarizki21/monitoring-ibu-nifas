"use client";

import { useState } from "react";
import { FormTersimpan } from "@/components/form-tersimpan";
import { Field } from "@/components/form";
import { InputSandi } from "@/components/input-sandi";
import { PilihCari } from "@/components/pilih-cari";
import { LABEL_ROLE } from "@/lib/admin-labels";
import type { MasterFaskes } from "@/lib/data/master";

type Tab = "akun" | "puskesmas" | "rs" | "kelurahan";

const TABS: { kunci: Tab; label: string }[] = [
  { kunci: "akun", label: "Akun tenaga kesehatan" },
  { kunci: "puskesmas", label: "Puskesmas" },
  { kunci: "rs", label: "Rumah sakit" },
  { kunci: "kelurahan", label: "Kelurahan" },
];

export function TambahForm({
  master,
  aksiTambahPuskesmas,
  aksiTambahRs,
  aksiTambahKelurahan,
  aksiTambahAkun,
}: {
  master: MasterFaskes;
  aksiTambahPuskesmas: (formData: FormData) => void | Promise<void>;
  aksiTambahRs: (formData: FormData) => void | Promise<void>;
  aksiTambahKelurahan: (formData: FormData) => void | Promise<void>;
  aksiTambahAkun: (formData: FormData) => void | Promise<void>;
}) {
  const [tab, setTab] = useState<Tab>("akun");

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
              className={`min-h-10 rounded-xl border px-3.5 text-sm font-semibold transition-colors ${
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

      <div className="mt-5" id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "akun" && (
          <FormTersimpan kunci="admin-buat-akun" action={aksiTambahAkun} className="space-y-3">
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
            <button className="btn-primary w-full sm:w-auto sm:px-8">Buat akun</button>
          </FormTersimpan>
        )}

        {tab === "puskesmas" && (
          <FormTersimpan kunci="admin-tambah-puskesmas" action={aksiTambahPuskesmas} className="space-y-3">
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
            <button className="btn-primary w-full sm:w-auto sm:px-8">Simpan Puskesmas</button>
          </FormTersimpan>
        )}

        {tab === "rs" && (
          <FormTersimpan kunci="admin-tambah-rs" action={aksiTambahRs} className="space-y-3">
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
            <button className="btn-primary w-full sm:w-auto sm:px-8">Simpan RS</button>
          </FormTersimpan>
        )}

        {tab === "kelurahan" && (
          <FormTersimpan kunci="admin-tambah-kelurahan" action={aksiTambahKelurahan} className="space-y-3">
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
            <button className="btn-primary w-full sm:w-auto sm:px-8">Simpan kelurahan</button>
          </FormTersimpan>
        )}
      </div>
    </section>
  );
}
