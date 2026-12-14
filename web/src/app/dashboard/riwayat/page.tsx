import Link from "next/link";
import { redirect } from "next/navigation";
import { History } from "lucide-react";
import { Badge } from "@/components/badge";
import { Header } from "@/components/header";
import { wajibLogin } from "@/lib/auth";
import { filterBawaan } from "@/lib/data/dashboard";
import { ambilMasterFaskes } from "@/lib/data/master";
import { createClient } from "@/lib/supabase/server";
import { filterTanggalSchema, TANGGAL, UUID } from "@/lib/validasi";
import { formatWaktu } from "@/lib/wa/template";

export const metadata = { title: "Riwayat aktivitas bidan — SI-NIFA" };

type Baris = {
  id: string;
  nama_ibu: string;
  waktu_krs: string;
  deadline_sla: string;
  status_kunjungan: string;
  status_kesehatan: string;
  bidan_kelurahan_id: string | null;
  bidan: { nama_lengkap: string } | null;
  kelurahan: { nama_kelurahan: string } | null;
  laporan: {
    waktu_kunjungan: string;
    durasi_jam_sejak_krs: number | null;
    perdarahan_abnormal: boolean;
    nyeri_perut_hebat: boolean;
    luka_berbau_infeksi: boolean;
    pusing_muntah_lemas: boolean;
  } | null;
};

const STATUS_KESEHATAN = ["SEHAT", "KOMPLIKASI", "TANDA_BAHAYA"] as const;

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
  const rentang = filterTanggalSchema.safeParse({
    mulai: TANGGAL.test(q.mulai ?? "") ? q.mulai : bawaan.mulai,
    selesai: TANGGAL.test(q.selesai ?? "") ? q.selesai : bawaan.selesai,
  });
  const { mulai, selesai } = rentang.success ? rentang.data : bawaan;
  const kelurahanId = UUID.test(q.kelurahan_id ?? "") ? q.kelurahan_id : undefined;
  const status = (STATUS_KESEHATAN as readonly string[]).includes(q.status ?? "") ? q.status : undefined;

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
    }
    if (kelurahanId) query = query.eq("kelurahan_id", kelurahanId);
    if (status) query = query.eq("status_kesehatan", status);
    return query.order("waktu_krs", { ascending: false }).order("id", { ascending: false });
  };
  const semuaBaris: Baris[] = [];
  let terpotong = false;
  for (let dari = 0; dari < 5000; dari += 500) {
    const { data } = await buatQuery().range(dari, dari + 499);
    const batch = (data ?? []) as unknown as Baris[];
    semuaBaris.push(...batch);
    if (batch.length < 500) break;
    if (dari + 500 >= 5000) terpotong = true;
  }
  const rows = semuaBaris;
  const master = await ambilMasterFaskes();

  const perBidan = new Map<string, { kunci: string; nama: string; rows: Baris[] }>();
  for (const r of rows) {
    const kunci = r.bidan_kelurahan_id ?? `tanpa-bidan:${r.bidan?.nama_lengkap ?? "Belum ada bidan"}`;
    const grup = perBidan.get(kunci) ?? { kunci, nama: r.bidan?.nama_lengkap ?? "Belum ada bidan", rows: [] };
    grup.rows.push(r);
    perBidan.set(kunci, grup);
  }
  const grupList = [...perBidan.values()].sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  const puskesmasSaya =
    profil.role === "BIDAN_KELURAHAN"
      ? master.kelurahan.find((k) => k.id === profil.kelurahan_id)?.puskesmas_id
      : profil.puskesmas_id;
  const opsiKelurahan = master.kelurahan.filter(
    (k) => profil.role === "SUPERADMIN_DINKES" || !puskesmasSaya || k.puskesmas_id === puskesmasSaya,
  );

  return (
    <>
      <Header profil={profil} aktif="riwayat" />
      <main id="isi" className="mx-auto max-w-5xl space-y-4 px-4 pb-28 pt-6 sm:pb-12">
        <div>
          <h1 className="text-2xl font-extrabold text-tinta">Riwayat aktivitas bidan</h1>
          <p className="mt-1 text-sm text-tinta-redup">
            Penugasan sampai laporan selesai per Bidan Kelurahan, dari kepulangan ibu dalam rentang terpilih. Bukan riwayat
            satu ibu — untuk itu buka data ibunya.
          </p>
        </div>

        <form method="get" className="panel grid gap-3 p-4 sm:grid-cols-4 sm:p-5">
          <label className="block text-sm font-semibold text-tinta">
            Mulai
            <input type="date" name="mulai" defaultValue={mulai} className="input mt-1.5" />
          </label>
          <label className="block text-sm font-semibold text-tinta">
            Sampai
            <input type="date" name="selesai" defaultValue={selesai} className="input mt-1.5" />
          </label>
          <label className="block text-sm font-semibold text-tinta">
            Kelurahan
            <select name="kelurahan_id" defaultValue={kelurahanId ?? ""} className="input mt-1.5">
              <option value="">Semua kelurahan</option>
              {opsiKelurahan.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama_kelurahan}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-tinta">
            Status kesehatan
            <select name="status" defaultValue={status ?? ""} className="input mt-1.5">
              <option value="">Semua status</option>
              <option value="SEHAT">Sehat</option>
              <option value="KOMPLIKASI">Komplikasi</option>
              <option value="TANDA_BAHAYA">Tanda bahaya</option>
            </select>
          </label>
          <button className="btn-primary sm:col-span-4 sm:w-auto">Tampilkan</button>
        </form>

        {terpotong && (
          <p role="status" className="text-sm text-tinta-redup">
            Menampilkan 5.000 ibu terbaru pada rentang ini. Aktivitas bidan yang seluruhnya lebih lama dari batas ini
            tidak akan tampil — persempit rentang tanggal untuk melihatnya.
          </p>
        )}

        {grupList.length === 0 ? (
          <section className="panel p-6 text-center">
            <History className="mx-auto size-10 text-tinta-redup" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-bold text-tinta">Belum ada aktivitas</h2>
            <p className="mt-1 text-sm text-tinta-redup">Tidak ada penugasan ibu pada rentang dan filter ini.</p>
          </section>
        ) : (
          grupList.map((grup) => {
            const selesaiCount = grup.rows.filter((r) => r.status_kunjungan.startsWith("VISITED")).length;
            const terlambat = grup.rows.filter((r) => r.status_kunjungan === "VISITED_LATE").length;
            const belum = grup.rows.length - selesaiCount;
            const bahaya = grup.rows.filter((r) => r.status_kesehatan === "TANDA_BAHAYA").length;
            return (
              <section key={grup.kunci} className="panel overflow-hidden">
                <header className="border-b border-garis p-4 sm:p-5">
                  <h2 className="text-lg font-bold text-tinta">{grup.nama}</h2>
                  <p className="mt-1 text-sm text-tinta-redup">
                    {grup.rows.length} ditugaskan · {selesaiCount} selesai ({terlambat} terlambat) · {belum} belum · {bahaya} tanda
                    bahaya
                  </p>
                </header>
                <ul className="divide-y divide-garis">
                  {grup.rows.map((r) => {
                    const gejala = [
                      r.laporan?.perdarahan_abnormal && "Perdarahan banyak",
                      r.laporan?.nyeri_perut_hebat && "Nyeri perut hebat",
                      r.laporan?.luka_berbau_infeksi && "Luka berbau/infeksi",
                      r.laporan?.pusing_muntah_lemas && "Pusing/muntah/lemas",
                    ].filter(Boolean);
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
                          {r.kelurahan?.nama_kelurahan ?? "Kelurahan tidak tercatat"} · Ditugaskan {formatWaktu(r.waktu_krs)} · Batas{" "}
                          {formatWaktu(r.deadline_sla)}
                          {r.laporan
                            ? ` · Selesai ${formatWaktu(r.laporan.waktu_kunjungan)}${r.laporan.durasi_jam_sejak_krs != null ? ` (${Number(r.laporan.durasi_jam_sejak_krs).toFixed(1).replace(".", ",")} jam setelah pulang)` : ""}`
                            : ""}
                        </p>
                        {r.laporan && (
                          <p className="mt-0.5 text-sm text-tinta-redup">
                            {gejala.length ? `Tanda bahaya: ${gejala.join(", ")}` : "Tidak ada tanda bahaya"}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })
        )}
      </main>
    </>
  );
}
