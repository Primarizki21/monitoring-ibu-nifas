import { NextResponse, type NextRequest } from "next/server";
import { KODE_NOMOR_TIDAK_VALID, kabariBidanNomorGagal } from "@/lib/wa/worker";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/server";
import { patchStatus, tandaTanganCocok, type StatusMeta } from "@/lib/wa/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type EventMeta = {
  entry?: { changes?: { value?: { statuses?: StatusMeta[] } }[] }[];
};

// Verifikasi langganan webhook Meta (hub.challenge).
export async function GET(req: NextRequest) {
  const token = env().WA_VERIFY_TOKEN;
  if (!token) return NextResponse.json({ error: "webhook belum dikonfigurasi" }, { status: 503 });

  const q = req.nextUrl.searchParams;
  if (q.get("hub.mode") !== "subscribe" || q.get("hub.verify_token") !== token) {
    return NextResponse.json({ error: "verifikasi gagal" }, { status: 403 });
  }
  return new NextResponse(q.get("hub.challenge") ?? "", { status: 200 });
}

export async function POST(req: NextRequest) {
  const secret = env().WA_APP_SECRET;
  if (!secret) return NextResponse.json({ error: "webhook belum dikonfigurasi" }, { status: 503 });

  // Tanda tangan dihitung atas raw body, jadi harus dibaca sebagai teks.
  const raw = await req.text();
  if (!tandaTanganCocok(raw, secret, req.headers.get("x-hub-signature-256"))) {
    return NextResponse.json({ error: "signature tidak valid" }, { status: 401 });
  }

  let event: EventMeta;
  try {
    event = JSON.parse(raw) as EventMeta;
  } catch {
    return NextResponse.json({ error: "body bukan JSON" }, { status: 400 });
  }

  const db = createAdminClient();
  for (const entry of event.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const s of change.value?.statuses ?? []) {
        if (!s.id) continue;
        const patch = patchStatus(s);
        if (!patch) continue; // pesan masuk/event lain diabaikan (PRD: satu arah)
        const { data: baris } = await db
          .from("log_notifikasi_wa")
          .update(patch.data)
          .eq("wamid", s.id)
          .in("status_pengiriman", patch.dari)
          .select("discharge_id, peran_penerima")
          .maybeSingle();
        // Nomor ibu ternyata tidak bisa menerima WA (gagal setelah diterima Meta): beri tahu bidan.
        if (baris?.peran_penerima === "IBU_NIFAS" && baris.discharge_id && KODE_NOMOR_TIDAK_VALID.has(patch.data.kode_error ?? "")) {
          await kabariBidanNomorGagal(db, baris.discharge_id);
        }
      }
    }
  }

  return NextResponse.json({ received: true });
}
