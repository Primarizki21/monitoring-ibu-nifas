import { expect, test } from "@playwright/test";
import { rapikanParameter, waAlert48h, waAssign01, waEduPasien, waEmergency, waNomorPasienGagal, waRemind24h } from "../src/lib/wa/template";

// Batas template Meta: tidak berakhir variabel dan setiap variabel wajib punya nilai.
// Panjang 1024 diperiksa pada template body di WhatsApp Manager, bukan pada pesan
// yang sudah diisi parameter panjang, jadi contoh di sini memakai nilai wajar.
test("template WhatsApp memenuhi aturan Meta", () => {
  const panjang = "x".repeat(20);
  const sla = {
    nama_ibu: "Siti Aminah",
    alamat_lengkap: panjang,
    nama_faskes_asal: "RSUD Dr. Soetomo",
    deadline_sla: "2026-12-09T03:00:00Z",
    url_kunjungan_token: "https://nifas.example.id/visit/abc",
  };
  const pesan = [
    waAssign01({
      nama_puskesmas: "Puskesmas Gundih",
      nama_faskes_asal: "RSUD Dr. Soetomo",
      nama_ibu: "Siti Aminah",
      nik: "3578012345670001",
      alamat_lengkap: panjang,
      no_whatsapp: "6281234567890",
      diagnosis_sebelum_pulang: panjang,
      diagnosis_perawatan: panjang,
      rekomendasi_perawatan: panjang,
      deadline_sla: sla.deadline_sla,
      jadwal_kunjungan_ulang: "2026-12-14",
      faskes_tujuan: "Puskesmas Gundih",
      url_kunjungan_token: sla.url_kunjungan_token,
    }),
    waEduPasien({ nama_ibu: "Siti", faskes_tujuan: "Puskesmas Gundih", jadwal_kunjungan_ulang: "2026-12-14", nama_bidan: "Rina", no_whatsapp_bidan: "62812" }),
    waRemind24h(sla),
    waAlert48h({ ...sla, nama_bidan: "Rina" }),
    waEmergency({ nama_ibu: "Siti", alamat_lengkap: "Jl. A", no_whatsapp: "62812", deskripsi_gejala_bahaya: panjang, timestamp_laporan: "2026-12-08T02:15:00Z" }),
    waNomorPasienGagal("Siti"),
  ];

  for (const p of pesan) {
    expect(p.teks.length).toBeLessThanOrEqual(1024);
    expect(p.teks.trim()).not.toMatch(/^\{\{|\}\}$/);
    expect(p.parameter.length).toBeGreaterThan(0);
    for (const v of p.parameter) expect(v.length).toBeGreaterThan(0);
  }
  expect(pesan[0].teks).toContain("9 Desember 2026");
});

test("baris baru parameter WhatsApp menjadi pemisah yang terbaca", () => {
  expect(
    rapikanParameter("Tanda bahaya nifas :\n-Nyeri kepala hebat\n-Perdarahan banyak\n-Demam > 38"),
  ).toBe("Tanda bahaya nifas : • Nyeri kepala hebat • Perdarahan banyak • Demam > 38");
  expect(rapikanParameter("satu\n\ndua")).toBe("satu • dua");
  expect(rapikanParameter("   ")).toBe("-");
});
