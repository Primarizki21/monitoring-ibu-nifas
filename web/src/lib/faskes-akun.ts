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

export type MasterFaskesAkun = {
  puskesmas: { id: string; nama_puskesmas: string }[];
  kelurahan: { id: string; nama_kelurahan: string; puskesmas_id: string }[];
  rs: { id: string; nama_rs: string }[];
};

export type InfoFaskesAkun = {
  kunci: string;
  label: string;
  puskesmasId: string | null;
};

export function infoFaskesAkun(
  akun: { role: Role } & FaskesAkun,
  master: MasterFaskesAkun,
): InfoFaskesAkun {
  const jenis = jenisFaskesRole(akun.role);
  if (jenis === "puskesmas") {
    const p = master.puskesmas.find((x) => x.id === akun.puskesmas_id);
    return { kunci: p ? `p:${p.id}` : "", label: p?.nama_puskesmas ?? "-", puskesmasId: p?.id ?? null };
  }
  if (jenis === "rumah_sakit") {
    const r = master.rs.find((x) => x.id === akun.rumah_sakit_id);
    return { kunci: r ? `rs:${r.id}` : "", label: r?.nama_rs ?? "-", puskesmasId: null };
  }
  if (jenis === "kelurahan") {
    const k = master.kelurahan.find((x) => x.id === akun.kelurahan_id);
    const p = k ? master.puskesmas.find((x) => x.id === k.puskesmas_id) : undefined;
    return {
      kunci: k ? `k:${k.id}` : "",
      label: k ? `${k.nama_kelurahan} · ${p?.nama_puskesmas ?? "-"}` : "-",
      puskesmasId: k?.puskesmas_id ?? null,
    };
  }
  return { kunci: "kota", label: "Kota Surabaya", puskesmasId: null };
}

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
