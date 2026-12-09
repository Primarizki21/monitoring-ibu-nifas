import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Tautan dari email atur ulang sandi (PKCE): tukar kode menjadi sesi, lalu ke halaman akun.
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const tujuan = new URL("/akun?atur=1", req.url);
  if (code) {
    const db = await createClient();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(tujuan);
  }
  return NextResponse.redirect(new URL("/lupa-sandi?gagal=tautan", req.url));
}
