"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Field } from "@/components/form";
import { InputSandi } from "@/components/input-sandi";
import { PilihCari } from "@/components/pilih-cari";
import { ModalForm, type ActionState } from "@/components/admin/modal-form";
import { Pagination } from "@/components/admin/pagination";
import { LABEL_ROLE, type PenggunaAdmin } from "@/lib/admin-labels";
import type { Role } from "@/lib/auth";
import type { MasterFaskes } from "@/lib/data/master";
import { jenisFaskesRole } from "@/lib/faskes-akun";

const PER_HALAMAN = 20;
const WAKTU = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

function faskesInfo(u: PenggunaAdmin, master: MasterFaskes) {
  if (u.role === "KEPALA_PUSKESMAS" || u.role === "BIDAN_KOORDINATOR") {
    const p = master.puskesmas.find((x) => x.id === u.puskesmas_id);
    return { kunci: p ? `p:${p.id}` : "", label: p?.nama_puskesmas ?? "-", puskesmasId: p?.id ?? null };
  }
  if (u.role === "BIDAN_RS") {
    const r = master.rs.find((x) => x.id === u.rumah_sakit_id);
    return { kunci: r ? `rs:${r.id}` : "", label: r?.nama_rs ?? "-", puskesmasId: null };
  }
  if (u.role === "BIDAN_KELURAHAN") {
    const k = master.kelurahan.find((x) => x.id === u.kelurahan_id);
    const p = k ? master.puskesmas.find((x) => x.id === k.puskesmas_id) : undefined;
    return {
      kunci: k ? `k:${k.id}` : "",
      label: k ? `${k.nama_kelurahan} · ${p?.nama_puskesmas ?? "-"}` : "-",
      puskesmasId: k?.puskesmas_id ?? null,
    };
  }
  return { kunci: "kota", label: "Kota Surabaya", puskesmasId: null };
}

function cocokFaskes(info: ReturnType<typeof faskesInfo>, filter: string) {
  if (filter.startsWith("p:")) return info.puskesmasId === filter.slice(2);
  return info.kunci === filter;
}

function EditAkunFields({
  pengguna,
  master,
  jumlahPasienAktif,
}: {
  pengguna: PenggunaAdmin;
  master: MasterFaskes;
  jumlahPasienAktif: number;
}) {
  const [role, setRole] = useState<Role>(pengguna.role);
  const [kelurahanId, setKelurahanId] = useState(pengguna.kelurahan_id ?? "");
  const jenis = jenisFaskesRole(role);
  const kelurahan = master.kelurahan.find((k) => k.id === kelurahanId);
  const puskesmasTurunan = kelurahan ? master.puskesmas.find((p) => p.id === kelurahan.puskesmas_id) : undefined;

  return (
    <>
      <Field label="Nama lengkap" wajib>
        <input name="nama_lengkap" defaultValue={pengguna.nama_lengkap} required className="input" />
      </Field>
      <Field label="Email" wajib>
        <input name="email" type="email" defaultValue={pengguna.email} required autoComplete="off" className="input" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="WhatsApp" wajib hint="Contoh: 081234567890">
          <input name="no_whatsapp" type="tel" defaultValue={pengguna.no_whatsapp} required className="input" />
        </Field>
        <Field label="Role" wajib>
          <select name="role" value={role} onChange={(e) => setRole(e.target.value as Role)} required className="input">
            {Object.entries(LABEL_ROLE).map(([nilai, label]) => (
              <option key={nilai} value={nilai}>{label}</option>
            ))}
          </select>
        </Field>
      </div>
      {jenis === "puskesmas" && (
        <Field label="Puskesmas" wajib>
          <PilihCari
            name="puskesmas_id"
            defaultValue={pengguna.puskesmas_id ?? ""}
            options={master.puskesmas.map((p) => ({ value: p.id, label: p.nama_puskesmas }))}
            panelStatis
            className="input"
          />
        </Field>
      )}
      {jenis === "rumah_sakit" && (
        <Field label="RS" wajib>
          <PilihCari
            name="rumah_sakit_id"
            defaultValue={pengguna.rumah_sakit_id ?? ""}
            options={master.rs.map((r) => ({ value: r.id, label: r.nama_rs }))}
            panelStatis
            className="input"
          />
        </Field>
      )}
      {pengguna.role === "BIDAN_KELURAHAN" && role !== "BIDAN_KELURAHAN" && jumlahPasienAktif > 0 && (
        <p role="alert" className="rounded-xl bg-waspada-50 px-3 py-2.5 text-sm text-tinta">
          Masih ada <strong>{jumlahPasienAktif} pasien aktif</strong> (belum dikunjungi) yang tercatat ditugaskan ke akun ini.
          Pindahkan penugasan ke bidan lain setelah role diubah.
        </p>
      )}
      {jenis === "kelurahan" && (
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
              panelStatis
              className="input"
            />
          </Field>
          <p className="text-xs text-tinta-redup">
            Puskesmas pembina: <strong className="text-tinta">{puskesmasTurunan?.nama_puskesmas ?? "Belum dipilih"}</strong>
          </p>
        </>
      )}
      <div className="space-y-1 border-t border-garis pt-3">
        <p className="text-sm font-semibold text-selat-tua">Reset kata sandi (opsional)</p>
        <Field label="Kata sandi baru" hint="Kosongkan bila tidak diubah. Minimal 8 karakter.">
          <InputSandi name="password" minLength={8} autoComplete="new-password" placeholder="Kata sandi baru" className="input" />
        </Field>
      </div>
    </>
  );
}

export function DaftarAkun({
  pengguna,
  master,
  profilId,
  pesanServer,
  akunBaruId,
  pasienAktif,
  aksiUbahAkun,
  aksiUbahAktif,
}: {
  pengguna: PenggunaAdmin[];
  master: MasterFaskes;
  profilId: string;
  pesanServer?: string;
  akunBaruId?: string;
  pasienAktif: Record<string, number>;
  aksiUbahAkun: (state: ActionState, formData: FormData) => Promise<ActionState>;
  aksiUbahAktif: (formData: FormData) => Promise<void>;
}) {
  const [cari, setCari] = useState("");
  const [filterRole, setFilterRole] = useState("");
  const [filterFaskes, setFilterFaskes] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [dipilih, setDipilih] = useState<PenggunaAdmin | null>(null);
  const [konfirmasiAktif, setKonfirmasiAktif] = useState<{ id: string; nama: string; aktif: boolean } | null>(null);
  const [pesan, setPesan] = useState("");
  const [peringatan, setPeringatan] = useState("");
  const router = useRouter();
  const pathname = usePathname();
  const dialogAktifRef = useRef<HTMLDivElement>(null);
  const pemicuAktifRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (pesanServer) {
      setPesan("");
      setPeringatan("");
    }
  }, [pesanServer]);

  // Akun yang baru dibuat harus langsung terlihat, walau daftar sedang disaring.
  useEffect(() => {
    if (akunBaruId) hapusFilter();
  }, [akunBaruId]);

  useEffect(() => {
    if (!konfirmasiAktif) return;
    const dialog = dialogAktifRef.current;
    dialog?.querySelector<HTMLElement>("button")?.focus();
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setKonfirmasiAktif(null);
        return;
      }
      if (e.key !== "Tab" || !dialog) return;
      const elemen = [...dialog.querySelectorAll<HTMLElement>("button:not([disabled])")];
      if (!elemen.length) return;
      const awal = elemen[0];
      const akhir = elemen[elemen.length - 1];
      if (e.shiftKey && document.activeElement === awal) {
        e.preventDefault();
        akhir.focus();
      } else if (!e.shiftKey && document.activeElement === akhir) {
        e.preventDefault();
        awal.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      pemicuAktifRef.current?.focus();
    };
  }, [konfirmasiAktif]);

  const opsiFaskes = useMemo(() => {
    return [
      ...master.puskesmas.map((p) => ({ value: `p:${p.id}`, label: p.nama_puskesmas })),
      ...master.rs.map((r) => ({ value: `rs:${r.id}`, label: r.nama_rs })),
      ...master.kelurahan.map((k) => ({ value: `k:${k.id}`, label: k.nama_kelurahan })),
      { value: "kota", label: "Kota Surabaya" },
    ];
  }, [master]);

  const terurut = useMemo(
    () => [...pengguna].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [pengguna],
  );

  const tersaring = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return terurut.filter((u) => {
      if (kata && !`${u.nama_lengkap} ${u.email} ${u.no_whatsapp}`.toLowerCase().includes(kata)) return false;
      if (filterRole && u.role !== filterRole) return false;
      if (filterStatus === "aktif" && !u.is_active) return false;
      if (filterStatus === "nonaktif" && u.is_active) return false;
      if (filterFaskes && !cocokFaskes(faskesInfo(u, master), filterFaskes)) return false;
      return true;
    });
  }, [terurut, cari, filterRole, filterFaskes, filterStatus, master]);

  const totalHalaman = Math.max(1, Math.ceil(tersaring.length / PER_HALAMAN));
  const halamanAman = Math.min(halaman, totalHalaman);
  const baris = tersaring.slice((halamanAman - 1) * PER_HALAMAN, halamanAman * PER_HALAMAN);
  const adaFilter = Boolean(cari || filterRole || filterFaskes || filterStatus);

  function resetHalaman() {
    setHalaman(1);
  }

  function hapusFilter() {
    setCari("");
    setFilterRole("");
    setFilterFaskes("");
    setFilterStatus("");
    setHalaman(1);
  }

  function bukaKonfirmasiAktif(u: PenggunaAdmin, aktif: boolean) {
    pemicuAktifRef.current = document.activeElement as HTMLElement | null;
    setKonfirmasiAktif({ id: u.id, nama: u.nama_lengkap, aktif });
  }

  function bersihkanPesanUrl() {
    const p = new URLSearchParams(window.location.search);
    if (!p.has("ok") && !p.has("error")) return;
    p.delete("ok");
    p.delete("error");
    p.delete("asal");
    p.delete("baru");
    p.delete("f");
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const akunKonfirmasi = konfirmasiAktif ? pengguna.find((u) => u.id === konfirmasiAktif.id) : undefined;
  const pasienKonfirmasi =
    konfirmasiAktif && !konfirmasiAktif.aktif && akunKonfirmasi?.role === "BIDAN_KELURAHAN"
      ? (pasienAktif[konfirmasiAktif.id] ?? 0)
      : 0;

  return (
    <section id="daftar-akun" className="scroll-mt-20 rounded-[var(--radius-kaca)] border border-garis bg-white">
      <div className="p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-selat">Akun tenaga kesehatan</h2>
        <p className="mt-1 text-sm text-tinta-redup">
          Akun nonaktif tidak bisa login. Akun sendiri tidak bisa dinonaktifkan. Urut terbaru lebih dulu.
        </p>
      </div>

      <div className="space-y-4 px-5 pb-5 sm:px-6 sm:pb-6">
        {pesan && (
          <p role="status" className="rounded-xl bg-aman-50 px-3 py-2.5 text-sm font-semibold text-aman">
            {pesan}
          </p>
        )}
        {peringatan && (
          <p role="alert" className="rounded-xl bg-waspada-50 px-3 py-2.5 text-sm text-tinta">
            {peringatan}
          </p>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <label className="relative min-w-56 flex-1 sm:max-w-72">
            <span className="sr-only">Cari akun</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-redup" aria-hidden="true" />
            <input
              value={cari}
              onChange={(e) => {
                setCari(e.target.value);
                resetHalaman();
              }}
              placeholder="Cari nama, email, atau WhatsApp"
              className="input min-h-11 py-2 pl-9 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-tinta-redup">
            Role
            <select
              aria-label="Filter role"
              value={filterRole}
              onChange={(e) => {
                setFilterRole(e.target.value);
                resetHalaman();
              }}
              className="input min-h-11 w-auto py-2 pr-8 text-sm font-normal"
            >
              <option value="">Semua role</option>
              {Object.entries(LABEL_ROLE).map(([nilai, label]) => (
                <option key={nilai} value={nilai}>{label}</option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-2 text-xs font-semibold text-tinta-redup">
            <span>Faskes</span>
            <div className="w-44">
              <PilihCari
                options={opsiFaskes}
                value={filterFaskes}
                onChange={(v) => {
                  setFilterFaskes(v);
                  resetHalaman();
                }}
                allowEmpty
                kosongLabel="Semua faskes"
                placeholder="Semua faskes"
                ariaLabel="Filter faskes"
                className="input min-h-11 py-2 text-sm font-normal"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-tinta-redup">
            Status
            <select
              aria-label="Filter status"
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                resetHalaman();
              }}
              className="input min-h-11 w-auto py-2 pr-8 text-sm font-normal"
            >
              <option value="">Semua status</option>
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Nonaktif</option>
            </select>
          </label>
          {adaFilter && (
            <button type="button" onClick={hapusFilter} className="btn-secondary min-h-11 px-3 py-1.5 text-xs">
              Hapus filter
            </button>
          )}
          <p className="ml-auto text-sm font-semibold text-tinta-redup">{tersaring.length} akun</p>
        </div>

        {baris.length === 0 ? (
          <p className="rounded-xl border border-garis bg-kapas px-4 py-8 text-center text-sm text-tinta-redup">
            Tidak ada akun yang cocok dengan filter ini.
          </p>
        ) : (
          <>
            <div className="hidden overflow-hidden lg:block">
              <table className="w-full table-fixed text-left text-xs">
                <colgroup>
                  <col style={{ width: "14%" }} />
                  <col style={{ width: "15%" }} />
                  <col style={{ width: "11%" }} />
                  <col style={{ width: "11%" }} />
                  <col style={{ width: "12%" }} />
                  <col style={{ width: "7%" }} />
                  <col style={{ width: "11%" }} />
                  <col style={{ width: "19%" }} />
                </colgroup>
                <thead className="border-y border-garis text-xs text-tinta-redup">
                  <tr>
                    <th className="px-1.5 py-2.5 font-semibold">Nama</th>
                    <th className="px-1.5 py-2.5 font-semibold">Email</th>
                    <th className="px-1.5 py-2.5 text-right font-semibold">WhatsApp</th>
                    <th className="px-1.5 py-2.5 font-semibold">Role</th>
                    <th className="px-1.5 py-2.5 font-semibold">Faskes</th>
                    <th className="px-1.5 py-2.5 font-semibold">Status</th>
                    <th className="px-1.5 py-2.5 text-right font-semibold">Dibuat</th>
                    <th className="px-1.5 py-2.5 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-garis/70">
                  {baris.map((u) => {
                    const f = faskesInfo(u, master);
                    return (
                      <tr key={u.id} className={`transition-colors ${u.id === akunBaruId ? "bg-aman-50/60" : "hover:bg-kapas/50"}`}>
                        <td className="truncate px-1.5 py-1.5 font-semibold" title={u.nama_lengkap}>{u.id === akunBaruId && <span className="mr-1.5 rounded-full bg-aman-50 px-1.5 py-0.5 text-aman">Baru</span>}{u.nama_lengkap}</td>
                        <td className="truncate px-1.5 py-1.5 text-tinta-redup" title={u.email}>{u.email}</td>
                        <td className="px-1.5 py-1.5 whitespace-nowrap text-right tabular-nums">{u.no_whatsapp}</td>
                        <td className="truncate px-1.5 py-1.5" title={LABEL_ROLE[u.role]}>{LABEL_ROLE[u.role]}</td>
                        <td className="truncate px-1.5 py-1.5" title={f.label}>{f.label}</td>
                        <td className="px-1.5 py-1.5">
                          <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${u.is_active ? "bg-aman-50 text-aman" : "bg-kapas text-tinta-redup"}`}>
                            {u.is_active ? "Aktif" : "Nonaktif"}
                          </span>
                        </td>
                        <td className="truncate px-1.5 py-1.5 whitespace-nowrap text-right tabular-nums text-tinta-redup" title={WAKTU.format(new Date(u.created_at))}>{WAKTU.format(new Date(u.created_at))}</td>
                        <td className="px-1.5 py-1.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDipilih(u)}
                              className="min-h-11 whitespace-nowrap rounded-lg border border-garis bg-white px-2 py-1 text-xs font-semibold text-selat-tua hover:bg-selat-50"
                            >
                              Edit akun
                            </button>
                            <button
                              type="button"
                              onClick={() => bukaKonfirmasiAktif(u, !u.is_active)}
                              disabled={u.id === profilId}
                              title={u.id === profilId ? "Akun sendiri tidak bisa dinonaktifkan" : undefined}
                              className="min-h-11 whitespace-nowrap rounded-lg border border-garis bg-white px-2 py-1 text-xs font-semibold text-tinta-redup hover:bg-kapas disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              {u.is_active ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 lg:hidden">
              {baris.map((u) => {
                const f = faskesInfo(u, master);
                return (
                  <article key={u.id} className={`rounded-2xl border p-4 ${u.id === akunBaruId ? "border-aman bg-aman-50/40" : "border-garis bg-white"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-semibold text-tinta">{u.nama_lengkap}{u.id === akunBaruId && <span className="ml-1.5 rounded-full bg-aman-50 px-1.5 py-0.5 text-xs font-semibold text-aman">Baru</span>}</h3>
                      <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${u.is_active ? "bg-aman-50 text-aman" : "bg-kapas text-tinta-redup"}`}>
                        {u.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-tinta-redup">{LABEL_ROLE[u.role]} - {f.label}</p>
                    <dl className="mt-3 space-y-1 text-xs">
                      <div className="flex gap-2"><dt className="w-16 shrink-0 text-tinta-redup">Email</dt><dd className="min-w-0 break-all">{u.email}</dd></div>
                      <div className="flex gap-2"><dt className="w-16 shrink-0 text-tinta-redup">WhatsApp</dt><dd className="tabular-nums">{u.no_whatsapp}</dd></div>
                      <div className="flex gap-2"><dt className="w-16 shrink-0 text-tinta-redup">Dibuat</dt><dd className="tabular-nums">{WAKTU.format(new Date(u.created_at))}</dd></div>
                    </dl>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setDipilih(u)}
                        className="btn-secondary min-h-11 justify-center text-xs"
                      >
                        Edit akun
                      </button>
                      <button
                        type="button"
                        onClick={() => bukaKonfirmasiAktif(u, !u.is_active)}
                        disabled={u.id === profilId}
                        className="btn-secondary min-h-11 w-full justify-center text-xs disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {u.is_active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <Pagination halaman={halamanAman} total={tersaring.length} perHalaman={PER_HALAMAN} onHalaman={setHalaman} />
          </>
        )}
      </div>

      {dipilih && (
        <ModalForm
          key={dipilih.id}
          judul="Edit akun"
          subjudul={`${dipilih.nama_lengkap} - ${LABEL_ROLE[dipilih.role]}`}
          action={aksiUbahAkun}
          onClose={() => setDipilih(null)}
          onSuccess={(s) => {
            setPesan(s.pesan ?? "Akun diperbarui.");
            setPeringatan(s.peringatan ?? "");
            bersihkanPesanUrl();
          }}
        >
          <input type="hidden" name="id" value={dipilih.id} />
          <EditAkunFields key={dipilih.id} pengguna={dipilih} master={master} jumlahPasienAktif={pasienAktif[dipilih.id] ?? 0} />
        </ModalForm>
      )}

      {konfirmasiAktif && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-tinta/45 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setKonfirmasiAktif(null);
          }}
        >
          <div ref={dialogAktifRef} role="dialog" aria-modal="true" aria-label={konfirmasiAktif.aktif ? "Aktifkan akun?" : "Nonaktifkan akun?"} className="w-full max-w-sm rounded-[var(--radius-kaca)] border border-garis bg-white p-6">
            <h2 className="font-display text-lg font-semibold text-selat-tua">
              {konfirmasiAktif.aktif ? "Aktifkan akun?" : "Nonaktifkan akun?"}
            </h2>
            <p className="mt-2 text-sm text-tinta-redup">
              {konfirmasiAktif.aktif
                ? `${konfirmasiAktif.nama} bisa login dan mengakses data kembali.`
                : `${konfirmasiAktif.nama} tidak bisa login sampai diaktifkan kembali.`}
            </p>
            {pasienKonfirmasi > 0 && (
              <p role="alert" className="mt-3 rounded-xl bg-waspada-50 px-3 py-2.5 text-sm text-tinta">
                Masih ada <strong>{pasienKonfirmasi} pasien aktif</strong> (belum dikunjungi) yang tercatat ditugaskan ke akun ini.
                Setelah dinonaktifkan, pindahkan penugasan ke bidan lain.
              </p>
            )}
            <form action={aksiUbahAktif} onSubmit={() => setKonfirmasiAktif(null)} className="mt-5 flex justify-end gap-2">
              <input type="hidden" name="id" value={konfirmasiAktif.id} />
              <input type="hidden" name="aktif" value={String(konfirmasiAktif.aktif)} />
              <button type="button" onClick={() => setKonfirmasiAktif(null)} className="btn-secondary min-h-11 px-4 py-2 text-sm">
                Batal
              </button>
              <button type="submit" className="btn-primary min-h-11 px-4 py-2 text-sm">
                {konfirmasiAktif.aktif ? "Aktifkan" : "Nonaktifkan"}
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
