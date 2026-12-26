import { Header } from "@/components/header";
import { wajibLogin, type Profil } from "@/lib/auth";
import { ambilAlertAktif, ambilAnalitik, ambilAntreanKunjungan, ambilDaftarPasien, filterBawaan, type Filter } from "@/lib/data/dashboard";
import { ambilUpayaTerakhir } from "@/lib/data/upaya-kunjungan";
import { ambilMasterFaskes, type MasterFaskes } from "@/lib/data/master";
import { createClient } from "@/lib/supabase/server";
import { TANGGAL, UUID } from "@/lib/validasi";
import { TampilanDashboard } from "./tampilan";

// Bidan kelurahan terikat ke satu kelurahan; cakupan kerjanya seluruh puskesmas kelurahan itu.
const puskesmasBidan = (p: Profil, m: MasterFaskes) => m.kelurahan.find((x) => x.id === p.kelurahan_id)?.puskesmas_id;

// Nama wilayah yang dicakup data pengguna, diambil dari tabel master yang sudah dimuat.
function namaCakupan(p: Profil, m: MasterFaskes) {
  if (p.role === "SUPERADMIN_DINKES") return "Dinas Kesehatan Kota Surabaya";
  if (p.role === "KEPALA_PUSKESMAS" || p.role === "BIDAN_KOORDINATOR") return m.puskesmas.find((x) => x.id === p.puskesmas_id)?.nama_puskesmas ?? "Puskesmas";
  if (p.role === "BIDAN_KELURAHAN") return m.puskesmas.find((x) => x.id === puskesmasBidan(p, m))?.nama_puskesmas ?? "Puskesmas";
  return m.rs.find((x) => x.id === p.rumah_sakit_id)?.nama_rs ?? "Rumah sakit";
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const bawaan = filterBawaan();
  const filter: Filter = {
    mulai: TANGGAL.test(q.start_date ?? "") ? q.start_date! : bawaan.mulai,
    selesai: TANGGAL.test(q.end_date ?? "") ? q.end_date! : bawaan.selesai,
    puskesmas_id: UUID.test(q.puskesmas_id ?? "") ? q.puskesmas_id : undefined,
    kelurahan_id: UUID.test(q.kelurahan_id ?? "") ? q.kelurahan_id : undefined,
  };

  const profil = await wajibLogin();
  const db = await createClient();
  const token = profil.role === "BIDAN_KELURAHAN"; // token hanya untuk Bidan Kelurahan
  const [{ metrics, chart_series }, daftar, antrean, alerts, master, upaya] = await Promise.all([
    ambilAnalitik(db, filter),
    // shortcut: 500 baris terbaru per periode, disaring di browser; pindah ke paginasi server bila periode > 500 pasien.
    ambilDaftarPasien(db, filter, { halaman: 1, perHalaman: 500, sertakanToken: token }),
    ambilAntreanKunjungan(db, filter, token),
    ambilAlertAktif(db),
    ambilMasterFaskes(),
    ambilUpayaTerakhir(db),
  ]);

  const bisaPilihPuskesmas = profil.role === "SUPERADMIN_DINKES" || profil.role === "BIDAN_RS";
  const puskesmasSaya = profil.role === "BIDAN_KELURAHAN" ? puskesmasBidan(profil, master) : profil.puskesmas_id;
  const kelurahan = master.kelurahan.filter((k) => !["KEPALA_PUSKESMAS", "BIDAN_KOORDINATOR", "BIDAN_KELURAHAN"].includes(profil.role) || k.puskesmas_id === puskesmasSaya);
  const cakupan = namaCakupan(profil, master);
  const jam = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Jakarta", hour: "numeric", hourCycle: "h23" }));
  const salam = jam < 11 ? "Selamat pagi" : jam < 15 ? "Selamat siang" : jam < 18 ? "Selamat sore" : "Selamat malam";

  return (
    <>
      <Header profil={profil} aktif="dashboard" />
      <TampilanDashboard
        nama={profil.nama_lengkap}
        salam={salam}
        role={profil.role}
        idSaya={profil.id}
        cakupan={cakupan}
        diperbarui={new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}
        filter={{ mulai: filter.mulai, selesai: filter.selesai }}
        metrics={metrics}
        chart_series={chart_series}
        pasien={daftar.rows}
        totalPasien={daftar.total}
        antrean={antrean}
        upaya={upaya}
        alerts={alerts}
        puskesmas={bisaPilihPuskesmas ? master.puskesmas.map((p) => ({ id: p.id, nama: p.nama_puskesmas })) : null}
        kelurahan={kelurahan.map((k) => ({ id: k.id, nama: k.nama_kelurahan, puskesmas_id: k.puskesmas_id }))}
      />
    </>
  );
}
