import Link from "next/link";
import { redirect } from "next/navigation";
import { History } from "lucide-react";
import { Badge } from "@/components/badge";
import { Header } from "@/components/header";
import { wajibLogin } from "@/lib/auth";
import { filterBawaan } from "@/lib/data/dashboard";
import { ambilMasterFaskes } from "@/lib/data/master";
import {
  OPSI_STATUS_KESEHATAN,
  OPSI_STATUS_KUNJUNGAN,
  URUTAN_BIDAN,
  durasiResponsJam,
  kelompokkanBidan,
  ringkasTotal,
  urutkanBidan,
  type BarisRiwayat,
  type RingkasanBidan,
  type StatusKesehatan,
  type StatusKunjungan,
  type UrutanBidan,
} from "@/lib/data/riwayat";
import { labelPeriode } from "@/lib/periode";
import { createClient } from "@/lib/supabase/server";
import { filterTanggalSchema, TANGGAL, UUID } from "@/lib/validasi";
import { formatWaktu } from "@/lib/wa/template";
import { PilihBidan, PilihUrut, RiwayatToolbar } from "./kontrol";

export const metadata = { title: "Riwayat aktivitas bidan — SI-NIFA" };

const PER_HALAMAN = 20;

function formatJam(nilai: number | null) {
  return nilai == null ? "-" : `${nilai.toFixed(1).replace(".", ",")} jam`;
}

function formatPersen(nilai: number | null) {
  return nilai == null ? "-" : `${nilai}%`;
}

function sebutanBidan(nama: string) {
  return /^bidan\b/i.test(nama) ? nama : `Bidan ${nama}`;
}

function teksTepatWaktu(r: RingkasanBidan) {
  return r.selesai ? `${r.tepat} (${r.persenTepat}%)` : `${r.tepat}`;
}

function BarKomposisi({ r, className = "" }: { r: RingkasanBidan; className?: string }) {
  const segmen = [
    { kunci: "tepat", jumlah: r.tepat, kelas: "bg-selat", label: "tepat waktu" },
    { kunci: "terlambat", jumlah: r.terlambat, kelas: "bg-kunyit", label: "terlambat" },
    { kunci: "menunggu", jumlah: r.menunggu, kelas: "bg-tinta-redup/35", label: "menunggu kunjungan" },
    { kunci: "tidak", jumlah: r.tidak, kelas: "bg-bahaya", label: "tidak dikunjungi" },
  ];
  const label = r.total
    ? segmen.map((s) => `${s.jumlah} ${s.label}`).join(", ")
    : "Belum ada penugasan";
  return (
    <div className={`flex overflow-hidden rounded-full bg-selat-50 ${className}`} role="img" aria-label={label}>
      {r.total > 0 &&
        segmen.map((s) =>
          s.jumlah > 0 ? (
            <span key={s.kunci} className={s.kelas} style={{ width: `${(s.jumlah / r.total) * 100}%` }} />
          ) : null,
        )}
    </div>
  );
}

function BarSla({ r, sekarang }: { r: BarisRiwayat; sekarang: number }) {
  const krs = Date.parse(r.waktu_krs);
  const deadline = Date.parse(r.deadline_sla);
  const durasi = durasiResponsJam(r);
  let jam: number;
  let warna = "bg-selat";
  let warnaTeks = "text-tinta";
  let teks: string;

  if (r.laporan && durasi != null) {
    jam = Math.max(0, durasi);
    if (r.status_kunjungan === "VISITED_LATE") {
      warna = "bg-kunyit";
      warnaTeks = "text-waspada";
    }
    teks = `${durasi.toFixed(1).replace(".", ",")} jam setelah pulang`;
  } else if (r.status_kunjungan === "NOT_VISITED") {
    jam = 48;
    warna = "bg-bahaya";
    warnaTeks = "text-bahaya";
    const lewat = Math.max(0, (sekarang - deadline) / 3_600_000);
    teks = lewat > 0 ? `Lewat ${Math.max(1, Math.ceil(lewat))} jam dari batas` : "Melewati batas 48 jam";
  } else {
    const elapsed = Math.max(0, (sekarang - krs) / 3_600_000);
    const lewat = Math.max(0, (sekarang - deadline) / 3_600_000);
    jam = Math.min(48, elapsed);
    if (lewat > 0) {
      warna = "bg-bahaya";
      warnaTeks = "text-bahaya";
      teks = `Lewat ${Math.max(1, Math.ceil(lewat))} jam dari batas`;
    } else {
      warna = "bg-tinta-redup/35";
      teks = `Sisa ${Math.max(1, Math.ceil((deadline - sekarang) / 3_600_000))} jam`;
    }
  }
  const persen = Math.max(0, Math.min(100, (jam / 48) * 100));
  const aria = `SLA 2×24 jam: ${teks}`;

  return (
    <div className="mt-2.5 max-w-lg">
      <div className="flex items-center gap-3">
        <div className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-selat-50" role="img" aria-label={aria}>
          <div className={`absolute inset-y-0 left-0 rounded-full ${warna}`} style={{ width: `${persen}%` }} />
          <span className="absolute inset-y-0 left-1/2 w-px bg-tinta/20" aria-hidden="true" />
        </div>
        <span className={`shrink-0 text-xs font-semibold ${warnaTeks}`}>{teks}</span>
      </div>
      <div className="mt-1 grid grid-cols-3 text-[11px] text-tinta-redup">
        <span>0</span>
        <span className="text-center">24 jam</span>
        <span className="text-right">48 jam</span>
      </div>
    </div>
  );
}

// Log aktivitas per bidan kelurahan: rantai penugasan dari KRS sampai laporan
// kunjungan selesai, terkelompok per bidan untuk pengawasan Bikor/Kepala
// Puskesmas/Dinkes. Datanya turunan tr_discharge + tr_home_visit yang sudah
// ada; RLS klien pengguna membatasi cakupan per peran seperti dashboard.
export default async function RiwayatPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const profil = await wajibLogin();
  if (profil.role === "BIDAN_RS") redirect("/dashboard");
  // Kepala Puskesmas/Bikor wajib terikat satu puskesmas; profil tanpa itu
  // gagal tertutup ke dashboard, bukan tampil lintas puskesmas.
  if ((profil.role === "KEPALA_PUSKESMAS" || profil.role === "BIDAN_KOORDINATOR") && !profil.puskesmas_id) {
    redirect("/dashboard");
  }
  const q = await searchParams;
  const bawaan = filterBawaan();
  const master = await ambilMasterFaskes();
  const puskesmasSaya =
    profil.role === "BIDAN_KELURAHAN"
      ? master.kelurahan.find((k) => k.id === profil.kelurahan_id)?.puskesmas_id
      : profil.puskesmas_id;
  const rentang = filterTanggalSchema.safeParse({
    mulai: TANGGAL.test(q.mulai ?? "") ? q.mulai : bawaan.mulai,
    selesai: TANGGAL.test(q.selesai ?? "") ? q.selesai : bawaan.selesai,
  });
  const { mulai, selesai } = rentang.success ? rentang.data : bawaan;
  const statusKunjungan = (OPSI_STATUS_KUNJUNGAN.some((o) => o.nilai === q.status_kunjungan)
    ? q.status_kunjungan
    : undefined) as StatusKunjungan | undefined;
  const statusKesehatan = (OPSI_STATUS_KESEHATAN.some((o) => o.nilai === q.status_kesehatan)
    ? q.status_kesehatan
    : OPSI_STATUS_KESEHATAN.some((o) => o.nilai === q.status)
      ? q.status
      : undefined) as StatusKesehatan | undefined;
  const urutan = (URUTAN_BIDAN as readonly string[]).includes(q.urut ?? "") ? (q.urut as UrutanBidan) : "perhatian";
  const halamanDiminta = Math.max(1, Number.parseInt(q.page ?? "1", 10) || 1);
  const pkmDiminta =
    profil.role === "SUPERADMIN_DINKES" && master.puskesmas.some((p) => p.id === q.puskesmas_id)
      ? q.puskesmas_id
      : undefined;
  const kelurahanTersedia =
    profil.role === "BIDAN_KELURAHAN"
      ? []
      : master.kelurahan.filter(
          (k) =>
            profil.role === "SUPERADMIN_DINKES"
              ? !pkmDiminta || k.puskesmas_id === pkmDiminta
              : !puskesmasSaya || k.puskesmas_id === puskesmasSaya,
        );
  const kelurahanId = UUID.test(q.kelurahan_id ?? "") ? q.kelurahan_id : undefined;
  const bidanDiminta = UUID.test(q.bidan_id ?? "") ? q.bidan_id : undefined;

  const db = await createClient();
  // Ambil berurutan per 500 baris (maks 5.000) agar bidan yang aktivitasnya
  // lebih lama tidak hilang dari ringkasan per-bidan hanya karena terpotong
  // di batas global. Urutan kedua yang stabil mencegah baris terlewat antarhalaman.
  const buatQuery = () => {
    let query = db
      .from("tr_discharge")
      .select(
        `id, nama_ibu, waktu_krs, deadline_sla, status_kunjungan, status_kesehatan, bidan_kelurahan_id,
           bidan:users!tr_discharge_bidan_kelurahan_id_fkey(nama_lengkap),
           kelurahan:m_kelurahan(nama_kelurahan),
           laporan:tr_home_visit(waktu_kunjungan, durasi_jam_sejak_krs, perdarahan_abnormal,
             nyeri_perut_hebat, luka_berbau_infeksi, pusing_muntah_lemas)`,
      )
      .is("dihapus_pada", null)
      .gte("waktu_krs", `${mulai}T00:00:00+07:00`)
      .lt("waktu_krs", new Date(new Date(`${selesai}T00:00:00+07:00`).getTime() + 86_400_000).toISOString());
    if (profil.role === "BIDAN_KELURAHAN") query = query.eq("bidan_kelurahan_id", profil.id);
    else if (profil.role === "KEPALA_PUSKESMAS" || profil.role === "BIDAN_KOORDINATOR") {
      query = query.eq("puskesmas_id", profil.puskesmas_id!);
    } else if (profil.role === "SUPERADMIN_DINKES" && pkmDiminta) {
      query = query.eq("puskesmas_id", pkmDiminta);
    }
    if (kelurahanId) query = query.eq("kelurahan_id", kelurahanId);
    if (statusKunjungan) query = query.eq("status_kunjungan", statusKunjungan);
    if (statusKesehatan) query = query.eq("status_kesehatan", statusKesehatan);
    return query.order("waktu_krs", { ascending: false }).order("id", { ascending: false });
  };
  const semuaBaris: BarisRiwayat[] = [];
  let terpotong = false;
  for (let dari = 0; dari < 5000; dari += 500) {
    const { data } = await buatQuery().range(dari, dari + 499);
    const batch = (data ?? []) as unknown as BarisRiwayat[];
    semuaBaris.push(...batch);
    if (batch.length < 500) break;
    if (dari + 500 >= 5000) terpotong = true;
  }
  const rows = semuaBaris;
  const kelurahanTerkunci =
    profil.role === "BIDAN_KELURAHAN"
      ? master.kelurahan.find((k) => k.id === profil.kelurahan_id)?.nama_kelurahan
      : undefined;
  const opsiKelurahan = kelurahanTersedia;
  const opsiPuskesmas =
    profil.role === "SUPERADMIN_DINKES"
      ? master.puskesmas.map((p) => ({ id: p.id, nama: p.nama_puskesmas }))
      : null;

  // Semua Bidan Kelurahan aktif dalam cakupan (termasuk yang nol penugasan)
  // agar bisa dipilih dan memunculkan state kosong yang jelas.
  let queryBidan = db
    .from("users")
    .select("id, nama_lengkap, kelurahan_id, puskesmas_id")
    .eq("role", "BIDAN_KELURAHAN")
    .eq("is_active", true)
    .not("kelurahan_id", "is", null)
    .order("nama_lengkap");
  if (profil.role === "BIDAN_KELURAHAN") queryBidan = queryBidan.eq("id", profil.id);
  const { data: dataBidan } = await queryBidan;
  const idKelurahanCakupan = new Set(opsiKelurahan.map((k) => k.id));
  const idKelurahanPkm = pkmDiminta
    ? new Set(master.kelurahan.filter((k) => k.puskesmas_id === pkmDiminta).map((k) => k.id))
    : null;
  let opsiBidanMentah = (dataBidan ?? []) as {
    id: string;
    nama_lengkap: string;
    kelurahan_id: string | null;
    puskesmas_id: string | null;
  }[];
  if (profil.role === "BIDAN_KELURAHAN") {
    opsiBidanMentah = opsiBidanMentah.filter((b) => b.id === profil.id);
  } else {
    opsiBidanMentah = opsiBidanMentah.filter((b) => {
      if (profil.role === "SUPERADMIN_DINKES") {
        if (idKelurahanPkm) {
          return (b.kelurahan_id ? idKelurahanPkm.has(b.kelurahan_id) : false) || b.puskesmas_id === pkmDiminta;
        }
        return true;
      }
      return (
        (b.kelurahan_id ? idKelurahanCakupan.has(b.kelurahan_id) : false) ||
        (puskesmasSaya ? b.puskesmas_id === puskesmasSaya : false)
      );
    });
  }
  if (kelurahanId) opsiBidanMentah = opsiBidanMentah.filter((b) => b.kelurahan_id === kelurahanId);
  const opsiBidan = opsiBidanMentah.map((b) => ({ id: b.id, nama: b.nama_lengkap }));
  const ringkasanBidan = urutkanBidan(kelompokkanBidan(rows), urutan);
  const fokusBidanId =
    profil.role === "BIDAN_KELURAHAN"
      ? undefined
      : bidanDiminta &&
          (opsiBidan.some((b) => b.id === bidanDiminta) ||
            ringkasanBidan.some((r) => r.bidanId === bidanDiminta))
        ? bidanDiminta
        : undefined;
  const namaFokus = fokusBidanId
    ? (opsiBidan.find((b) => b.id === fokusBidanId)?.nama ??
      ringkasanBidan.find((r) => r.bidanId === fokusBidanId)?.nama)
    : undefined;
  const opsiBidanTampil =
    fokusBidanId && !opsiBidan.some((b) => b.id === fokusBidanId) && namaFokus
      ? [...opsiBidan, { id: fokusBidanId, nama: namaFokus }]
      : opsiBidan;
  const total = ringkasTotal(rows);
  const detailSemua = fokusBidanId ? rows.filter((r) => r.bidan_kelurahan_id === fokusBidanId) : rows;
  const totalDetail = detailSemua.length;
  const totalHalaman = Math.max(1, Math.ceil(totalDetail / PER_HALAMAN));
  const halaman = Math.min(halamanDiminta, totalHalaman);
  const detailTampil = detailSemua.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);
  const adaGlobal = rows.length > 0;
  const sekarang = Date.now();

  function buatHref(perubahan: Record<string, string | undefined>) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v !== undefined) p.set(k, v);
    for (const [k, v] of Object.entries(perubahan)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const s = p.toString();
    return s ? `/dashboard/riwayat?${s}` : "/dashboard/riwayat";
  }

  const ringkasanTotal: RingkasanBidan = total;

  return (
    <>
      <Header profil={profil} aktif="riwayat" />
      <main id="isi" className="mx-auto max-w-5xl space-y-6 px-4 pb-28 pt-6 sm:pb-12">
        <div>
          <h1 className="text-2xl font-extrabold text-tinta">Riwayat aktivitas bidan</h1>
          <p className="mt-1 text-sm text-tinta-redup">
            Beban kerja dan ketepatan kunjungan per Bidan Kelurahan, dari KRS sampai laporan selesai. Waktu WIB.
          </p>
        </div>

        <RiwayatToolbar
          mulai={mulai}
          selesai={selesai}
          puskesmas={opsiPuskesmas}
          kelurahan={profil.role === "BIDAN_KELURAHAN" ? null : opsiKelurahan.map((k) => ({ id: k.id, nama: k.nama_kelurahan, puskesmas_id: k.puskesmas_id }))}
          kelurahanTerkunci={kelurahanTerkunci}
          kelurahanTerkunciId={profil.kelurahan_id ?? undefined}
          statusKunjungan={statusKunjungan}
          statusKesehatan={statusKesehatan}
        />

        {terpotong && (
          <p role="status" className="text-sm text-tinta-redup">
            Menampilkan 5.000 ibu terbaru pada rentang ini. Aktivitas bidan yang seluruhnya lebih lama dari batas ini
            tidak akan tampil — persempit rentang tanggal untuk melihatnya.
          </p>
        )}

        <section aria-labelledby="judul-ringkasan">
          <h2 id="judul-ringkasan" className="text-lg font-extrabold text-tinta">
            Ringkasan {labelPeriode(mulai, selesai)}
          </h2>
          <div className="mt-3 grid gap-5 lg:grid-cols-[260px_1fr] lg:items-start">
            <div>
              <p className="text-5xl font-extrabold leading-none tracking-tight text-tinta tabular-nums">
                {formatPersen(ringkasanTotal.persenTepat)}
              </p>
              <p className="mt-1.5 text-sm font-bold text-tinta">tepat waktu</p>
              <p className="mt-1 text-xs text-tinta-redup">
                {ringkasanTotal.tepat} dari {ringkasanTotal.selesai} kunjungan selesai
              </p>
            </div>
            <div className="min-w-0">
              <BarKomposisi r={ringkasanTotal} className="h-3 w-full" />
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-tinta">
                <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-selat" aria-hidden="true" />{ringkasanTotal.tepat} tepat waktu</span>
                <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-kunyit" aria-hidden="true" />{ringkasanTotal.terlambat} terlambat</span>
                <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-tinta-redup/35" aria-hidden="true" />{ringkasanTotal.menunggu} menunggu kunjungan</span>
                <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-bahaya" aria-hidden="true" />{ringkasanTotal.tidak} tidak dikunjungi</span>
              </div>
              <p className="mt-2 text-xs text-tinta-redup">
                {ringkasanTotal.total} ditugaskan · {ringkasanTotal.bahaya} tanda bahaya dilaporkan · rata-rata respons {formatJam(ringkasanTotal.rataRespons)}
              </p>
            </div>
          </div>
        </section>

        {!adaGlobal && opsiBidan.length === 0 ? (
          <section className="panel p-6 text-center">
            <History className="mx-auto size-10 text-tinta-redup" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-bold text-tinta">Belum ada aktivitas</h2>
            <p className="mt-1 text-sm text-tinta-redup">Tidak ada penugasan ibu pada rentang dan filter ini.</p>
          </section>
        ) : (
          <>
            {adaGlobal && (
            <section aria-labelledby="judul-beban">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 id="judul-beban" className="text-lg font-extrabold text-tinta">Beban per bidan</h2>
                  <p className="mt-1 text-sm text-tinta-redup">
                    {labelPeriode(mulai, selesai)} · {ringkasanBidan.length} bidan dalam cakupan ini. Klik nama bidan untuk melihat rincian pasiennya.
                  </p>
                </div>
                <PilihUrut nilai={urutan} />
              </div>

              <div className="panel mt-3 hidden overflow-hidden lg:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs font-semibold text-tinta-redup">
                      <th scope="col" className="px-4 py-3 text-left">Bidan</th>
                      <th scope="col" className="px-3 py-3 text-right">Ditugaskan</th>
                      <th scope="col" className="px-3 py-3 text-right">Tepat waktu</th>
                      <th scope="col" className="px-3 py-3 text-right">Terlambat</th>
                      <th scope="col" className="px-3 py-3 text-right">Menunggu</th>
                      <th scope="col" className="px-3 py-3 text-right">Tidak dikunjungi</th>
                      <th scope="col" className="px-3 py-3 text-right">Tanda bahaya</th>
                      <th scope="col" className="px-4 py-3 text-right">Rata² respons</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-garis">
                    {ringkasanBidan.map((r) => {
                      const fokus = !!r.bidanId && fokusBidanId === r.bidanId;
                      return (
                        <tr key={r.kunci} className={fokus ? "bg-selat-50" : ""}>
                          <th scope="row" className="px-4 py-3 text-left align-middle font-semibold">
                            {r.bidanId ? (
                              <h3 className="text-sm font-bold leading-snug">
                                <Link
                                  href={buatHref({ bidan_id: r.bidanId, page: undefined })}
                                  aria-current={fokus ? "true" : undefined}
                                  className="text-left text-selat-tua underline-offset-4 hover:underline"
                                >
                                  {r.nama}
                                </Link>
                              </h3>
                            ) : (
                              <span className="text-sm font-bold text-tinta">{r.nama}</span>
                            )}
                            <BarKomposisi r={r} className="mt-1.5 h-1.5 w-full max-w-40" />
                          </th>
                          <td className="px-3 py-3 text-right tabular-nums">{r.total}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{teksTepatWaktu(r)}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{r.terlambat}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{r.menunggu}</td>
                          <td className={`px-3 py-3 text-right tabular-nums ${r.tidak > 0 ? "font-bold text-bahaya" : ""}`}>{r.tidak}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{r.bahaya}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatJam(r.rataRespons)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t border-garis font-bold text-tinta">
                    <tr>
                      <td className="px-4 py-3">Total</td>
                      <td className="px-3 py-3 text-right tabular-nums">{ringkasanTotal.total}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{teksTepatWaktu(ringkasanTotal)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{ringkasanTotal.terlambat}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{ringkasanTotal.menunggu}</td>
                      <td className={`px-3 py-3 text-right tabular-nums ${ringkasanTotal.tidak > 0 ? "text-bahaya" : ""}`}>{ringkasanTotal.tidak}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{ringkasanTotal.bahaya}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatJam(ringkasanTotal.rataRespons)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <ul className="mt-3 space-y-2 lg:hidden">
                {ringkasanBidan.map((r) => {
                  const fokus = !!r.bidanId && fokusBidanId === r.bidanId;
                  const isi = (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-sm font-bold text-tinta">
                          {r.bidanId ? (
                            <Link
                              href={buatHref({ bidan_id: r.bidanId, page: undefined })}
                              aria-current={fokus ? "true" : undefined}
                              className="text-selat-tua underline-offset-4 hover:underline"
                            >
                              {r.nama}
                            </Link>
                          ) : r.nama}
                        </h3>
                        <span className="shrink-0 text-xs font-semibold text-tinta-redup">{r.total} ditugaskan</span>
                      </div>
                      <BarKomposisi r={r} className="mt-2 h-1.5 w-full" />
                      <p className="mt-2 text-xs text-tinta-redup">
                        {r.tepat}{r.selesai ? ` tepat (${r.persenTepat}%)` : " tepat"} · {r.terlambat} terlambat · {r.menunggu} menunggu
                      </p>
                      <p className="mt-1 text-xs text-tinta-redup">
                        {r.tidak} tidak dikunjungi · {r.bahaya} bahaya · respons {formatJam(r.rataRespons)}
                      </p>
                    </>
                  );
                  return (
                    <li key={r.kunci} className={`rounded-[1.25rem] border border-garis p-4 ${fokus ? "bg-selat-50" : "bg-white"}`}>
                      {isi}
                    </li>
                  );
                })}
              </ul>
            </section>
            )}

            <section aria-labelledby="judul-rincian">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 id="judul-rincian" className="text-lg font-extrabold text-tinta">Rincian pasien</h2>
                  <p className="mt-1 text-sm text-tinta-redup">
                    {profil.role === "BIDAN_KELURAHAN"
                      ? `Aktivitas saya · ${totalDetail} pasien`
                      : fokusBidanId
                        ? `${sebutanBidan(namaFokus ?? "-")} · ${totalDetail} pasien`
                        : `Semua bidan · ${totalDetail} pasien`}{" "}
                    · urut kepulangan terbaru
                  </p>
                </div>
                {profil.role !== "BIDAN_KELURAHAN" && (
                  <PilihBidan opsi={opsiBidanTampil} nilai={fokusBidanId ?? ""} />
                )}
              </div>

              {detailTampil.length === 0 ? (
                <div className="panel mt-3 p-6 text-center">
                  <h3 className="text-base font-bold text-tinta">Belum ada penugasan pada rentang ini</h3>
                  <p className="mt-1 text-sm text-tinta-redup">
                    {fokusBidanId && namaFokus
                      ? `${sebutanBidan(namaFokus)} tidak memiliki ibu yang ditugaskan pada cakupan filter saat ini.`
                      : "Tidak ada pasien yang cocok dengan cakupan filter saat ini."}
                  </p>
                </div>
              ) : (
                <div className="panel mt-3 overflow-hidden">
                  <ul className="divide-y divide-garis">
                    {detailTampil.map((r) => {
                      const gejala = [
                        r.laporan?.perdarahan_abnormal && "Perdarahan banyak",
                        r.laporan?.nyeri_perut_hebat && "Nyeri perut hebat",
                        r.laporan?.luka_berbau_infeksi && "Luka berbau/infeksi",
                        r.laporan?.pusing_muntah_lemas && "Pusing/muntah/lemas",
                      ].filter(Boolean);
                      const labelBidan = sebutanBidan(r.bidan?.nama_lengkap ?? "belum ada");
                      return (
                        <li key={r.id} className="p-4 sm:px-5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link href={`/dashboard/pasien/${r.id}`} className="tautan font-semibold text-tinta">
                              {r.nama_ibu}
                            </Link>
                            <Badge status={r.status_kunjungan} />
                            <Badge status={r.status_kesehatan} />
                          </div>
                          <p className="mt-1.5 text-sm text-tinta-redup">
                            {r.kelurahan?.nama_kelurahan ?? "Kelurahan tidak tercatat"} · {labelBidan} · Ditugaskan{" "}
                            {formatWaktu(r.waktu_krs)} · Batas {formatWaktu(r.deadline_sla)}
                            {r.laporan ? ` · Selesai ${formatWaktu(r.laporan.waktu_kunjungan)}` : ""}
                          </p>
                          <BarSla r={r} sekarang={sekarang} />
                          {r.laporan && gejala.length > 0 && (
                            <p className="mt-1.5 text-sm text-bahaya">Tanda bahaya: {gejala.join(", ")}</p>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  {totalDetail > PER_HALAMAN && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-garis p-4 sm:px-5">
                      {halaman > 1 ? (
                        <Link href={buatHref({ page: String(halaman - 1) })} className="btn-secondary min-h-11 px-4 py-2 text-sm">
                          Sebelumnya
                        </Link>
                      ) : (
                        <span className="inline-flex min-h-11 items-center rounded-xl border border-garis bg-kapas px-4 py-2 text-sm font-semibold text-tinta-redup/60">
                          Sebelumnya
                        </span>
                      )}
                      <span className="text-sm text-tinta-redup">
                        {(halaman - 1) * PER_HALAMAN + 1}–{Math.min(halaman * PER_HALAMAN, totalDetail)} dari {totalDetail}
                      </span>
                      {halaman < totalHalaman ? (
                        <Link href={buatHref({ page: String(halaman + 1) })} className="btn-secondary min-h-11 px-4 py-2 text-sm">
                          Berikutnya
                        </Link>
                      ) : (
                        <span className="inline-flex min-h-11 items-center rounded-xl border border-garis bg-kapas px-4 py-2 text-sm font-semibold text-tinta-redup/60">
                          Berikutnya
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
