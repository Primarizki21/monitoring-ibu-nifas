import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/aset/logo";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

async function kirimTautan(formData: FormData) {
  "use server";
  const email = String(formData.get("email") || "").trim();
  const db = await createClient();
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${env().NEXT_PUBLIC_APP_URL}/auth/konfirmasi` });
  if (error) console.error("lupa sandi gagal:", error.status, error.code);
  // Hasil selalu sama agar halaman ini tidak bisa dipakai menebak email terdaftar.
  redirect("/lupa-sandi?terkirim=1");
}

export default async function LupaSandi({ searchParams }: { searchParams: Promise<{ terkirim?: string; gagal?: string }> }) {
  const { terkirim, gagal } = await searchParams;
  return (
    <main id="isi" className="mx-auto grid min-h-screen max-w-md items-center px-4 py-8">
      <form action={kirimTautan} className="panel space-y-5 rounded-[var(--radius-kaca)] p-6 sm:p-8">
        <Link href="/" aria-label="SI-NIFA, ke beranda" className="inline-block rounded-lg"><Logo /></Link>
        <div>
          <h1 className="text-2xl font-extrabold text-tinta">Lupa kata sandi</h1>
          <p className="text-sm text-tinta-redup">Masukkan email akun Anda. Kami kirim tautan untuk membuat kata sandi baru.</p>
        </div>
        {terkirim && (
          <p role="status" className="rounded-xl bg-aman-50 px-3 py-2.5 text-sm font-medium text-aman">
            Bila email itu terdaftar, tautan sudah dikirim. Periksa kotak masuk dan folder spam. Tautan berlaku 1 jam.
          </p>
        )}
        {gagal && (
          <p role="alert" className="rounded-xl bg-bahaya-50 px-3 py-2.5 text-sm font-medium text-bahaya">
            Tautan sudah kedaluwarsa atau sudah dipakai. Minta tautan baru di bawah.
          </p>
        )}
        <label className="block text-sm font-semibold text-tinta">
          Email <span className="text-bahaya" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
          <input name="email" type="email" required autoComplete="email" inputMode="email" spellCheck={false} className="input mt-1.5" />
        </label>
        <button className="btn-primary w-full">Kirim tautan</button>
        <p className="text-center text-sm">
          <Link href="/login" className="tautan">Kembali ke halaman masuk</Link>
        </p>
        <p className="text-center text-xs text-tinta-redup">Tidak menerima email? Superadmin Dinkes bisa mengatur ulang kata sandi Anda.</p>
      </form>
    </main>
  );
}
