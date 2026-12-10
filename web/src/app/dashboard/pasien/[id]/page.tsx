import Link from "next/link";
import { tautanWaIbu } from "@/lib/wa/tautan";
import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { catatAkses } from "@/lib/akses";
import { revalidatePath } from "next/cache";
import { ArrowLeft, CalendarCheck, ChevronDown, ClipboardList, House, MessageCircle, Siren, Stethoscope, UserRoundCheck } from "lucide-react";
import { IlustrasiRumah } from "@/components/aset/ilustrasi";
import { Badge, labelStatus } from "@/components/badge";
import { Header } from "@/components/header";
import { SlaRing } from "@/components/sla-ring";
import { wajibLogin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dekripsiBanyak } from "@/lib/kripto";
import { formatTanggal, formatWaktu } from "@/lib/wa/template";
import { artiKodeMeta } from "@/lib/wa/meta";

// Status lanjutan yang dicatat nakes setelah kunjungan (PRD 3, Tahap 6).
const STATUS_LANJUTAN = ["SEHAT", "KOMPLIKASI", "TANDA_BAHAYA", "DIRAWAT_KEMBALI", "MENINGGAL"] as const;
const PERAN_NAKES = ["SUPERADMIN_DINKES", "KEPALA_PUSKESMAS", "BIDAN_KELURAHAN"];

async function ubahStatus(formData: FormData) {
  "use server";
  const status = String(formData.get("status_kesehatan"));
  if (!STATUS_LANJUTAN.includes(status as (typeof STATUS_LANJUTAN)[number])) return;
  const id = String(formData.get("id"));
  const db = await createClient();
  // RLS (discharge_update) memastikan hanya nakes di wilayahnya yang bisa mengubah.
  const { data, error } = await db
    .from("tr_discharge")
    .update({ status_kesehatan: status, is_emergency: status === "TANDA_BAHAYA" || status === "KOMPLIKASI" })
    .eq("id", id)
    .select("id");
  if (data?.length) {
    const { data: user } = await db.auth.getUser();
    await catatAkses(id, user.user?.id, "UBAH_STATUS");
  }
  revalidatePath(`/dashboard/pasien/${id}`);
  redirect(`/dashboard/pasien/${id}?pesan=${error || !data?.length ? "status-gagal" : "status-ok"}`);
}

async function selesaikanAlert(formData: FormData) {
  "use server";
  const id = String(formData.get("id"));
  const catatan = String(formData.get("catatan_tindakan") || "").trim();
  // Alert hanya boleh ditutup dengan catatan tindakan, agar audit maternal tahu apa yang dilakukan.
  if (catatan.length < 5) redirect(`/dashboard/pasien/${id}?pesan=alert-catatan`);
  const db = await createClient();
  const { data: user } = await db.auth.getUser();
  const { data, error } = await db
    .from("tr_emergency_alert")
    .update({ is_resolved: true, catatan_tindakan: catatan, resolved_at: new Date().toISOString(), resolved_by: user.user?.id })
    .eq("id", String(formData.get("alert_id")))
    .eq("is_resolved", false)
    .select("id");
  if (data?.length) await catatAkses(id, user.user?.id, "TUTUP_ALERT");
  revalidatePath(`/dashboard/pasien/${id}`);
  redirect(`/dashboard/pasien/${id}?pesan=${error || !data?.length ? "alert-gagal" : "alert-ok"}`);
}

const PESAN: Record<string, { teks: string; ok: boolean }> = {
  "status-ok": { teks: "Kondisi ibu tersimpan.", ok: true },
  "status-gagal": { teks: "Kondisi ibu gagal disimpan. Pastikan Anda berwenang atas pasien ini, lalu coba lagi.", ok: false },
  "alert-ok": { teks: "Peringatan ditandai sudah ditangani.", ok: true },
  "alert-gagal": { teks: "Peringatan gagal ditutup. Mungkin sudah ditutup petugas lain; muat ulang halaman.", ok: false },
  "alert-catatan": { teks: "Tulis tindakan yang dilakukan (minimal 5 huruf) sebelum menutup peringatan.", ok: false },
};

type StatusWa = { template_id: string; peran_penerima: string; status_pengiriman: string; kode_error: string | null; jumlah_percobaan: number; created_at: string };

const NAMA_TEMPLATE: Record<string, string> = {
  "WA-ASSIGN-01": "Penugasan kunjungan",
  "WA-EDU-PASIEN": "Edukasi ibu",
  "WA-REMIND-24H": "Pengingat 24 jam",
  "WA-ALERT-48H": "Eskalasi 48 jam",
  "WA-EMERGENCY": "Peringatan darurat",
  "WA-PASIEN-GAGAL": "Nomor ibu bermasalah",
};
const NAMA_PENERIMA: Record<string, string> = { IBU_NIFAS: "Ibu", BIDAN_KELURAHAN: "Bidan kelurahan", KEPALA_PUSKESMAS: "Kepala Puskesmas" };
const STATUS_WA: Record<string, { label: string; kelas: string }> = {
  QUEUED: { label: "Dalam antrean", kelas: "text-tinta-redup" },
  SENT: { label: "Terkirim", kelas: "text-info" },
  DELIVERED: { label: "Diterima", kelas: "text-aman" },
  READ: { label: "Dibaca", kelas: "text-aman" },
  FAILED: { label: "Gagal", kelas: "text-bahaya font-bold" },
};

type Alert = { id: string; jenis_masalah: string; waktu_laporan: string; is_resolved: boolean; catatan_tindakan: string | null; resolved_at: string | null; penangan: { nama_lengkap: string } | null };

export default async function DetailPasien({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pesan?: string }>;
}) {
  const [{ id }, { pesan }] = await Promise.all([params, searchParams]);
  const info = pesan ? PESAN[pesan] : undefined;
  const db = await createClient();

  const [profil, { data: d }] = await Promise.all([
    wajibLogin(),
    db
    .from("tr_discharge")
    .select(
      `*, kelurahan:m_kelurahan(nama_kelurahan, kecamatan), puskesmas:m_puskesmas(nama_puskesmas), rs:m_rumah_sakit(nama_rs),
       bidan:users!tr_discharge_bidan_kelurahan_id_fkey(nama_lengkap, no_whatsapp),
       laporan:tr_home_visit(*),
       alerts:tr_emergency_alert(id, jenis_masalah, waktu_laporan, is_resolved, catatan_tindakan, resolved_at, penangan:users!tr_emergency_alert_resolved_by_fkey(nama_lengkap))`,
    )
    .eq("id", id)
    .maybeSingle(),
  ]);
  if (!d) notFound();
  after(() => catatAkses(d.id, profil.id, "LIHAT"));

  const laporan = d.laporan as Record<string, string | number | boolean | null> | null;
  const alerts = ((d.alerts ?? []) as Alert[]).sort((a, b) => Number(a.is_resolved) - Number(b.is_resolved));
  const nakes = PERAN_NAKES.includes(profil.role);
  const [{ data: dataWa }, [nik, waIbu, diagnosisSebelum, diagnosisPerawatan, rekomendasi, catatan]] = await Promise.all([
    db.rpc("status_wa_pasien", { p_discharge: d.id }),
    dekripsiBanyak(db, [
      d.nik,
      d.no_whatsapp_ibu,
      d.diagnosis_sebelum_pulang,
      d.diagnosis_perawatan,
      d.rekomendasi_perawatan_rumah,
      laporan?.catatan_kebidanan ? String(laporan.catatan_kebidanan) : null,
    ]),
  ]);
  const riwayatWa = dataWa as StatusWa[] | null;
  const belumDikunjungi = d.status_kunjungan === "PENDING" || d.status_kunjungan === "NOT_VISITED";

  return (
    <>
      <Header profil={profil} aktif="dashboard" />
      <main id="isi" className="mx-auto max-w-5xl space-y-5 px-4 pb-28 pt-6 sm:pb-12">
        <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-selat hover:text-selat-tua">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke dashboard
        </Link>

        {info && (
          <p role={info.ok ? "status" : "alert"} className={`rounded-2xl px-4 py-3 text-sm font-semibold ${info.ok ? "bg-aman-50 text-aman" : "bg-bahaya-50 text-bahaya"}`}>
            {info.teks}
          </p>
        )}

        {alerts.length > 0 && (
          <section className="space-y-2">
            {alerts.map((a) =>
              a.is_resolved ? (
                <div key={a.id} className="flex items-start gap-3 rounded-2xl bg-aman-50 p-4 text-sm text-tinta">
                  <UserRoundCheck className="mt-0.5 size-5 shrink-0 text-aman" aria-hidden="true" />
                  <p>
                    <span className="font-semibold">{a.jenis_masalah}</span> sudah ditangani {a.resolved_at && formatWaktu(a.resolved_at)}
                    {a.penangan && ` oleh ${a.penangan.nama_lengkap}`}
                    {a.catatan_tindakan && <span className="block text-tinta-redup">{a.catatan_tindakan}</span>}
                  </p>
                </div>
              ) : (
                <div key={a.id} role="alert" className="rounded-[var(--radius-kaca)] bg-bahaya p-5 text-white sm:p-6">
                  <div className="flex items-start gap-3">
                    <Siren className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-lg font-bold">{a.jenis_masalah}</p>
                      <p className="text-sm text-white/80">Dilaporkan {formatWaktu(a.waktu_laporan)}</p>
                    </div>
                  </div>
                  {nakes && (
                    <form action={selesaikanAlert} className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="alert_id" value={a.id} />
                      <label className="sr-only" htmlFor={`tindakan-${a.id}`}>
                        Tindakan yang dilakukan
                      </label>
                      <input id={`tindakan-${a.id}`} name="catatan_tindakan" required minLength={5} placeholder="Tindakan yang dilakukan, mis. dirujuk ke IGD RSUD Dr. Soetomo" className="input flex-1 text-sm text-tinta" />
                      <button className="inline-flex min-h-11 items-center justify-center rounded-xl bg-white px-4 text-sm font-bold text-bahaya transition-colors hover:bg-bahaya-50">Tandai sudah ditangani</button>
                    </form>
                  )}
                </div>
              ),
            )}
          </section>
        )}

        <section className="panel rounded-[var(--radius-kaca)] p-5 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <SlaRing waktuKrs={d.waktu_krs} deadline={d.deadline_sla} statusKunjungan={d.status_kunjungan} durasiJam={laporan?.durasi_jam_sejak_krs as number | undefined} />
            <div className="min-w-0 flex-1">
              <h1 className="text-3xl font-extrabold tracking-tight text-tinta">{d.nama_ibu}</h1>
              <p className="text-sm tabular-nums text-tinta-redup">NIK {nik}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge status={d.status_kesehatan} />
                <Badge status={d.status_kunjungan} />
                {d.is_readmission && <span className="rounded-full bg-info-50 px-2.5 py-1 text-xs font-semibold text-info ring-1 ring-inset ring-info/25">Perawatan berulang</span>}
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              {profil.role === "BIDAN_KELURAHAN" && belumDikunjungi && (
                <Link href={`/visit/${d.token_kunjungan}`} className="btn-primary">
                  <ClipboardList className="size-4" aria-hidden="true" />
                  Isi laporan kunjungan
                </Link>
              )}
              <a href={tautanWaIbu(waIbu, d.nama_ibu)} className={profil.role === "BIDAN_KELURAHAN" && belumDikunjungi ? "btn-secondary" : "btn-primary"}>
                <MessageCircle className="size-4" aria-hidden="true" />
                Hubungi ibu lewat WhatsApp
              </a>
              <span className="text-sm tabular-nums text-tinta-redup">{waIbu}</span>
            </div>
          </div>
          <p className="mt-5 flex items-center gap-2 rounded-2xl bg-kapas px-4 py-3 text-sm font-semibold text-tinta">
            <span className={`size-2.5 shrink-0 rounded-full ${alerts.some((a) => !a.is_resolved) ? "bg-bahaya" : belumDikunjungi ? "bg-kunyit" : "bg-aman"}`} aria-hidden="true" />
            {alerts.some((a) => !a.is_resolved)
              ? "Langkah berikutnya: tangani tanda bahaya di atas, lalu catat tindakannya."
              : belumDikunjungi
                ? "Langkah berikutnya: kunjungi ibu di rumah sebelum batas 48 jam habis."
                : `Kunjungan rumah selesai. Pantau sampai kontrol ulang ${formatTanggal(d.jadwal_kunjungan_ulang)}.`}
          </p>
          <Linimasa
            krs={d.waktu_krs}
            deadline={d.deadline_sla}
            kunjungan={laporan ? String(laporan.waktu_kunjungan) : null}
            kontrol={d.jadwal_kunjungan_ulang}
          />
        </section>

        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel ikon={<ClipboardList className="size-4.5" />} judul="Laporan kunjungan rumah" buka>
            {laporan ? (
              <>
                <Item label="Waktu kunjungan">
                  {formatWaktu(String(laporan.waktu_kunjungan))}, {Number(laporan.durasi_jam_sejak_krs).toFixed(1).replace(".", ",")} jam setelah pulang
                </Item>
                <Item label="Suhu tubuh">{String(laporan.suhu_tubuh).replace(".", ",")} °C</Item>
                <Item label="Tanda bahaya">
                  {[
                    laporan.perdarahan_abnormal && "Perdarahan banyak",
                    laporan.nyeri_perut_hebat && "Nyeri perut hebat",
                    laporan.luka_berbau_infeksi && "Luka berbau/infeksi",
                    laporan.pusing_muntah_lemas && "Pusing/muntah/lemas",
                  ]
                    .filter(Boolean)
                    .join(", ") || "Tidak ditemukan"}
                </Item>
                <Item label="Hasil">{laporan.status_hasil === "BAIK" ? "Baik" : "Ada masalah"}</Item>
                {catatan && <Item label="Catatan kebidanan">{catatan}</Item>}
              </>
            ) : (
              <div className="py-2 text-center">
                <IlustrasiRumah className="mx-auto w-40" />
                <p className="mt-1 text-sm text-tinta-redup">{belumDikunjungi ? "Bidan belum mengirim laporan kunjungan." : "Belum ada laporan."}</p>
              </div>
            )}
          </Panel>

          <Panel ikon={<CalendarCheck className="size-4.5" />} judul="Kontrol ulang & status" buka>
            <Item label="Jadwal kontrol">
              {formatTanggal(d.jadwal_kunjungan_ulang)} di {d.faskes_kunjungan_ulang === "RS" ? d.rs?.nama_rs ?? "rumah sakit" : d.puskesmas?.nama_puskesmas ?? "Puskesmas"}
            </Item>
            {nakes ? (
              <form action={ubahStatus} className="space-y-2 pt-1">
                <input type="hidden" name="id" value={d.id} />
                <label htmlFor="status_kesehatan" className="block text-xs text-tinta-redup">
                  Perbarui kondisi ibu bila dirawat inap ulang atau untuk audit maternal (AMP)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select id="status_kesehatan" name="status_kesehatan" defaultValue={d.status_kesehatan} className="input">
                    {STATUS_LANJUTAN.map((s) => (
                      <option key={s} value={s}>
                        {labelStatus(s)}
                      </option>
                    ))}
                  </select>
                  <button className="btn-primary shrink-0">Simpan kondisi</button>
                </div>
              </form>
            ) : (
              <Item label="Kondisi saat ini">{labelStatus(d.status_kesehatan)}</Item>
            )}
          </Panel>

          <Panel ikon={<House className="size-4.5" />} judul="Alamat & pendamping">
            <Item label="Alamat">
              {d.alamat_lengkap}, Kel. {d.kelurahan?.nama_kelurahan}, Kec. {d.kelurahan?.kecamatan}
            </Item>
            <Item label="Puskesmas pembina">{d.puskesmas?.nama_puskesmas}</Item>
            <Item label="Bidan kelurahan">{d.bidan ? `${d.bidan.nama_lengkap}, ${d.bidan.no_whatsapp}` : "Belum ada bidan untuk kelurahan ini"}</Item>
          </Panel>

          <Panel
            ikon={<MessageCircle className="size-4.5" />}
            judul={`Pesan WhatsApp${riwayatWa?.some((w) => w.status_pengiriman === "FAILED") ? " (ada yang gagal)" : ""}`}
            buka={riwayatWa?.some((w) => w.status_pengiriman === "FAILED")}
          >
            {riwayatWa?.length ? (
              <ul className="divide-y divide-garis text-sm">
                {riwayatWa.map((w, i) => (
                  <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                    <span>
                      <span className="font-semibold">{NAMA_TEMPLATE[w.template_id] ?? w.template_id}</span>
                      <span className="text-tinta-redup"> ke {NAMA_PENERIMA[w.peran_penerima] ?? w.peran_penerima}, {formatWaktu(w.created_at)}</span>
                    </span>
                    <span className={STATUS_WA[w.status_pengiriman]?.kelas}>
                      {STATUS_WA[w.status_pengiriman]?.label ?? w.status_pengiriman}
                      {w.status_pengiriman === "FAILED" && w.kode_error
                        ? ` (kode ${w.kode_error}${artiKodeMeta(w.kode_error) ? `: ${artiKodeMeta(w.kode_error)}` : ""})`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-tinta-redup">Belum ada pesan WhatsApp untuk pasien ini.</p>
            )}
            {riwayatWa?.some((w) => w.status_pengiriman === "FAILED" && w.peran_penerima !== "IBU_NIFAS") && (
              <p className="mt-2 text-sm text-bahaya">Pesan ke petugas gagal. Hubungi bidan atau Kepala Puskesmas secara langsung agar tugas ini tidak terlewat.</p>
            )}
          </Panel>

          <Panel ikon={<Stethoscope className="size-4.5" />} judul={`Dari ${d.rs?.nama_rs ?? "rumah sakit"}`}>
            <Item label="Pulang">{formatWaktu(d.waktu_krs)}</Item>
            <Item label="Diagnosis sebelum pulang">{diagnosisSebelum}</Item>
            <Item label="Diagnosis perawatan">{diagnosisPerawatan}</Item>
            <Item label="Anjuran perawatan di rumah">{rekomendasi}</Item>
          </Panel>
        </div>
      </main>
    </>
  );
}

// Lipat agar halaman tidak memusingkan: yang penting terbuka, sisanya satu ketukan.
function Panel({ ikon, judul, buka, children }: { ikon: React.ReactNode; judul: string; buka?: boolean; children: React.ReactNode }) {
  return (
    <details open={buka} className="group panel rounded-[var(--radius-kaca)]">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2.5 rounded-[var(--radius-kaca)] p-5 text-lg font-bold text-tinta sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 place-items-center rounded-lg bg-selat-50 text-selat" aria-hidden="true">
          {ikon}
        </span>
        <span className="flex-1">{judul}</span>
        <ChevronDown className="size-5 text-tinta-redup transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <dl className="space-y-3 px-5 pb-5 text-sm sm:px-6 sm:pb-6">{children}</dl>
    </details>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-tinta-redup">{label}</dt>
      <dd className="font-medium text-tinta">{children}</dd>
    </div>
  );
}

// Perjalanan ibu setelah pulang: titik yang sudah lewat terisi, batas 48 jam berwarna fajar.
function Linimasa({ krs, deadline, kunjungan, kontrol }: { krs: string; deadline: string; kunjungan: string | null; kontrol: string }) {
  const titik = [
    { label: "Pulang dari RS", waktu: formatWaktu(krs), selesai: true },
    { label: "Batas kunjungan 48 jam", waktu: formatWaktu(deadline), selesai: !!kunjungan || new Date(deadline) < new Date(), waktuSla: true },
    { label: "Kunjungan rumah", waktu: kunjungan ? formatWaktu(kunjungan) : "Belum", selesai: !!kunjungan },
    { label: "Kontrol ulang", waktu: formatTanggal(kontrol), selesai: new Date(kontrol) < new Date() },
  ];
  return (
    <ol className="mt-6 grid gap-4 border-t border-garis pt-5 sm:grid-cols-4 sm:gap-2" aria-label="Perjalanan ibu setelah pulang">
      {titik.map((t, i) => (
        <li key={t.label} className="relative flex gap-3 sm:block">
          {i < titik.length - 1 && <span className="absolute left-[7px] top-5 h-full w-0.5 bg-garis sm:left-5 sm:top-[7px] sm:h-0.5 sm:w-full" aria-hidden="true" />}
          <span
            className={`relative z-10 mt-0.5 block size-4 shrink-0 rounded-full border-[3px] ${t.selesai ? (t.waktuSla ? "border-kunyit bg-kunyit" : "border-selat bg-selat") : "border-garis bg-white"}`}
            aria-hidden="true"
          />
          <span className="block sm:mt-2.5">
            <span className="block text-sm font-semibold text-tinta">{t.label}</span>
            <span className="block text-sm tabular-nums text-tinta-redup" suppressHydrationWarning>{t.waktu}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
