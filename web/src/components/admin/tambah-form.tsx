"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { FormTersimpan } from "@/components/form-tersimpan";
import { Field } from "@/components/form";
import { InputSandi } from "@/components/input-sandi";
import { PilihCari } from "@/components/pilih-cari";
import { LABEL_ROLE, type PenggunaAdmin } from "@/lib/admin-labels";
import type { Role } from "@/lib/auth";
import type { MasterFaskes } from "@/lib/data/master";
import { jenisFaskesRole } from "@/lib/faskes-akun";

export type FormTambah = "akun" | "puskesmas" | "rs" | "kelurahan";
export type HasilTambah = { asal: FormTambah; ok: boolean; pesan: string; f: string };

const TABS: { kunci: FormTambah; label: string }[] = [
  { kunci: "akun", label: "Akun tenaga kesehatan" },
  { kunci: "puskesmas", label: "Puskesmas" },
  { kunci: "rs", label: "Rumah sakit" },
  { kunci: "kelurahan", label: "Kelurahan" },
];

// Alasan gagal tampil tepat di atas tombol: di situlah mata pengguna berada setelah menekannya.
function PesanGagal({ hasil }: { hasil: HasilTambah }) {
  const { pending } = useFormStatus();
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "center" });
  }, [hasil.f, pending]);

  if (pending) return null;
  return (
    <p ref={ref} tabIndex={-1} role="alert" className="flex items-start gap-3 rounded-2xl bg-bahaya-50 px-4 py-3.5 text-sm font-semibold text-bahaya outline-none">
      <CircleAlert className="size-5 shrink-0" aria-hidden="true" />
      {hasil.pesan}
    </p>
  );
}

// <dialog> bawaan browser: fokus terkunci di dalam dan Escape menutup tanpa kode tambahan.
function PopupBerhasil({ pesan, akunBaru, onTutup }: { pesan: string; akunBaru?: PenggunaAdmin; onTutup: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titik = pesan.indexOf(".");
  const judul = titik < 0 ? pesan : pesan.slice(0, titik);
  const rincian = titik < 0 ? "" : pesan.slice(titik + 1).trim();

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="judul-berhasil"
      onClose={onTutup}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-[var(--radius-kaca)] border border-garis bg-white p-6 text-center text-tinta backdrop:bg-tinta/45"
    >
      <CircleCheck className="mx-auto size-12 text-aman" aria-hidden="true" />
      <h2 id="judul-berhasil" className="mt-3 font-display text-xl font-semibold text-selat-tua">{judul}</h2>
      {akunBaru && (
        <div className="mt-3 break-words text-sm">
          <p className="font-semibold">{akunBaru.nama_lengkap}</p>
          <p className="text-tinta-redup">{LABEL_ROLE[akunBaru.role]}</p>
          <p className="text-tinta-redup">{akunBaru.email}</p>
          <p className="mt-3">Sampaikan email dan kata sandi awalnya secara pribadi.</p>
        </div>
      )}
      {rincian && <p className="mt-3 text-sm">{rincian}</p>}
      <div className="mt-5 flex flex-col gap-2">
        <button type="button" autoFocus onClick={() => ref.current?.close()} className="btn-primary w-full">
          Oke
        </button>
        {akunBaru && (
          <button
            type="button"
            onClick={() => {
              ref.current?.close();
              document.getElementById("daftar-akun")?.scrollIntoView();
            }}
            className="btn-secondary w-full"
          >
            Lihat di daftar akun
          </button>
        )}
      </div>
    </dialog>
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
  const [ditutup, setDitutup] = useState("");
  const [roleAkun, setRoleAkun] = useState<Role>("BIDAN_KELURAHAN");
  const [kelurahanId, setKelurahanId] = useState("");
  const jenisFaskes = jenisFaskesRole(roleAkun);
  const kelurahan = master.kelurahan.find((k) => k.id === kelurahanId);
  const puskesmasTurunan = kelurahan ? master.puskesmas.find((p) => p.id === kelurahan.puskesmas_id) : undefined;
  const gagal = hasil && !hasil.ok && hasil.asal === tab ? <PesanGagal hasil={hasil} /> : null;

  useEffect(() => {
    if (hasil?.ok) {
      setRoleAkun("BIDAN_KELURAHAN");
      setKelurahanId("");
    }
  }, [hasil]);

  function tutupBerhasil() {
    if (hasil) setDitutup(hasil.f);
    // Memuat ulang halaman tidak boleh memunculkan pop-up yang sama lagi.
    const p = new URLSearchParams(window.location.search);
    for (const k of ["ok", "asal", "baru", "f"]) p.delete(k);
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }

  // Kunci baru setelah berhasil mengosongkan semua isian, termasuk PilihCari dan kata sandi.
  // Isian lama tidak kembali: FormTersimpan menghapus simpanannya saat ?ok= dan hanya memulihkan saat ?error=.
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

      <div className="mt-5" id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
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
                <select name="role" required className="input" value={roleAkun} onChange={(e) => setRoleAkun(e.target.value as Role)}>
                  {Object.entries(LABEL_ROLE).map(([rule, label]) => (
                    <option key={rule} value={rule}>{label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Kata sandi awal" wajib hint="Minimal 8 karakter">
                <InputSandi name="password" aria-label="Kata sandi awal" required minLength={8} autoComplete="new-password" className="input" />
              </Field>
            </div>
            {jenisFaskes === "puskesmas" && (
              <Field label="Puskesmas" wajib hint="Untuk Kepala Puskesmas / Bidan Koordinator">
                <PilihCari
                  name="puskesmas_id"
                  options={master.puskesmas.map((p) => ({ value: p.id, label: p.nama_puskesmas }))}
                  allowEmpty
                  kosongLabel="Pilih Puskesmas…"
                  placeholder="Cari Puskesmas…"
                />
              </Field>
            )}
            {jenisFaskes === "rumah_sakit" && (
              <Field label="RS" wajib hint="Untuk Bidan RS">
                <PilihCari
                  name="rumah_sakit_id"
                  options={master.rs.map((r) => ({ value: r.id, label: r.nama_rs }))}
                  allowEmpty
                  kosongLabel="Pilih RS…"
                  placeholder="Cari RS…"
                />
              </Field>
            )}
            {jenisFaskes === "kelurahan" && (
              <>
                <Field label="Kelurahan tugas" wajib hint="Puskesmas pembina mengikuti kelurahan yang dipilih.">
                  <PilihCari
                    name="kelurahan_id"
                    value={kelurahanId}
                    onChange={setKelurahanId}
                    options={master.kelurahan.map((k) => ({
                      value: k.id,
                      label: k.nama_kelurahan,
                      hint: `Kec. ${k.kecamatan} · ${master.puskesmas.find((p) => p.id === k.puskesmas_id)?.nama_puskesmas ?? "-"}`,
                    }))}
                    allowEmpty
                    kosongLabel="Pilih kelurahan…"
                    placeholder="Cari kelurahan…"
                  />
                </Field>
                <p className="-mt-1 text-xs text-tinta-redup">
                  Puskesmas pembina: <strong className="text-tinta">{puskesmasTurunan?.nama_puskesmas ?? "Belum dipilih"}</strong>
                </p>
              </>
            )}
            {gagal}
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
            {gagal}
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
            {gagal}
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
            {gagal}
            <TombolSimpan label="Simpan kelurahan" proses="Menyimpan…" />
          </FormTersimpan>
        )}
      </div>

      {hasil?.ok && hasil.f !== ditutup && (
        <PopupBerhasil key={hasil.f} pesan={hasil.pesan} akunBaru={akunBaru} onTutup={tutupBerhasil} />
      )}
    </section>
  );
}
