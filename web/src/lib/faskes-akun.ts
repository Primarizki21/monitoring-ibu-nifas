import type { Role } from "@/lib/auth";

export type JenisFaskes = "puskesmas" | "rumah_sakit" | "kelurahan" | null;

export function jenisFaskesRole(role: Role): JenisFaskes {
  if (role === "KEPALA_PUSKESMAS" || role === "BIDAN_KOORDINATOR") return "puskesmas";
  if (role === "BIDAN_RS") return "rumah_sakit";
  if (role === "BIDAN_KELURAHAN") return "kelurahan";
  return null;
}

export type FaskesAkun = {
  puskesmas_id: string | null;
  rumah_sakit_id: string | null;
  kelurahan_id: string | null;
};

export function normalisasiFaskesAkun(
  role: Role,
  input: { puskesmas_id?: string | null; rumah_sakit_id?: string | null; kelurahan_id?: string | null },
): FaskesAkun {
  const jenis = jenisFaskesRole(role);
  return {
    puskesmas_id: jenis === "puskesmas" ? (input.puskesmas_id ?? null) : null,
    rumah_sakit_id: jenis === "rumah_sakit" ? (input.rumah_sakit_id ?? null) : null,
    kelurahan_id: jenis === "kelurahan" ? (input.kelurahan_id ?? null) : null,
  };
}
