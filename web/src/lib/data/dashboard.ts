import type { SupabaseClient } from "@supabase/supabase-js";
import { rapikanCari } from "@/lib/cari";
import { dekripsiBanyak } from "@/lib/kripto";
import { ambilJadwalBanyak, jadwalDariLegacy, type JadwalAktif } from "@/lib/data/jadwal-kontrol";

// Data dashboard (PRD 8 & 9.4). Selalu memakai klien pengguna, sehingga RLS membatasi
// cakupan otomatis: Dinkes = kota, Kepala Puskesmas = puskesmas, Bidan Koordinator = puskesmas, Bidan Kelurahan = puskesmasnya, Bidan RS = RS-nya.

export type Filter = { mulai: string; selesai: string; puskesmas_id?: string; kelurahan_id?: string };

export type Metrics = {
  total_dipulangkan: number;
  kunjungan_tepat_waktu: number;
  persentase_tepat_waktu: number;
  menunggu_kunjungan: number;
  tidak_dikunjungi: number;
  kunjungan_terlambat: number;
  komplikasi: number;
  tanda_bahaya: number;
  meninggal: number;
  sehat: number;
  dirawat_kembali: number;
};

export type TitikGrafik = { tanggal: string; dipulangkan: number; tepat_waktu: number; tidak_kunjungan: number; terlambat: number };

export type BarisPasien = {
  id: string;
  nama_ibu: string;
  alamat_lengkap: string;
  no_whatsapp_ibu: string;
  waktu_krs: string;
  deadline_sla: string;
  status_kunjungan: string;
  status_kesehatan: string;
  bidan_kelurahan_id: string | null;
  bidan: { nama_lengkap: string } | null;
  token_kunjungan?: string;
  kelurahan: { nama_kelurahan: string } | null;
  puskesmas: { nama_puskesmas: string } | null;
  puskesmas_id?: string | null;
  puskesmas_asal_id?: string | null;
  rs_asal_id?: string | null;
  jadwal_kunjungan_ulang?: string | null;
  faskes_kunjungan_ulang?: string | null;
  rs_kunjungan_ulang_id?: string | null;
  rs_tujuan?: { nama_rs: string } | null;
  rs_asal?: { nama_rs: string } | null;
  jadwal_kontrol?: JadwalAktif | null;
};

export type OpsiDaftarPasien = {
  halaman: number;
  perHalaman: number;
  kategori?: Kategori;
  cari?: string;
  sertakanToken?: boolean;
};

export type HasilDaftarPasien = { rows: BarisPasien[]; total: number };

export type RingkasanAntrean = {
  tampil: BarisPasien[];
  jumlah: number;
  mendesak: number;
  tanpaBidan: number;
  milikRekan: number;
};

export type LingkupAsal = { kolom: "puskesmas_id" | "rs_asal_id"; id: string } | null;

export type AlertAktif = {
  id: string;
  jenis_masalah: string;
  waktu_laporan: string;
  discharge: {
    id: string;
    nama_ibu: string;
    alamat_lengkap: string;
    no_whatsapp_ibu: string;
    dihapus_pada: string | null;
    puskesmas_id?: string | null;
    rs_asal_id?: string | null;
  } | null;
};

const WIB = "+07:00";

export function tanggalWIB(d: Date | string) {
  return new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

export function filterBawaan(): Filter {
  const selesai = new Date();
  const mulai = new Date(selesai.getTime() - 29 * 86_400_000);
  return { mulai: tanggalWIB(mulai), selesai: tanggalWIB(selesai) };
}

function batasAkhir(selesai: string) {
  return new Date(new Date(`${selesai}T00:00:00${WIB}`).getTime() + 86_400_000).toISOString();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function terapkanFilter<Q extends { gte: any; lt: any; eq: any; is: any }>(q: Q, f: Filter): Q {
  q = q.is("dihapus_pada", null).gte("waktu_krs", `${f.mulai}T00:00:00${WIB}`).lt("waktu_krs", batasAkhir(f.selesai));
  if (f.puskesmas_id) q = q.eq("puskesmas_id", f.puskesmas_id);
  if (f.kelurahan_id) q = q.eq("kelurahan_id", f.kelurahan_id);
  return q;
}

export async function ambilAnalitik(db: SupabaseClient, f: Filter): Promise<{ metrics: Metrics; chart_series: TitikGrafik[] }> {
  // 1. Prioritaskan agregasi native di PostgreSQL via Supabase RPC (jauh lebih hemat memori & cepat).
  try {
    const { data: rpcData, error: rpcError } = await db.rpc("hitung_analitik_dashboard", {
      p_mulai: `${f.mulai}T00:00:00${WIB}`,
      p_selesai: batasAkhir(f.selesai),
      p_puskesmas: f.puskesmas_id ?? null,
      p_kelurahan: f.kelurahan_id ?? null,
    });
    if (!rpcError && rpcData?.metrics) {
      return rpcData as { metrics: Metrics; chart_series: TitikGrafik[] };
    }
  } catch {
    // Fallback otomatis bila migrasi RPC belum di-push pada instance Supabase lokal/uji
  }

  // 2. Fallback in-memory untuk kompatibilitas lingkungan yang belum menjalankan migrasi
  const { data, error } = await terapkanFilter(
    db.from("tr_discharge").select("waktu_krs, status_kunjungan, status_kesehatan"),
    f,
  ).limit(10_000);
  if (error) throw error;
  const rows = data ?? [];

  const hitung = (k: "status_kunjungan" | "status_kesehatan", v: string) => rows.filter((r) => r[k] === v).length;
  const total = rows.length;
  const tepat = hitung("status_kunjungan", "VISITED_ON_TIME");

  const metrics: Metrics = {
    total_dipulangkan: total,
    kunjungan_tepat_waktu: tepat,
    persentase_tepat_waktu: total ? Math.round((tepat / total) * 1000) / 10 : 0,
    menunggu_kunjungan: hitung("status_kunjungan", "PENDING"),
    tidak_dikunjungi: hitung("status_kunjungan", "NOT_VISITED"),
    kunjungan_terlambat: hitung("status_kunjungan", "VISITED_LATE"),
    komplikasi: hitung("status_kesehatan", "KOMPLIKASI"),
    tanda_bahaya: hitung("status_kesehatan", "TANDA_BAHAYA"),
    meninggal: hitung("status_kesehatan", "MENINGGAL"),
    sehat: hitung("status_kesehatan", "SEHAT"),
    dirawat_kembali: hitung("status_kesehatan", "DIRAWAT_KEMBALI"),
  };

  // Satu titik per hari pada rentang filter, termasuk hari tanpa data.
  const perHari = new Map<string, TitikGrafik>();
  for (let t = new Date(`${f.mulai}T00:00:00${WIB}`); tanggalWIB(t) <= f.selesai; t = new Date(t.getTime() + 86_400_000)) {
    const tanggal = tanggalWIB(t);
    perHari.set(tanggal, { tanggal, dipulangkan: 0, tepat_waktu: 0, tidak_kunjungan: 0, terlambat: 0 });
  }
  for (const r of rows) {
    const titik = perHari.get(tanggalWIB(r.waktu_krs));
    if (!titik) continue;
    titik.dipulangkan++;
    if (r.status_kunjungan === "VISITED_ON_TIME") titik.tepat_waktu++;
    if (r.status_kunjungan === "NOT_VISITED") titik.tidak_kunjungan++;
    if (r.status_kunjungan === "VISITED_LATE") titik.terlambat++;
  }

  return { metrics, chart_series: [...perHari.values()] };
}

// Kategori tab detail = indikator PRD 8.1; nilainya kolom & status yang difilter.
export const KATEGORI = {
  tepat_waktu: ["status_kunjungan", "VISITED_ON_TIME"],
  tidak_dikunjungi: ["status_kunjungan", "NOT_VISITED"],
  terlambat: ["status_kunjungan", "VISITED_LATE"],
  menunggu: ["status_kunjungan", "PENDING"],
  komplikasi: ["status_kesehatan", "KOMPLIKASI"],
  tanda_bahaya: ["status_kesehatan", "TANDA_BAHAYA"],
  meninggal: ["status_kesehatan", "MENINGGAL"],
  sehat: ["status_kesehatan", "SEHAT"],
  dirawat_kembali: ["status_kesehatan", "DIRAWAT_KEMBALI"],
} as const;
export type Kategori = keyof typeof KATEGORI;

const KOLOM_PASIEN = "id, nama_ibu, alamat_lengkap, no_whatsapp_ibu, waktu_krs, deadline_sla, status_kunjungan, status_kesehatan, bidan_kelurahan_id, bidan:users!tr_discharge_bidan_kelurahan_id_fkey(nama_lengkap), kelurahan:m_kelurahan(nama_kelurahan), puskesmas:m_puskesmas!tr_discharge_puskesmas_id_fkey(nama_puskesmas), puskesmas_id, puskesmas_asal_id, rs_asal_id, jadwal_kunjungan_ulang, faskes_kunjungan_ulang, rs_kunjungan_ulang_id, rs_tujuan:m_rumah_sakit!tr_discharge_rs_kunjungan_ulang_id_fkey(nama_rs), rs_asal:m_rumah_sakit!tr_discharge_rs_asal_id_fkey(nama_rs)";

function queryPasien(db: SupabaseClient, f: Filter, kategori?: Kategori, sertakanToken = false, denganCount = false) {
  const kolom = sertakanToken ? `${KOLOM_PASIEN}, token_kunjungan` : KOLOM_PASIEN;
  let q = terapkanFilter(db.from("tr_discharge").select(kolom, denganCount ? { count: "exact" } : undefined), f);
  if (kategori) q = q.eq(KATEGORI[kategori][0], KATEGORI[kategori][1]);
  return q;
}

// Cari teks pada kolom pasien dan nama wilayah/bidan yang ditampilkan di tabel.
// ID hasil pencarian master dipakai dalam OR filter agar tetap satu query berhalaman.
async function filterCari(db: SupabaseClient, cari: string) {
  const kata = rapikanCari(cari);
  if (!kata) return undefined;
  const pola = `%${kata}%`;
  const [kelurahan, puskesmas, bidan] = await Promise.all([
    db.from("m_kelurahan").select("id").ilike("nama_kelurahan", pola),
    db.from("m_puskesmas").select("id").ilike("nama_puskesmas", pola),
    db.from("users").select("id").eq("role", "BIDAN_KELURAHAN").ilike("nama_lengkap", pola),
  ]);
  if (kelurahan.error) throw kelurahan.error;
  if (puskesmas.error) throw puskesmas.error;
  if (bidan.error) throw bidan.error;

  const terkuot = `"${pola}"`;
  const kondisi = [`nama_ibu.ilike.${terkuot}`, `alamat_lengkap.ilike.${terkuot}`];
  const idKelurahan = (kelurahan.data ?? []).map((r) => r.id as string);
  const idPuskesmas = (puskesmas.data ?? []).map((r) => r.id as string);
  const idBidan = (bidan.data ?? []).map((r) => r.id as string);
  if (idKelurahan.length) kondisi.push(`kelurahan_id.in.(${idKelurahan.join(",")})`);
  if (idPuskesmas.length) kondisi.push(`puskesmas_id.in.(${idPuskesmas.join(",")})`);
  if (idBidan.length) kondisi.push(`bidan_kelurahan_id.in.(${idBidan.join(",")})`);
  return kondisi.join(",");
}

async function dekripsiWaPasien(db: SupabaseClient, rows: BarisPasien[]) {
  const wa = await dekripsiBanyak(db, rows.map((r) => r.no_whatsapp_ibu));
  rows.forEach((r, i) => {
    r.no_whatsapp_ibu = wa[i];
  });
}

async function lengkapiJadwalPasien(db: SupabaseClient, rows: BarisPasien[]) {
  const { aktif, berriwayat } = await ambilJadwalBanyak(db, rows.map((r) => r.id));
  for (const r of rows) {
    const legacy = {
      jadwal_kunjungan_ulang: r.jadwal_kunjungan_ulang ?? null,
      faskes_kunjungan_ulang: r.faskes_kunjungan_ulang ?? null,
      rs_kunjungan_ulang_id: r.rs_kunjungan_ulang_id ?? null,
      rs_asal_id: r.rs_asal_id ?? null,
      puskesmas_id: r.puskesmas_id ?? null,
      rs_tujuan: r.rs_tujuan ?? null,
      rs: r.rs_asal ?? null,
      puskesmas: r.puskesmas,
    };
    r.jadwal_kontrol = aktif.get(r.id) ?? (berriwayat.has(r.id) ? null : jadwalDariLegacy(legacy));
  }
}

export async function ambilDaftarPasien(db: SupabaseClient, f: Filter, opsi: OpsiDaftarPasien): Promise<HasilDaftarPasien> {
  const perHalaman = Math.max(1, Math.min(opsi.perHalaman, 500));
  const halaman = Math.max(1, opsi.halaman);
  const awal = (halaman - 1) * perHalaman;
  let query = queryPasien(db, f, opsi.kategori, opsi.sertakanToken, true);
  const cari = await filterCari(db, opsi.cari ?? "");
  if (cari) query = query.or(cari);
  const { data, error, count } = await query
    .order("waktu_krs", { ascending: false })
    .order("id", { ascending: false })
    .range(awal, awal + perHalaman - 1)
    .returns<BarisPasien[]>();
  if (error) throw error;
  const rows = data ?? [];
  await dekripsiWaPasien(db, rows);
  await lengkapiJadwalPasien(db, rows);
  return { rows, total: count ?? 0 };
}

const JAM_MS = 3_600_000;

function queryAntrean(
  db: SupabaseClient,
  f: Filter,
  fokusBidanId: string | undefined,
  kolom: string,
  opsi?: { count: "exact"; head: boolean },
  lingkup?: LingkupAsal,
) {
  let q = db
    .from("tr_discharge")
    .select(kolom, opsi)
    .is("dihapus_pada", null)
    .in("status_kunjungan", ["PENDING", "NOT_VISITED"]);
  if (f.puskesmas_id) q = q.eq("puskesmas_id", f.puskesmas_id);
  if (f.kelurahan_id) q = q.eq("kelurahan_id", f.kelurahan_id);
  if (fokusBidanId) q = q.eq("bidan_kelurahan_id", fokusBidanId);
  if (lingkup) q = q.eq(lingkup.kolom, lingkup.id);
  return q;
}

// Antrean kunjungan tidak dibatasi filter tanggal: pasien yang belum dikunjungi tetap tampil
// meski pulang sebelum rentang dashboard (paling mendesak/terlambat di atas).
// Halaman hanya butuh 6 baris teratas + hitungan; jangan kirim seluruh antrean ke browser.
export async function ambilAntreanKunjungan(
  db: SupabaseClient,
  f: Filter,
  opsi: { fokusBidanId?: string; sertakanToken?: boolean; lingkupAsal?: LingkupAsal } = {},
): Promise<RingkasanAntrean> {
  const { fokusBidanId, sertakanToken = false, lingkupAsal = null } = opsi;
  const hitung = (fokus: string | undefined) =>
    queryAntrean(db, f, fokus, "id", { count: "exact", head: true }, lingkupAsal);
  const [utama, seluruh, mendesak, tanpaBidan, tampil] = await Promise.all([
    hitung(fokusBidanId),
    fokusBidanId ? hitung(undefined) : Promise.resolve(null),
    hitung(fokusBidanId).lt("deadline_sla", new Date(Date.now() + 12 * JAM_MS).toISOString()),
    fokusBidanId ? Promise.resolve(null) : hitung(undefined).is("bidan_kelurahan_id", null),
    queryAntrean(db, f, fokusBidanId, sertakanToken ? `${KOLOM_PASIEN}, token_kunjungan` : KOLOM_PASIEN, undefined, lingkupAsal)
      .order("deadline_sla", { ascending: true })
      .limit(6)
      .returns<BarisPasien[]>(),
  ]);
  if (utama.error) throw utama.error;
  if (seluruh?.error) throw seluruh.error;
  if (mendesak.error) throw mendesak.error;
  if (tanpaBidan?.error) throw tanpaBidan.error;
  if (tampil.error) throw tampil.error;
  const rows = tampil.data ?? [];
  await dekripsiWaPasien(db, rows);
  const jumlah = utama.count ?? 0;
  const total = seluruh?.count ?? jumlah;
  return {
    tampil: rows,
    jumlah,
    mendesak: mendesak.count ?? 0,
    tanpaBidan: tanpaBidan?.count ?? 0,
    milikRekan: Math.max(0, total - jumlah),
  };
}

// Ekspor butuh seluruh baris, bukan satu halaman. PostgREST membatasi jumlah baris
// per request, jadi ambil per 1.000 baris sampai habis.
export async function ambilSemuaPasien(db: SupabaseClient, f: Filter, kategori?: Kategori): Promise<BarisPasien[]> {
  const ukuran = 1000;
  const rows: BarisPasien[] = [];
  for (let awal = 0; ; awal += ukuran) {
    const { data, error } = await queryPasien(db, f, kategori)
      .order("waktu_krs", { ascending: false })
      .range(awal, awal + ukuran - 1)
      .returns<BarisPasien[]>();
    if (error) throw error;
    if (!data?.length) break;
    rows.push(...data);
    if (data.length < ukuran) break;
  }
  await dekripsiWaPasien(db, rows);
  return rows;
}

export async function ambilAlertAktif(db: SupabaseClient, lingkupAsal: LingkupAsal = null) {
  const { data, error } = await db
    .from("tr_emergency_alert")
    .select("id, jenis_masalah, waktu_laporan, discharge:tr_discharge(id, nama_ibu, alamat_lengkap, no_whatsapp_ibu, dihapus_pada, puskesmas_id, rs_asal_id)")
    .eq("is_resolved", false)
    .order("waktu_laporan", { ascending: false })
    .returns<AlertAktif[]>();
  if (error) throw error;
  const hasil = data ?? [];
  const wa = await dekripsiBanyak(db, hasil.map((a) => a.discharge?.no_whatsapp_ibu ?? null));
  hasil.forEach((a, i) => {
    if (a.discharge && wa[i]) a.discharge.no_whatsapp_ibu = wa[i];
  });
  return hasil.filter((a) => {
    const d = a.discharge;
    if (!d || d.dihapus_pada) return false;
    if (!lingkupAsal) return true;
    return lingkupAsal.kolom === "rs_asal_id" ? d.rs_asal_id === lingkupAsal.id : d.puskesmas_id === lingkupAsal.id;
  });
}
