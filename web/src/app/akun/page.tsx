import { redirect } from "next/navigation";
import { Header, NAMA_PERAN } from "@/components/header";
import { wajibLogin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

async function gantiSandi(formData: FormData) {
  "use server";
  const sandi = String(formData.get("sandi") || "");
  if (sandi.length < 8) redirect("/akun?pesan=pendek");
  if (sandi !== String(formData.get("ulang") || "")) redirect("/akun?pesan=beda");
  const db = await createClient();
  const { error } = await db.auth.updateUser({ password: sandi });
  redirect(`/akun?pesan=${error ? "gagal" : "ok"}`);
}

const PESAN: Record<string, { teks: string; ok: boolean }> = {
  ok: { teks: "Kata sandi baru tersimpan.", ok: true },
  pendek: { teks: "Kata sandi minimal 8 karakter.", ok: false },
  beda: { teks: "Kedua isian kata sandi tidak sama.", ok: false },
  gagal: { teks: "Kata sandi gagal disimpan. Pilih kata sandi lain yang lebih kuat, lalu coba lagi.", ok: false },
};

export default async function Akun({ searchParams }: { searchParams: Promise<{ pesan?: string; atur?: string }> }) {
  const [profil, { pesan, atur }] = await Promise.all([wajibLogin(), searchParams]);
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  const info = pesan ? PESAN[pesan] : undefined;
  return (
    <>
      <Header profil={profil} aktif="akun" />
      <main id="isi" className="mx-auto max-w-xl space-y-5 px-4 pb-28 pt-6 sm:pb-12">
        <h1 className="text-2xl font-extrabold text-tinta">Akun saya</h1>
        {info && (
          <p role={info.ok ? "status" : "alert"} className={`rounded-2xl px-4 py-3 text-sm font-semibold ${info.ok ? "bg-aman-50 text-aman" : "bg-bahaya-50 text-bahaya"}`}>
            {info.teks}
          </p>
        )}
        <section className="panel space-y-3 rounded-[var(--radius-kaca)] p-5 sm:p-6">
          <h2 className="text-lg font-bold text-tinta">Data akun</h2>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-tinta-redup">Nama</dt><dd className="font-semibold">{profil.nama_lengkap}</dd></div>
            <div><dt className="text-tinta-redup">Peran</dt><dd className="font-semibold">{NAMA_PERAN[profil.role]}</dd></div>
            <div><dt className="text-tinta-redup">Email</dt><dd className="font-semibold break-all">{auth.user?.email}</dd></div>
            <div><dt className="text-tinta-redup">WhatsApp</dt><dd className="font-semibold">{profil.no_whatsapp ?? "Belum diisi"}</dd></div>
          </dl>
          <p className="text-xs text-tinta-redup">Data salah, misalnya nomor WhatsApp untuk penugasan? Minta admin Dinas Kesehatan memperbaikinya.</p>
        </section>
        <form action={gantiSandi} className="panel space-y-4 rounded-[var(--radius-kaca)] p-5 sm:p-6">
          <h2 className="text-lg font-bold text-tinta">{atur ? "Buat kata sandi baru" : "Ganti kata sandi"}</h2>
          <label className="block text-sm font-semibold text-tinta">
            Kata sandi baru
            <input name="sandi" type="password" required minLength={8} autoComplete="new-password" className="input mt-1.5" />
          </label>
          <label className="block text-sm font-semibold text-tinta">
            Ulangi kata sandi baru
            <input name="ulang" type="password" required minLength={8} autoComplete="new-password" className="input mt-1.5" />
          </label>
          <button className="btn-primary w-full sm:w-auto">Simpan kata sandi</button>
        </form>
      </main>
    </>
  );
}
