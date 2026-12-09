import { NextResponse } from "next/server";
import { bacaStatusCron } from "@/lib/cron-status";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Dipakai Docker HEALTHCHECK, uptime monitor, dan probe platform.
export async function GET() {
  const mulai = Date.now();
  let database = "ok";
  try {
    const { error } = await createAdminClient().from("m_puskesmas").select("id", { head: true, count: "exact" }).limit(1);
    if (error) throw error;
  } catch (error) {
    console.error("health: database tidak terjangkau", error);
    database = "error";
  }

  // Cron yang macet tidak menurunkan status HTTP (aplikasi tetap melayani), tetapi terlihat di monitor.
  const cron = database === "ok" ? await bacaStatusCron(createAdminClient()) : null;
  const sehat = database === "ok";
  return NextResponse.json(
    {
      status: sehat && cron?.status !== "terlambat" ? "ok" : "degraded",
      uptime_detik: Math.round(process.uptime()),
      checks: {
        database: { status: database, latency_ms: Date.now() - mulai },
        cron: cron ? { status: cron.status, terakhir_jalan: cron.terakhir, gagal_24_jam: cron.gagal24Jam } : { status: "unknown" },
      },
    },
    { status: sehat ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
