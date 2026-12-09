import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { envSupabase } from "@/lib/env";

// Halaman yang wajib login. /visit/[token] dan /api sengaja tidak dicakup.
const HALAMAN_TERLINDUNG = ["/krs", "/dashboard", "/admin", "/akun"];

// CSP dengan nonce: Next.js menyisipkan nonce ke skrip yang dirender dari header request `x-nonce`.
// Origin Supabase ikut diizinkan agar Realtime berfungsi pada Supabase lokal (http/ws) maupun hosted.
function susunCsp(nonce: string, supabaseUrl: string) {
  const dev = process.env.NODE_ENV !== "production";
  const origin = new URL(supabaseUrl).origin;
  const wsOrigin = origin.replace(/^http/, "ws");
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // Gaya inline dibutuhkan library animasi (motion) dan transform Tailwind.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' https://*.supabase.co wss://*.supabase.co ${origin} ${wsOrigin}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export async function middleware(request: NextRequest) {
  const nonce = crypto.randomUUID().replaceAll("-", "");
  const { url, anonKey } = envSupabase();
  const csp = susunCsp(nonce, url);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const path = request.nextUrl.pathname;
  // Tanpa cookie sesi Supabase tidak ada yang perlu diverifikasi: lewati pembuatan klien dan getClaims.
  const punyaSesi = request.cookies.getAll().some(({ name }) => name.startsWith("sb-") && name.includes("-auth-token"));
  let terautentikasi = false;
  if (punyaSesi) {
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request: { headers: requestHeaders } });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });

    // getClaims memverifikasi JWT (ES256) secara lokal: tanpa round-trip ke server Auth di setiap request.
    const { data } = await supabase.auth.getClaims();
    terautentikasi = Boolean(data?.claims);
  }

  if (!terautentikasi && HALAMAN_TERLINDUNG.some((p) => path.startsWith(p))) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/login";
    redirect.searchParams.set("next", path);
    const jawaban = NextResponse.redirect(redirect);
    jawaban.headers.set("content-security-policy", csp);
    return jawaban;
  }

  response.headers.set("content-security-policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|json|woff2?)$).*)"],
};
