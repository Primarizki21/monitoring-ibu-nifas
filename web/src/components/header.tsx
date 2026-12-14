import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardPlus, History, LayoutDashboard, LogOut, Settings2 } from "lucide-react";
import { Logo } from "@/components/aset/logo";
import { halamanAwal, type Profil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const NAMA_PERAN: Record<Profil["role"], string> = {
  SUPERADMIN_DINKES: "Dinkes Kota Surabaya",
  KEPALA_PUSKESMAS: "Kepala Puskesmas",
  BIDAN_KELURAHAN: "Bidan Kelurahan",
  BIDAN_RS: "Bidan RS",
  BIDAN_KOORDINATOR: "Bidan Koordinator",
};

async function keluar() {
  "use server";
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

function inisial(nama: string) {
  return nama
    .replace(/^(bd\.|dr\.|ns\.)\s*/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((k) => k[0])
    .join("")
    .toUpperCase();
}

const BOLEH_KRS: Profil["role"][] = ["BIDAN_RS", "BIDAN_KOORDINATOR"];

export function Header({ profil, aktif }: { profil: Profil; aktif: "krs" | "dashboard" | "admin" | "akun" | "riwayat" }) {
  const menu = [
    ...(BOLEH_KRS.includes(profil.role) ? [{ href: "/krs", label: "Pulangkan pasien", ikon: ClipboardPlus, kunci: "krs" }] : []),
    { href: "/dashboard", label: "Dashboard", ikon: LayoutDashboard, kunci: "dashboard" },
    ...(profil.role !== "BIDAN_RS" ? [{ href: "/dashboard/riwayat", label: "Riwayat", ikon: History, kunci: "riwayat" }] : []),
    ...(profil.role === "SUPERADMIN_DINKES" ? [{ href: "/admin", label: "Master & akun", ikon: Settings2, kunci: "admin" }] : []),
  ];

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-garis bg-white/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4">
          <Link href={halamanAwal(profil.role)} className="rounded-lg" aria-label="SI-NIFA, ke halaman utama">
            <Logo />
          </Link>
          <nav aria-label="Menu utama" className="hidden h-full gap-1 sm:flex">
            {menu.map((m) => (
              <Link
                key={m.href}
                href={m.href}
                aria-current={aktif === m.kunci ? "page" : undefined}
                className="relative inline-flex items-center gap-2 px-3 text-sm font-semibold text-tinta-redup transition-colors hover:text-tinta aria-[current=page]:text-selat after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-selat after:opacity-0 aria-[current=page]:after:opacity-100"
              >
                <m.ikon className="size-4" aria-hidden="true" />
                {m.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <Link href="/akun" aria-label="Akun saya" aria-current={aktif === "akun" ? "page" : undefined} className="flex items-center gap-3 rounded-xl px-1 py-1 hover:bg-kapas">
              <span className="hidden text-right leading-tight md:block">
                <span className="block text-sm font-semibold text-tinta">{profil.nama_lengkap}</span>
                <span className="block text-xs text-tinta-redup">{NAMA_PERAN[profil.role]}</span>
              </span>
              <span className="grid size-9 place-items-center rounded-full bg-selat-50 text-xs font-bold text-selat-tua" aria-hidden="true">
                {inisial(profil.nama_lengkap)}
              </span>
            </Link>
            <form action={keluar}>
              <button className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-tinta-redup transition-colors hover:bg-kapas hover:text-tinta" aria-label="Keluar">
                <LogOut className="size-4.5" aria-hidden="true" />
                <span className="hidden lg:inline">Keluar</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Ponsel: menu pindah ke bawah agar terjangkau ibu jari */}
      {menu.length > 0 && (
      <nav aria-label="Menu utama ponsel" className="fixed inset-x-0 bottom-0 z-30 border-t border-garis bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${menu.length}, minmax(0, 1fr))` }}>
          {menu.map((m) => (
            <li key={m.href}>
              <Link
                href={m.href}
                aria-current={aktif === m.kunci ? "page" : undefined}
                className="flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold text-tinta-redup aria-[current=page]:text-selat"
              >
                <span className="grid h-7 w-12 place-items-center rounded-full transition-colors [[aria-current=page]_&]:bg-selat-50">
                  <m.ikon className="size-5" aria-hidden="true" />
                </span>
                {m.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      )}
    </>
  );
}
