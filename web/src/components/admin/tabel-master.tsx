"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Field } from "@/components/form";
import { PilihCari } from "@/components/pilih-cari";
import { ModalForm, type ActionState } from "@/components/admin/modal-form";
import { Pagination } from "@/components/admin/pagination";

const PER_HALAMAN = 20;

type Puskesmas = { id: string; nama_puskesmas: string; kecamatan: string; no_telp_operasional: string | null };
type Rs = { id: string; nama_rs: string; tipe_rs: string | null; kecamatan: string | null; alamat_rs: string | null };
type Kelurahan = { id: string; nama_kelurahan: string; kecamatan: string; puskesmas_id: string };

function opsiUnik(nilai: (string | null | undefined)[]) {
  return [...new Set(nilai.filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b, "id"));
}

function Toolbar({
  cari,
  setCari,
  placeholder,
  children,
  jumlah,
  adaFilter,
  hapusFilter,
}: {
  cari: string;
  setCari: (v: string) => void;
  placeholder: string;
  children?: React.ReactNode;
  jumlah: number;
  adaFilter: boolean;
  hapusFilter: () => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="relative min-w-56 flex-1 sm:max-w-72">
        <span className="sr-only">{placeholder}</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-redup" aria-hidden="true" />
        <input
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder={placeholder}
          className="input min-h-11 py-2 pl-9 text-sm"
        />
      </label>
      {children}
      {adaFilter && (
        <button type="button" onClick={hapusFilter} className="btn-secondary min-h-11 px-3 py-1.5 text-xs">
          Hapus filter
        </button>
      )}
      <p className="ml-auto text-sm font-semibold text-tinta-redup">{jumlah} data</p>
    </div>
  );
}

export function TabelMaster({
  puskesmas,
  rumahSakit,
  kelurahan,
  aksiUbahPuskesmas,
  aksiUbahRs,
  aksiUbahKelurahan,
}: {
  puskesmas: Puskesmas[];
  rumahSakit: Rs[];
  kelurahan: Kelurahan[];
  aksiUbahPuskesmas: (state: ActionState, formData: FormData) => Promise<ActionState>;
  aksiUbahRs: (state: ActionState, formData: FormData) => Promise<ActionState>;
  aksiUbahKelurahan: (state: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [pesan, setPesan] = useState("");

  return (
    <div className="space-y-4">
      {pesan && (
        <p role="status" className="rounded-xl bg-aman-50 px-4 py-3 text-sm font-semibold text-aman">
          {pesan}
        </p>
      )}
      <TabelPuskesmas data={puskesmas} aksi={aksiUbahPuskesmas} onSukses={setPesan} />
      <TabelRs data={rumahSakit} aksi={aksiUbahRs} onSukses={setPesan} />
      <TabelKelurahan data={kelurahan} puskesmas={puskesmas} aksi={aksiUbahKelurahan} onSukses={setPesan} />
    </div>
  );
}

function TabelPuskesmas({
  data,
  aksi,
  onSukses,
}: {
  data: Puskesmas[];
  aksi: (state: ActionState, formData: FormData) => Promise<ActionState>;
  onSukses: (pesan: string) => void;
}) {
  const [cari, setCari] = useState("");
  const [kecamatan, setKecamatan] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [dipilih, setDipilih] = useState<Puskesmas | null>(null);
  const opsiKecamatan = useMemo(() => opsiUnik(data.map((p) => p.kecamatan)), [data]);
  const tersaring = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return data.filter((p) => {
      if (kata && !`${p.nama_puskesmas} ${p.kecamatan} ${p.no_telp_operasional ?? ""}`.toLowerCase().includes(kata)) return false;
      if (kecamatan && p.kecamatan !== kecamatan) return false;
      return true;
    });
  }, [data, cari, kecamatan]);
  const totalHalaman = Math.max(1, Math.ceil(tersaring.length / PER_HALAMAN));
  const aman = Math.min(halaman, totalHalaman);
  const baris = tersaring.slice((aman - 1) * PER_HALAMAN, aman * PER_HALAMAN);
  const adaFilter = Boolean(cari || kecamatan);

  return (
    <section className="rounded-[var(--radius-kaca)] border border-garis bg-white p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-selat">Puskesmas</h2>
      <div className="mt-4 space-y-4">
        <Toolbar
          cari={cari}
          setCari={(v) => { setCari(v); setHalaman(1); }}
          placeholder="Cari nama, kecamatan, atau telepon"
          jumlah={tersaring.length}
          adaFilter={adaFilter}
          hapusFilter={() => { setCari(""); setKecamatan(""); setHalaman(1); }}
        >
          <label className="flex items-center gap-2 text-xs font-semibold text-tinta-redup">
            Kecamatan
            <select aria-label="Filter kecamatan" value={kecamatan} onChange={(e) => { setKecamatan(e.target.value); setHalaman(1); }} className="input min-h-11 w-auto py-2 pr-8 text-sm font-normal">
              <option value="">Semua kecamatan</option>
              {opsiKecamatan.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
        </Toolbar>

        <div className="hidden overflow-hidden lg:block">
          <table className="w-full table-fixed text-left text-xs">
            <thead className="border-y border-garis text-xs text-tinta-redup">
              <tr>
                <th className="w-[38%] px-2 py-2.5 font-semibold">Nama</th>
                <th className="w-[26%] px-2 py-2.5 font-semibold">Kecamatan</th>
                <th className="w-[24%] px-2 py-2.5 text-right font-semibold">Telepon</th>
                <th className="w-[12%] px-2 py-2.5 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-garis/70">
              {baris.map((p) => (
                <tr key={p.id} className="hover:bg-kapas/50">
                  <td className="truncate px-2 py-1.5 font-semibold" title={p.nama_puskesmas}>{p.nama_puskesmas}</td>
                  <td className="truncate px-2 py-1.5" title={p.kecamatan}>{p.kecamatan}</td>
                  <td className="truncate px-2 py-1.5 text-right tabular-nums" title={p.no_telp_operasional ?? "-"}>{p.no_telp_operasional ?? "-"}</td>
                  <td className="px-2 py-1.5 text-right">
                    <button type="button" onClick={() => setDipilih(p)} className="min-h-11 rounded-lg border border-garis bg-white px-2 py-1 text-xs font-semibold text-selat-tua hover:bg-selat-50">Edit</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {baris.length === 0 && <p className="border-b border-garis px-3 py-6 text-center text-sm text-tinta-redup">Tidak ada Puskesmas yang cocok.</p>}
        </div>

        <div className="space-y-3 lg:hidden">
          {baris.map((p) => (
            <article key={p.id} className="rounded-2xl border border-garis bg-white p-4">
              <h3 className="font-semibold">{p.nama_puskesmas}</h3>
              <p className="mt-1 text-xs text-tinta-redup">Kec. {p.kecamatan}</p>
              <p className="mt-2 text-xs tabular-nums">{p.no_telp_operasional ?? "-"}</p>
              <button type="button" onClick={() => setDipilih(p)} className="btn-secondary mt-4 min-h-11 w-full justify-center text-xs">Edit</button>
            </article>
          ))}
          {baris.length === 0 && <p className="rounded-xl border border-garis bg-kapas px-4 py-6 text-center text-sm text-tinta-redup">Tidak ada Puskesmas yang cocok.</p>}
        </div>

        <Pagination halaman={aman} total={tersaring.length} perHalaman={PER_HALAMAN} onHalaman={setHalaman} />
      </div>

      {dipilih && (
        <ModalForm
          key={dipilih.id}
          judul="Edit Puskesmas"
          subjudul={dipilih.nama_puskesmas}
          action={aksi}
          onClose={() => setDipilih(null)}
          onSuccess={(s) => onSukses(s.pesan ?? "Puskesmas diperbarui.")}
        >
          <input type="hidden" name="id" value={dipilih.id} />
          <Field label="Nama Puskesmas" wajib>
            <input name="nama_puskesmas" defaultValue={dipilih.nama_puskesmas} required className="input" />
          </Field>
          <Field label="Kecamatan" wajib>
            <input name="kecamatan" defaultValue={dipilih.kecamatan} required className="input" />
          </Field>
          <Field label="Nomor telepon" hint="Opsional">
            <input name="no_telp_operasional" defaultValue={dipilih.no_telp_operasional ?? ""} className="input" />
          </Field>
        </ModalForm>
      )}
    </section>
  );
}

function TabelRs({
  data,
  aksi,
  onSukses,
}: {
  data: Rs[];
  aksi: (state: ActionState, formData: FormData) => Promise<ActionState>;
  onSukses: (pesan: string) => void;
}) {
  const [cari, setCari] = useState("");
  const [tipe, setTipe] = useState("");
  const [kecamatan, setKecamatan] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [dipilih, setDipilih] = useState<Rs | null>(null);
  const opsiTipe = useMemo(() => opsiUnik(data.map((r) => r.tipe_rs)), [data]);
  const opsiKecamatan = useMemo(() => opsiUnik(data.map((r) => r.kecamatan)), [data]);
  const tersaring = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return data.filter((r) => {
      if (kata && !`${r.nama_rs} ${r.tipe_rs ?? ""} ${r.kecamatan ?? ""} ${r.alamat_rs ?? ""}`.toLowerCase().includes(kata)) return false;
      if (tipe && r.tipe_rs !== tipe) return false;
      if (kecamatan && r.kecamatan !== kecamatan) return false;
      return true;
    });
  }, [data, cari, tipe, kecamatan]);
  const totalHalaman = Math.max(1, Math.ceil(tersaring.length / PER_HALAMAN));
  const aman = Math.min(halaman, totalHalaman);
  const baris = tersaring.slice((aman - 1) * PER_HALAMAN, aman * PER_HALAMAN);
  const adaFilter = Boolean(cari || tipe || kecamatan);

  return (
    <section className="rounded-[var(--radius-kaca)] border border-garis bg-white p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-selat">Rumah sakit</h2>
      <div className="mt-4 space-y-4">
        <Toolbar
          cari={cari}
          setCari={(v) => { setCari(v); setHalaman(1); }}
          placeholder="Cari nama, tipe, kecamatan, atau alamat"
          jumlah={tersaring.length}
          adaFilter={adaFilter}
          hapusFilter={() => { setCari(""); setTipe(""); setKecamatan(""); setHalaman(1); }}
        >
          <label className="flex items-center gap-2 text-xs font-semibold text-tinta-redup">
            Tipe
            <select aria-label="Filter tipe" value={tipe} onChange={(e) => { setTipe(e.target.value); setHalaman(1); }} className="input min-h-11 w-auto py-2 pr-8 text-sm font-normal">
              <option value="">Semua tipe</option>
              {opsiTipe.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-tinta-redup">
            Kecamatan
            <select aria-label="Filter kecamatan" value={kecamatan} onChange={(e) => { setKecamatan(e.target.value); setHalaman(1); }} className="input min-h-11 w-auto py-2 pr-8 text-sm font-normal">
              <option value="">Semua kecamatan</option>
              {opsiKecamatan.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
        </Toolbar>

        <div className="hidden overflow-hidden lg:block">
          <table className="w-full table-fixed text-left text-xs">
            <thead className="border-y border-garis text-xs text-tinta-redup">
              <tr>
                <th className="w-[27%] px-2 py-2.5 font-semibold">Nama</th>
                <th className="w-[9%] px-2 py-2.5 font-semibold">Tipe</th>
                <th className="w-[18%] px-2 py-2.5 font-semibold">Kecamatan</th>
                <th className="w-[34%] px-2 py-2.5 font-semibold">Alamat</th>
                <th className="w-[12%] px-2 py-2.5 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-garis/70">
              {baris.map((r) => (
                <tr key={r.id} className="hover:bg-kapas/50">
                  <td className="truncate px-2 py-1.5 font-semibold" title={r.nama_rs}>{r.nama_rs}</td>
                  <td className="truncate px-2 py-1.5" title={r.tipe_rs ?? "-"}>{r.tipe_rs ?? "-"}</td>
                  <td className="truncate px-2 py-1.5" title={r.kecamatan ?? "-"}>{r.kecamatan ?? "-"}</td>
                  <td className="truncate px-2 py-1.5 text-tinta-redup" title={r.alamat_rs ?? undefined}>{r.alamat_rs ?? "-"}</td>
                  <td className="px-2 py-1.5 text-right">
                    <button type="button" onClick={() => setDipilih(r)} className="min-h-11 rounded-lg border border-garis bg-white px-2 py-1 text-xs font-semibold text-selat-tua hover:bg-selat-50">Edit</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {baris.length === 0 && <p className="border-b border-garis px-3 py-6 text-center text-sm text-tinta-redup">Tidak ada RS yang cocok.</p>}
        </div>

        <div className="space-y-3 lg:hidden">
          {baris.map((r) => (
            <article key={r.id} className="rounded-2xl border border-garis bg-white p-4">
              <h3 className="font-semibold">{r.nama_rs}</h3>
              <p className="mt-1 text-xs text-tinta-redup">Tipe {r.tipe_rs ?? "-"} - {r.kecamatan ?? "-"}</p>
              <p className="mt-2 text-xs">{r.alamat_rs ?? "-"}</p>
              <button type="button" onClick={() => setDipilih(r)} className="btn-secondary mt-4 min-h-11 w-full justify-center text-xs">Edit</button>
            </article>
          ))}
          {baris.length === 0 && <p className="rounded-xl border border-garis bg-kapas px-4 py-6 text-center text-sm text-tinta-redup">Tidak ada RS yang cocok.</p>}
        </div>

        <Pagination halaman={aman} total={tersaring.length} perHalaman={PER_HALAMAN} onHalaman={setHalaman} />
      </div>

      {dipilih && (
        <ModalForm
          key={dipilih.id}
          judul="Edit rumah sakit"
          subjudul={dipilih.nama_rs}
          action={aksi}
          onClose={() => setDipilih(null)}
          onSuccess={(s) => onSukses(s.pesan ?? "Rumah sakit diperbarui.")}
        >
          <input type="hidden" name="id" value={dipilih.id} />
          <Field label="Nama RS" wajib>
            <input name="nama_rs" defaultValue={dipilih.nama_rs} required className="input" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tipe RS" hint="Opsional">
              <input name="tipe_rs" defaultValue={dipilih.tipe_rs ?? ""} className="input" />
            </Field>
            <Field label="Kecamatan" hint="Opsional">
              <input name="kecamatan" defaultValue={dipilih.kecamatan ?? ""} className="input" />
            </Field>
          </div>
          <Field label="Alamat" hint="Opsional">
            <textarea name="alamat_rs" defaultValue={dipilih.alamat_rs ?? ""} rows={2} className="input" />
          </Field>
        </ModalForm>
      )}
    </section>
  );
}

function TabelKelurahan({
  data,
  puskesmas,
  aksi,
  onSukses,
}: {
  data: Kelurahan[];
  puskesmas: Puskesmas[];
  aksi: (state: ActionState, formData: FormData) => Promise<ActionState>;
  onSukses: (pesan: string) => void;
}) {
  const [cari, setCari] = useState("");
  const [filterPuskesmas, setFilterPuskesmas] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [dipilih, setDipilih] = useState<Kelurahan | null>(null);
  const namaPuskesmas = useMemo(() => new Map(puskesmas.map((p) => [p.id, p.nama_puskesmas])), [puskesmas]);
  const tersaring = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return data.filter((k) => {
      const namaP = namaPuskesmas.get(k.puskesmas_id) ?? "";
      if (kata && !`${k.nama_kelurahan} ${k.kecamatan} ${namaP}`.toLowerCase().includes(kata)) return false;
      if (filterPuskesmas && k.puskesmas_id !== filterPuskesmas) return false;
      return true;
    });
  }, [data, cari, filterPuskesmas, namaPuskesmas]);
  const totalHalaman = Math.max(1, Math.ceil(tersaring.length / PER_HALAMAN));
  const aman = Math.min(halaman, totalHalaman);
  const baris = tersaring.slice((aman - 1) * PER_HALAMAN, aman * PER_HALAMAN);
  const adaFilter = Boolean(cari || filterPuskesmas);

  return (
    <section className="rounded-[var(--radius-kaca)] border border-garis bg-white p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-selat">Kelurahan</h2>
      <div className="mt-4 space-y-4">
        <Toolbar
          cari={cari}
          setCari={(v) => { setCari(v); setHalaman(1); }}
          placeholder="Cari kelurahan, kecamatan, atau Puskesmas"
          jumlah={tersaring.length}
          adaFilter={adaFilter}
          hapusFilter={() => { setCari(""); setFilterPuskesmas(""); setHalaman(1); }}
        >
          <label className="flex items-center gap-2 text-xs font-semibold text-tinta-redup">
            Puskesmas
            <select aria-label="Filter puskesmas" value={filterPuskesmas} onChange={(e) => { setFilterPuskesmas(e.target.value); setHalaman(1); }} className="input min-h-11 w-auto max-w-56 py-2 pr-8 text-sm font-normal">
              <option value="">Semua Puskesmas</option>
              {puskesmas.map((p) => <option key={p.id} value={p.id}>{p.nama_puskesmas}</option>)}
            </select>
          </label>
        </Toolbar>

        <div className="hidden overflow-hidden lg:block">
          <table className="w-full table-fixed text-left text-xs">
            <thead className="border-y border-garis text-xs text-tinta-redup">
              <tr>
                <th className="w-[34%] px-2 py-2.5 font-semibold">Kelurahan</th>
                <th className="w-[24%] px-2 py-2.5 font-semibold">Kecamatan</th>
                <th className="w-[30%] px-2 py-2.5 font-semibold">Puskesmas</th>
                <th className="w-[12%] px-2 py-2.5 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-garis/70">
              {baris.map((k) => (
                <tr key={k.id} className="hover:bg-kapas/50">
                  <td className="truncate px-2 py-1.5 font-semibold" title={k.nama_kelurahan}>{k.nama_kelurahan}</td>
                  <td className="truncate px-2 py-1.5" title={k.kecamatan}>{k.kecamatan}</td>
                  <td className="truncate px-2 py-1.5" title={namaPuskesmas.get(k.puskesmas_id) ?? "-"}>{namaPuskesmas.get(k.puskesmas_id) ?? "-"}</td>
                  <td className="px-2 py-1.5 text-right">
                    <button type="button" onClick={() => setDipilih(k)} className="min-h-11 rounded-lg border border-garis bg-white px-2 py-1 text-xs font-semibold text-selat-tua hover:bg-selat-50">Edit</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {baris.length === 0 && <p className="border-b border-garis px-3 py-6 text-center text-sm text-tinta-redup">Tidak ada kelurahan yang cocok.</p>}
        </div>

        <div className="space-y-3 lg:hidden">
          {baris.map((k) => (
            <article key={k.id} className="rounded-2xl border border-garis bg-white p-4">
              <h3 className="font-semibold">{k.nama_kelurahan}</h3>
              <p className="mt-1 text-xs text-tinta-redup">Kec. {k.kecamatan}</p>
              <p className="mt-2 text-xs">{namaPuskesmas.get(k.puskesmas_id) ?? "-"}</p>
              <button type="button" onClick={() => setDipilih(k)} className="btn-secondary mt-4 min-h-11 w-full justify-center text-xs">Edit</button>
            </article>
          ))}
          {baris.length === 0 && <p className="rounded-xl border border-garis bg-kapas px-4 py-6 text-center text-sm text-tinta-redup">Tidak ada kelurahan yang cocok.</p>}
        </div>

        <Pagination halaman={aman} total={tersaring.length} perHalaman={PER_HALAMAN} onHalaman={setHalaman} />
      </div>

      {dipilih && (
        <ModalForm
          key={dipilih.id}
          judul="Edit kelurahan"
          subjudul={dipilih.nama_kelurahan}
          action={aksi}
          onClose={() => setDipilih(null)}
          onSuccess={(s) => onSukses(s.pesan ?? "Kelurahan diperbarui.")}
        >
          <input type="hidden" name="id" value={dipilih.id} />
          <Field label="Nama kelurahan" wajib>
            <input name="nama_kelurahan" defaultValue={dipilih.nama_kelurahan} required className="input" />
          </Field>
          <Field label="Kecamatan" wajib>
            <input name="kecamatan" defaultValue={dipilih.kecamatan} required className="input" />
          </Field>
          <Field label="Puskesmas" wajib hint="Puskesmas pembina tidak dapat dipindah bila kelurahan sudah dipakai data pasien. Gunakan migrasi backfill.">
            <PilihCari
              name="puskesmas_id"
              defaultValue={dipilih.puskesmas_id}
              options={puskesmas.map((p) => ({ value: p.id, label: p.nama_puskesmas }))}
              panelStatis
              className="input"
            />
          </Field>
        </ModalForm>
      )}
    </section>
  );
}
