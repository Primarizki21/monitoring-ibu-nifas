import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { JendelaAplikasi } from "@/components/landing/jendela";
import { Logo } from "@/components/aset/logo";
import { halamanAwal, type Profil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { InputSandi } from "@/components/input-sandi";
import { TombolMasuk } from "./tombol-masuk";

async function masuk(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const email = String(formData.get("email") || "");
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password: String(formData.get("password") || ""),
  });
  const next = String(formData.get("next") || "");
  // Salah kata sandi itu wajar; selain itu (jaringan, konfigurasi) perlu terlihat di log server.
  if (error && error.code !== "invalid_credentials") console.error("login gagal:", error.status, error.code, error.message);
  if (error) redirect(`/login?gagal=1&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`);
  if (next.startsWith("/") && next !== "/") redirect(next);
  // Tanpa tujuan khusus: arahkan ke halaman kerja sesuai peran, bukan kembali ke beranda.
  const { data: profil } = await supabase.rpc("profil_saya").maybeSingle<Profil>();
  redirect(profil?.id ? halamanAwal(profil.role) : "/");
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ gagal?: string; next?: string; email?: string }>;
}) {
  const { gagal, next, email } = await searchParams;

  return (
    <main id="isi" className="mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-4 py-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
      <section>
        <form action={masuk} data-enter className="panel mx-auto w-full max-w-md space-y-5 rounded-[var(--radius-kaca)] p-6 shadow-[0_30px_60px_-30px_rgb(14_42_47/0.3)] sm:p-8">
          <Link href="/" aria-label="SI-NIFA, ke beranda" className="inline-block rounded-lg"><Logo /></Link>
          <div>
            <h1 className="text-2xl font-extrabold text-tinta">Masuk ke SI-NIFA</h1>
            <p className="text-sm text-tinta-redup">Gunakan akun yang diberikan Dinas Kesehatan.</p>
          </div>
          {gagal && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-bahaya-50 px-3 py-2.5 text-sm font-medium text-bahaya">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Email atau kata sandi tidak cocok. Periksa lagi, atau pakai tautan Lupa kata sandi di bawah.
            </p>
          )}
          <input type="hidden" name="next" value={next ?? ""} />
          <label className="block text-sm font-semibold text-tinta">
            Email <span className="text-bahaya" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
            <input name="email" type="email" defaultValue={email ?? ""} required autoComplete="email" inputMode="email" spellCheck={false} placeholder="nama@puskesmas.go.id" className="input mt-1.5" />
          </label>
          <label className="block text-sm font-semibold text-tinta">
            Kata sandi <span className="text-bahaya" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
            <InputSandi name="password" aria-label="Kata sandi" required autoComplete="current-password" className="input mt-1.5" />
          </label>
          <TombolMasuk />
          <p className="text-center text-sm">
            <Link href="/lupa-sandi" className="tautan">Lupa kata sandi?</Link>
          </p>
          <p className="text-center text-xs text-tinta-redup">Bidan kelurahan bisa mengisi laporan kunjungan langsung dari tautan WhatsApp, tanpa masuk.</p>
        </form>
      </section>

      <section
        className="hidden overflow-hidden rounded-[2rem] p-10 lg:block"
        style={{ background: "radial-gradient(120% 90% at 50% 0%, #fde3c4 0%, #fbeee2 40%, #e6f2ec 100%)" }}
      >
        <p className="max-w-[20ch] text-3xl font-bold leading-[1.1] tracking-[-0.025em] text-tinta">Ibu pulang, bidan datang dalam 48 jam</p>
        <p className="mt-3 max-w-[48ch] text-tinta-redup">
          Rumah sakit, Puskesmas, dan bidan kelurahan di Surabaya memantau ibu nifas dari satu tempat, dari hari kepulangan sampai kontrol ulang.
        </p>
        <div className="mt-8">
          <JendelaAplikasi />
        </div>
      </section>
    </main>
  );
}
