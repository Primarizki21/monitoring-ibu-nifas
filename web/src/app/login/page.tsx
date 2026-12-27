import Link from "next/link";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CircleAlert } from "lucide-react";
import { Gerak } from "@/components/gerak";
import { JendelaAplikasi } from "@/components/landing/jendela";
import { Logo } from "@/components/aset/logo";
import { halamanAwal, type Profil } from "@/lib/auth";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { InputSandi } from "@/components/input-sandi";
import { TombolMasuk } from "./tombol-masuk";

type GagalLogin = "tidak_ada" | "nonaktif" | "sandi" | "galat";

const PESAN_GAGAL: Record<GagalLogin, { judul: string; isi: string }> = {
  galat: {
    judul: "Login gagal sementara",
    isi: "Sistem belum bisa memeriksa akun Anda. Coba beberapa saat lagi.",
  },
  tidak_ada: {
    judul: "Akun tidak ditemukan",
    isi: "Periksa kembali email Anda atau hubungi admin Dinkes untuk dibuatkan akun.",
  },
  nonaktif: {
    judul: "Akun nonaktif",
    isi: "Akun Anda nonaktif. Hubungi admin Dinkes untuk mengaktifkan kembali.",
  },
  sandi: {
    judul: "Email atau kata sandi tidak cocok",
    isi: "Periksa lagi, atau gunakan tautan Lupa kata sandi di bawah.",
  },
};

function keLogin(kode: GagalLogin, email: string, next: string): never {
  const q = new URLSearchParams({ gagal: kode });
  if (email) q.set("email", email);
  if (next) q.set("next", next);
  redirect(`/login?${q.toString()}`);
}

async function statusAkun(email: string): Promise<"aktif" | "nonaktif" | "tidak_ada" | "galat"> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("users")
      .select("is_active")
      .eq("email", email.toLowerCase())
      .maybeSingle<{ is_active: boolean }>();
    if (error) {
      console.error("cek akun login gagal:", error.code, error.message);
      return "galat";
    }
    if (!data) return "tidak_ada";
    return data.is_active ? "aktif" : "nonaktif";
  } catch (error) {
    console.error("cek akun login gagal:", error instanceof Error ? error.message : "unknown");
    return "galat";
  }
}

async function tutupSesi(supabase: SupabaseClient) {
  const { error } = await supabase.auth.signOut();
  if (!error) return;
  console.error("tutup sesi login gagal:", error.status, error.code, error.message);
  const { error: errorLokal } = await supabase.auth.signOut({ scope: "local" });
  if (errorLokal) console.error("tutup sesi lokal gagal:", errorLokal.status, errorLokal.code, errorLokal.message);
}

async function masuk(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const email = String(formData.get("email") || "").trim();
  const next = String(formData.get("next") || "");
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password: String(formData.get("password") || ""),
  });
  // Salah kata sandi itu wajar; selain itu (jaringan, konfigurasi) perlu terlihat di log server.
  if (error && error.code !== "invalid_credentials") console.error("login gagal:", error.status, error.code, error.message);
  if (error) {
    if (error.code !== "invalid_credentials") return keLogin("galat", email, next);
    const status = await statusAkun(email);
    return keLogin(status === "aktif" ? "sandi" : status, email, next);
  }
  const { data: profil, error: errorProfil } = await supabase.rpc("profil_saya").maybeSingle<Profil>();
  if (errorProfil) {
    console.error("profil login gagal:", errorProfil.code, errorProfil.message);
    await tutupSesi(supabase);
    return keLogin("galat", email, next);
  }
  // Profil kosong dapat berarti akun sudah dinonaktifkan setelah Auth berhasil login.
  if (!profil?.id) {
    const status = await statusAkun(email);
    await tutupSesi(supabase);
    return keLogin(status === "nonaktif" ? "nonaktif" : "galat", email, next);
  }
  if (next.startsWith("/") && next !== "/") redirect(next);
  // Tanpa tujuan khusus: arahkan ke halaman kerja sesuai peran, bukan kembali ke beranda.
  redirect(halamanAwal(profil.role));
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ gagal?: string; next?: string; email?: string }>;
}) {
  const { gagal, next, email } = await searchParams;
  const pesan = gagal === "tidak_ada" || gagal === "nonaktif" || gagal === "sandi" || gagal === "galat" ? PESAN_GAGAL[gagal] : null;

  return (
    <main id="isi" className="mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-4 py-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
      <section>
        <form action={masuk} data-enter className="panel mx-auto w-full max-w-md space-y-5 rounded-[var(--radius-kaca)] p-6 shadow-[0_30px_60px_-30px_rgb(14_42_47/0.3)] sm:p-8">
          <Link href="/" aria-label="SI-NIFA, ke beranda" className="inline-block rounded-lg"><Logo /></Link>
          <div>
            <h1 className="text-2xl font-extrabold text-tinta">Masuk ke SI-NIFA</h1>
            <p className="text-sm text-tinta-redup">Gunakan akun yang diberikan Dinas Kesehatan.</p>
          </div>
          {pesan && (
            <div role="alert" className="flex items-start gap-2 rounded-xl bg-bahaya-50 px-3 py-2.5 text-sm text-bahaya">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                <strong className="block font-semibold">{pesan.judul}</strong>
                {pesan.isi}
              </span>
            </div>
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
          <Gerak>
            <JendelaAplikasi />
          </Gerak>
        </div>
      </section>
    </main>
  );
}
