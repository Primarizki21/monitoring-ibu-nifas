import { redirect } from "next/navigation";
import { halamanAwal, wajibLogin } from "@/lib/auth";
import { Header } from "@/components/header";
import { ambilMasterFaskes } from "@/lib/data/master";
import { FormKrs, type Kelurahan } from "./form-krs";

export default async function KrsPage() {
  const [profil, master] = await Promise.all([wajibLogin(), ambilMasterFaskes()]);
  if (profil.role !== "BIDAN_RS" && profil.role !== "BIDAN_KELURAHAN") redirect(halamanAwal(profil.role));

  const bidanKel = profil.role === "BIDAN_KELURAHAN";
  const rs = master.rs.find((r) => r.id === profil.rumah_sakit_id);
  const kelSaya = master.kelurahan.find((k) => k.id === profil.kelurahan_id);

  return (
    <>
      <Header profil={profil} aktif="krs" />
      <main id="isi" className="mx-auto max-w-2xl px-4 pb-28 pt-6 sm:pb-12 sm:pt-8">
        <header className="mb-6">
          <p className="text-sm font-semibold text-selat">{bidanKel ? `Kelurahan ${kelSaya?.nama_kelurahan ?? ""}` : rs?.nama_rs}</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-tinta">Pulangkan pasien</h1>
          <p className="mt-1 max-w-[56ch] text-tinta-redup">
            {bidanKel
              ? "Catat ibu yang baru pulang dari rumah sakit di kelurahan Anda. Ibu langsung masuk daftar dampingan Anda dan batas kunjungan 48 jam mulai dihitung."
              : "Isi data saat ibu keluar rumah sakit. Sistem menugaskan bidan kelurahan dan mulai menghitung batas kunjungan 48 jam."}
          </p>
        </header>
        <FormKrs
          kelurahan={(bidanKel ? (kelSaya ? [kelSaya] : []) : master.kelurahan) as Kelurahan[]}
          rumahSakit={bidanKel ? master.rs : null}
        />
      </main>
    </>
  );
}
