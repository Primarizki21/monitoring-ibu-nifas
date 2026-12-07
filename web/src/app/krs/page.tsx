import { redirect } from "next/navigation";
import { halamanAwal, wajibLogin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/header";
import { FormKrs, type Kelurahan } from "./form-krs";

export default async function KrsPage() {
  const supabase = await createClient();
  const [profil, { data: kelurahan }, { data: semuaRs }] = await Promise.all([
    wajibLogin(),
    supabase.from("m_kelurahan").select("id, nama_kelurahan, kecamatan").order("nama_kelurahan"),
    supabase.from("m_rumah_sakit").select("id, nama_rs").order("nama_rs"),
  ]);
  if (profil.role !== "BIDAN_RS" && profil.role !== "BIDAN_KELURAHAN") redirect(halamanAwal(profil.role));

  const bidanKel = profil.role === "BIDAN_KELURAHAN";
  const rs = semuaRs?.find((r) => r.id === profil.rumah_sakit_id);
  const kelSaya = kelurahan?.find((k) => k.id === profil.kelurahan_id);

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
          kelurahan={(bidanKel ? (kelSaya ? [kelSaya] : []) : (kelurahan ?? [])) as Kelurahan[]}
          rumahSakit={bidanKel ? (semuaRs ?? []) : null}
        />
      </main>
    </>
  );
}
