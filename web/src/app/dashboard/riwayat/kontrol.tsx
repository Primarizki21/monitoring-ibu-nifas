"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PilihPeriode } from "@/components/pilih-periode";
import { labelPeriode, periodeAktif } from "@/lib/periode";
import { UUID } from "@/lib/validasi-dasar";
import {
  LABEL_STATUS_KESEHATAN,
  LABEL_STATUS_KUNJUNGAN,
  OPSI_STATUS_KESEHATAN,
  OPSI_STATUS_KUNJUNGAN,
  OPSI_URUTAN_BIDAN,
  type StatusKesehatan,
  type StatusKunjungan,
  type UrutanBidan,
} from "@/lib/data/riwayat";

type Opsi = { id: string; nama: string };
type OpsiKelurahan = Opsi & { puskesmas_id: string };

function tautanUrl(params: URLSearchParams, nilai: Record<string, string | undefined>) {
  const p = new URLSearchParams(params);
  for (const [k, v] of Object.entries(nilai)) {
    if (v) p.set(k, v);
    else p.delete(k);
  }
  const s = p.toString();
  return s ? `?${s}` : "?";
}

// Toolbar filter global Riwayat: Periode, Puskesmas (Superadmin), Kelurahan,
// Status kunjungan, Status kesehatan. Semua perubahan mengganti URL dan
// merender ulang halaman tanpa reload penuh.
export function RiwayatToolbar({
  mulai,
  selesai,
  puskesmas,
  kelurahan,
  kelurahanTerkunci,
  kelurahanTerkunciId,
  statusKunjungan,
  statusKesehatan,
}: {
  mulai: string;
  selesai: string;
  puskesmas: Opsi[] | null;
  kelurahan: OpsiKelurahan[] | null;
  kelurahanTerkunci?: string;
  kelurahanTerkunciId?: string;
  statusKunjungan?: StatusKunjungan;
  statusKesehatan?: StatusKesehatan;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [memuat, startTransition] = useTransition();

  const pkmMentah = params.get("puskesmas_id") ?? "";
  const pkmAktif = puskesmas?.some((p) => p.id === pkmMentah) ? pkmMentah : "";
  const kelurahanTampil = kelurahan?.filter((k) => !pkmAktif || k.puskesmas_id === pkmAktif) ?? [];
  const kelMentah = params.get("kelurahan_id") ?? "";
  const kelAktif = kelurahan && UUID.test(kelMentah) ? kelMentah : "";
  const kelDiLuarOpsi = Boolean(kelAktif && !kelurahanTampil.some((k) => k.id === kelAktif));
  const kelurahanOpsi = kelDiLuarOpsi ? [...kelurahanTampil, { id: kelAktif, nama: "Di luar cakupan" }] : kelurahanTampil;
  const kelDiLuarCakupan =
    !kelurahan && Boolean(kelurahanTerkunciId) && UUID.test(kelMentah) && kelMentah !== kelurahanTerkunciId;
  const aktif = periodeAktif(mulai, selesai);
  const adaFilter = Boolean(
    pkmAktif ||
      kelAktif ||
      kelDiLuarCakupan ||
      statusKunjungan ||
      statusKesehatan ||
      params.has("mulai") ||
      params.has("selesai") ||
      params.has("start_date") ||
      params.has("end_date") ||
      aktif !== "30",
  );

  function ubah(nilai: Record<string, string | undefined>) {
    startTransition(() => router.replace(`${pathname}${tautanUrl(params, { ...nilai, page: undefined, page_bidan: undefined })}`, { scroll: false }));
  }

  function hapusFilter() {
    ubah({
      mulai: undefined,
      selesai: undefined,
      start_date: undefined,
      end_date: undefined,
      puskesmas_id: undefined,
      kelurahan_id: undefined,
      status: undefined,
      status_kunjungan: undefined,
      status_kesehatan: undefined,
      bidan_id: undefined,
    });
  }

  const pkmNama = pkmAktif ? puskesmas?.find((p) => p.id === pkmAktif)?.nama : undefined;
  const kelNama = kelAktif ? (kelurahan?.find((k) => k.id === kelAktif)?.nama ?? "Di luar cakupan") : undefined;
  const cakupan = [
    labelPeriode(mulai, selesai),
    ...(puskesmas ? [pkmNama ?? "Semua puskesmas"] : []),
    kelurahan
      ? (kelNama ?? "Semua kelurahan")
      : kelDiLuarCakupan
        ? "Di luar cakupan"
        : (kelurahanTerkunci ?? "Semua kelurahan"),
    statusKunjungan ? LABEL_STATUS_KUNJUNGAN[statusKunjungan] : "Semua status kunjungan",
    statusKesehatan ? LABEL_STATUS_KESEHATAN[statusKesehatan] : "Semua status kesehatan",
  ];

  return (
    <section className="panel space-y-3 p-4 sm:p-5" aria-busy={memuat} aria-label="Filter riwayat">
      <div className={`grid gap-3 sm:grid-cols-2 ${puskesmas ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
        {puskesmas && (
          <label className="flex flex-col gap-1 text-sm font-semibold text-tinta-redup">
            Puskesmas
            <select
              value={pkmAktif}
              onChange={(e) => ubah({ puskesmas_id: e.target.value || undefined, kelurahan_id: undefined, bidan_id: undefined })}
              className="input min-h-11 w-full py-2 text-base"
            >
              <option value="">Semua puskesmas</option>
              {puskesmas.map((p) => (
                <option key={p.id} value={p.id}>{p.nama}</option>
              ))}
            </select>
          </label>
        )}

        <PilihPeriode
          mulai={mulai}
          selesai={selesai}
          className="flex flex-col gap-1 text-sm font-semibold text-tinta-redup"
          panelClassName="order-last col-span-full"
          onUbah={(rentang) =>
            ubah(
              rentang
                ? { mulai: rentang.mulai, selesai: rentang.selesai, start_date: undefined, end_date: undefined }
                : { mulai: undefined, selesai: undefined, start_date: undefined, end_date: undefined },
            )
          }
        />

        {kelurahan && (
          <label className="flex flex-col gap-1 text-sm font-semibold text-tinta-redup">
            Kelurahan
            <select
              value={kelAktif}
              onChange={(e) => ubah({ kelurahan_id: e.target.value || undefined, bidan_id: undefined })}
              className="input min-h-11 w-full py-2 text-base"
            >
              <option value="">Semua kelurahan</option>
              {kelurahanOpsi.map((k) => (
                <option key={k.id} value={k.id}>{k.nama}</option>
              ))}
            </select>
          </label>
        )}

        <label className="flex flex-col gap-1 text-sm font-semibold text-tinta-redup">
          Status kunjungan
          <select
            value={statusKunjungan ?? ""}
            onChange={(e) => ubah({ status_kunjungan: e.target.value || undefined })}
            className="input min-h-11 w-full py-2 text-base"
          >
            <option value="">Semua kunjungan</option>
            {OPSI_STATUS_KUNJUNGAN.map((o) => (
              <option key={o.nilai} value={o.nilai}>{o.label}</option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold text-tinta-redup">
          Status kesehatan
          <select
            value={statusKesehatan ?? ""}
            onChange={(e) => ubah({ status_kesehatan: e.target.value || undefined, status: undefined })}
            className="input min-h-11 w-full py-2 text-base"
          >
            <option value="">Semua status</option>
            {OPSI_STATUS_KESEHATAN.map((o) => (
              <option key={o.nilai} value={o.nilai}>{o.label}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-tinta-redup">
        <p>
          Menampilkan: <strong className="text-tinta">{cakupan.join(" · ")}</strong>
        </p>
        {adaFilter && (
          <button type="button" onClick={hapusFilter} className="btn-secondary min-h-11 px-3 py-1.5 text-sm">
            Hapus filter
          </button>
        )}
      </div>
    </section>
  );
}

export function PilihUrut({ nilai }: { nilai: UrutanBidan }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [memuat, startTransition] = useTransition();
  return (
    <label className="flex items-center gap-2 text-sm font-semibold text-tinta-redup">
      <span className="sr-only">Urutkan bidan</span>
      <select
        value={nilai}
        aria-label="Urutkan bidan"
        disabled={memuat}
        onChange={(e) => startTransition(() => router.replace(`${pathname}${tautanUrl(params, { urut: e.target.value, page: undefined, page_bidan: undefined })}`, { scroll: false }))}
        className="input min-h-11 w-auto py-2 text-sm"
      >
        {OPSI_URUTAN_BIDAN.map((o) => (
          <option key={o.nilai} value={o.nilai}>Urut: {o.label.toLowerCase()}</option>
        ))}
      </select>
    </label>
  );
}

export function PilihBidan({
  opsi,
  nilai,
  label = "Bidan",
}: {
  opsi: Opsi[];
  nilai: string;
  label?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [memuat, startTransition] = useTransition();
  return (
    <label className="flex items-center gap-2 text-sm font-semibold text-tinta-redup">
      {label}
      <select
        value={nilai}
        aria-label={label}
        disabled={memuat}
        onChange={(e) => startTransition(() => router.replace(`${pathname}${tautanUrl(params, { bidan_id: e.target.value || undefined, page: undefined })}`, { scroll: false }))}
        className="input min-h-11 w-auto max-w-56 py-2 text-sm"
      >
        <option value="">Semua bidan</option>
        {opsi.map((b) => (
          <option key={b.id} value={b.id}>{b.nama}</option>
        ))}
      </select>
    </label>
  );
}
