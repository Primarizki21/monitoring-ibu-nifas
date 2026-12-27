import { redirect } from "next/navigation";
import { halamanAwal, wajibLogin } from "@/lib/auth";
import { Gerak } from "@/components/gerak";
import { Header } from "@/components/header";
import { ambilBidanKelurahanAktif, ambilMasterFaskes } from "@/lib/data/master";
import { FormKrs, type Kelurahan } from "./form-krs";

export default async function KrsPage() {
  const profil = await wajibLogin();
  if (profil.role !== "BIDAN_RS" && profil.role !== "BIDAN_KOORDINATOR") redirect(halamanAwal(profil.role));
  const [master, bidanAktif] = await Promise.all([ambilMasterFaskes(), ambilBidanKelurahanAktif()]);

  const bikor = profil.role === "BIDAN_KOORDINATOR";
  const rs = master.rs.find((r) => r.id === profil.rumah_sakit_id);
  const puskesmas = master.puskesmas.find((p) => p.id === profil.puskesmas_id);
  const kelurahanTerlihat = bikor ? master.kelurahan.filter((k) => k.puskesmas_id === profil.puskesmas_id) : master.kelurahan;
  const namaPuskesmas = new Map(master.puskesmas.map((p) => [p.id, p.nama_puskesmas]));
  const puskesmasKelurahan = new Map(master.kelurahan.map((k) => [k.id, k.puskesmas_id]));
  const bidanPerKelurahan = new Map<string, string[]>();
  const bidanPerPuskesmas = new Map<string, string[]>();
  for (const b of bidanAktif) {
    const pkm = puskesmasKelurahan.get(b.kelurahan_id);
    if (!pkm) continue;
    bidanPerKelurahan.set(b.kelurahan_id, [...(bidanPerKelurahan.get(b.kelurahan_id) ?? []), b.nama_lengkap]);
    bidanPerPuskesmas.set(pkm, [...(bidanPerPuskesmas.get(pkm) ?? []), b.nama_lengkap]);
  }
  const kelurahan: Kelurahan[] = kelurahanTerlihat.map((k) => ({
    ...k,
    puskesmas_nama: namaPuskesmas.get(k.puskesmas_id) ?? "Puskesmas",
    bidan: bidanPerKelurahan.get(k.id) ?? [],
    bidan_sepuskesmas: bidanPerPuskesmas.get(k.puskesmas_id) ?? [],
  }));

  return (
    <>
      <Header profil={profil} aktif="krs" />
      <main id="isi" className="mx-auto max-w-2xl px-4 pb-28 pt-6 sm:pb-12 sm:pt-8">
        <header className="mb-6">
          <p className="text-sm font-semibold text-selat">{bikor ? `Puskesmas ${puskesmas?.nama_puskesmas ?? ""}` : rs?.nama_rs}</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-tinta">Pulangkan pasien</h1>
          <p className="mt-1 max-w-[56ch] text-tinta-redup">
            {bikor
              ? "Halaman ini mencatat ibu nifas yang sudah pulang — default dari Puskesmas ini, atau dari rumah sakit di Surabaya bila ibu pulang dari RS. Sistem menugaskan bidan kelurahan dan mulai menghitung batas kunjungan 48 jam sejak pencatatan ini."
              : "Isi data saat ibu keluar rumah sakit. Sistem menugaskan bidan kelurahan dan mulai menghitung batas kunjungan 48 jam."}
          </p>
        </header>
        <Gerak>
          <FormKrs
            kelurahan={kelurahan}
            rumahSakit={bikor ? master.rs : null}
            namaPuskesmasSendiri={puskesmas?.nama_puskesmas}
          />
        </Gerak>
      </main>
    </>
  );
}
