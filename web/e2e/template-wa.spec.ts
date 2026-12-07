import { expect, test } from "@playwright/test";
import { TEMPLATE, waAssign01, waEduPasien, waEmergency, waNomorPasienGagal } from "../src/lib/wa/template";

// Aturan template Meta: tidak diawali/diakhiri variabel, nama huruf kecil+underscore, isi ≤ 1024 karakter.
test("template sesuai aturan Meta", () => {
  for (const t of Object.values(TEMPLATE)) {
    expect(t.nama).toMatch(/^[a-z0-9_]+$/);
    expect(t.isi.trim()).not.toMatch(/^\{\{|\}\}$/);
    const nomor = [...t.isi.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
    expect(nomor).toEqual(nomor.map((_, i) => i + 1));
  }
});

test("parameter diisi lengkap, tanpa baris baru, dan total isi ≤ 1024", () => {
  const panjang = "x".repeat(500);
  const pesan = [
    waAssign01({
      nama_puskesmas: "Puskesmas Gundih",
      nama_rs: "RSUD Dr. Soetomo",
      nama_ibu: "Siti\nAminah",
      nik: "3578012345670001",
      alamat_lengkap: panjang,
      no_whatsapp: "6281234567890",
      diagnosis_sebelum_pulang: panjang,
      diagnosis_perawatan: panjang,
      rekomendasi_perawatan: `baris 1\n\tbaris 2    ${panjang}`,
      deadline_sla: "2026-12-09T03:00:00Z",
      jadwal_kunjungan_ulang: "2026-12-14",
      faskes_tujuan: "Puskesmas Gundih",
      url_kunjungan_token: "https://nifas.example.id/visit/abc",
    }),
    waEduPasien({ nama_ibu: "Siti", faskes_tujuan: "", jadwal_kunjungan_ulang: "2026-12-14", nama_bidan: "Rina", no_whatsapp_bidan: "62812" }),
    waEmergency({ nama_ibu: "Siti", alamat_lengkap: "Jl. A", no_whatsapp: "62812", deskripsi_gejala_bahaya: panjang, timestamp_laporan: "2026-12-08T02:15:00Z" }),
    waNomorPasienGagal("Siti"),
  ];

  for (const p of pesan) {
    const jumlah = TEMPLATE[p.template_id].isi.match(/\{\{\d+\}\}/g)!.length;
    expect(p.parameter_template).toHaveLength(jumlah);
    for (const v of p.parameter_template) {
      expect(v.length).toBeGreaterThan(0);
      expect(v).not.toMatch(/[\n\t]| {4,}/);
    }
    expect(p.pesan_terkirim).not.toContain("{{");
    expect(p.pesan_terkirim.length).toBeLessThanOrEqual(1024);
  }
  expect(pesan[0].pesan_terkirim).toContain("9 Desember 2026");
});
