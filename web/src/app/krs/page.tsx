import { redirect } from "next/navigation";
import { halamanAwal, wajibLogin } from "@/lib/auth";
import { Header } from "@/components/header";
import { ambilMasterFaskes } from "@/lib/data/master";
import { FormKrs, type Kelurahan } from "./form-krs";

export default async function KrsPage() {
  const [profil, master] = await Promise.all([wajibLogin(), ambilMasterFaskes()]);
  if (profil.role !== "BIDAN_RS" && profil.role !== "BIDAN_KOORDINATOR") redirect(halamanAwal(profil.role));

  const bikor = profil.role === "BIDAN_KOORDINATOR";
  const rs = master.rs.find((r) => r.id === profil.rumah_sakit_id);
  const puskesmas = master.puskesmas.find((p) => p.id === profil.puskesmas_id);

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
        <FormKrs
          kelurahan={(bikor ? master.kelurahan.filter((k) => k.puskesmas_id === profil.puskesmas_id) : master.kelurahan) as Kelurahan[]}
          rumahSakit={bikor ? master.rs : null}
          namaPuskesmasSendiri={puskesmas?.nama_puskesmas}
        />
      </main>
    </>
  );
}
