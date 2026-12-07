// Kontrak teks pesan otomatis (PRD 6.2) sebagai template WhatsApp Cloud API (Meta).
// Isi di sini harus sama persis dengan template yang diajukan & disetujui di WhatsApp Manager
// (daftar pengajuan: docs/template-whatsapp.md). Aturan Meta: isi tidak boleh diawali/diakhiri
// variabel, variabel tanpa baris baru, total isi maksimal 1024 karakter.

const zonaWIB = { timeZone: "Asia/Jakarta" } as const;

export function formatTanggal(iso: string) {
  return new Date(iso).toLocaleDateString("id-ID", { ...zonaWIB, day: "numeric", month: "long", year: "numeric" });
}

export function formatWaktu(iso: string) {
  return (
    new Date(iso).toLocaleString("id-ID", {
      ...zonaWIB,
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }) + " WIB"
  );
}

export const BAHASA_TEMPLATE = "id";

// Kunci = template_id di log_notifikasi_wa (PRD 6.1); nama = nama template di Meta.
export const TEMPLATE = {
  "WA-ASSIGN-01": {
    nama: "nifas_penugasan_kunjungan",
    isi: `*[NOTIFIKASI MONITORING IBU NIFAS]*

Yth. Bidan Kelurahan & Kepala Puskesmas {{1}},

Pasien ibu nifas dipulangkan dari {{2}} dan memerlukan kunjungan rumah:
- Nama Ibu: {{3}}
- NIK: {{4}}
- Alamat: {{5}}
- No. WhatsApp: {{6}}
- Diagnosis Sebelum Pulang: {{7}}
- Diagnosis Perawatan: {{8}}
- Rekomendasi di Rumah: {{9}}

*BATAS KUNJUNGAN: maksimal 2x24 jam, sebelum {{10}}*
Kontrol ulang: {{11}} di {{12}}

Laporkan hasil kunjungan melalui tautan resmi: {{13}}

Terima kasih.`,
  },
  "WA-EDU-PASIEN": {
    nama: "nifas_edukasi_ibu",
    isi: `Halo Ibu {{1}},

Salam hangat dari Tim Layanan Kesehatan Ibu dan Anak Kota Surabaya. Kami siap mendampingi masa pemulihan Ibu setelah melahirkan.

Jangan lupa Kontrol Nifas ke {{2}} pada tanggal {{3}}.

Segera hubungi bidan atau faskes terdekat jika Ibu mengalami salah satu TANDA BAHAYA NIFAS:
1. Demam > 38°C
2. Perdarahan banyak dari jalan lahir
3. Nyeri hebat pada bagian perut
4. Bau tidak sedap atau nanah pada luka jahitan
5. Pusing berat, muntah terus-menerus, atau lemas ekstrem

Kontak Bidan Kelurahan pendamping: {{4}} ({{5}})

Bersama kita pastikan Ibu dan Bayi sehat, aman, dan sejahtera.`,
  },
  "WA-REMIND-24H": {
    nama: "nifas_pengingat_24jam",
    isi: `*[PENGINGAT KUNJUNGAN NIFAS - SISA WAKTU 24 JAM]*

Kunjungan rumah untuk pasien berikut belum dilaporkan:
- Nama Ibu: {{1}}
- Alamat: {{2}}
- Dipulangkan dari: {{3}}

Batas waktu kunjungan: {{4}}

Laporkan hasil kunjungan melalui tautan: {{5}}

Terima kasih.`,
  },
  "WA-ALERT-48H": {
    nama: "nifas_eskalasi_48jam",
    isi: `*[ESKALASI KETERLAMBATAN KUNJUNGAN NIFAS]*

Batas waktu kunjungan 2x24 jam telah TERLEWATI tanpa laporan:
- Nama Ibu: {{1}}
- Alamat: {{2}}
- Dipulangkan dari: {{3}}
- Bidan Kelurahan: {{4}}
- Batas waktu: {{5}}

Mohon Kepala Puskesmas segera memastikan kunjungan rumah dilakukan. Tautan laporan kunjungan: {{6}}

Terima kasih.`,
  },
  "WA-EMERGENCY": {
    nama: "nifas_peringatan_darurat",
    isi: `*[PERINGATAN BAHAYA NIFAS - SEGERA TINDAK LANJUT]*

Ditemukan indikasi tanda bahaya pada pasien nifas binaan Anda:
- Nama Ibu: {{1}}
- Alamat: {{2}}
- No. WhatsApp: {{3}}
- Jenis Masalah: {{4}}
- Waktu Laporan: {{5}}

Bidan Kelurahan bersama Tim Puskesmas dimohon segera melakukan pemeriksaan langsung atau memfasilitasi rujukan cepat ke IGD faskes/RS terdekat.`,
  },
  "WA-PASIEN-GAGAL": {
    nama: "nifas_nomor_pasien_tidak_valid",
    isi: `Nomor WhatsApp pasien {{1}} tidak dapat dihubungi. Mohon lakukan pengecekan langsung saat kunjungan rumah.`,
  },
} as const;

export type TemplateId = keyof typeof TEMPLATE;
export type Pesan = { template_id: TemplateId; parameter_template: string[]; pesan_terkirim: string };

// Nilai variabel: tanpa baris baru/tab (ditolak Meta) dan dipotong agar total isi ≤ 1024 karakter.
function aman(nilai: string, maks = 60) {
  const s = nilai.replace(/\s+/g, " ").trim() || "-";
  return s.length > maks ? `${s.slice(0, maks - 1)}…` : s;
}

function susun(template_id: TemplateId, parameter: string[]): Pesan {
  const pesan_terkirim = TEMPLATE[template_id].isi.replace(/\{\{(\d+)\}\}/g, (_, i) => parameter[Number(i) - 1]);
  return { template_id, parameter_template: parameter, pesan_terkirim };
}

const URL_MAKS = 200;

export type DataPenugasan = {
  nama_puskesmas: string;
  nama_rs: string;
  nama_ibu: string;
  nik: string;
  alamat_lengkap: string;
  no_whatsapp: string;
  diagnosis_sebelum_pulang: string;
  diagnosis_perawatan: string;
  rekomendasi_perawatan: string;
  deadline_sla: string;
  jadwal_kunjungan_ulang: string;
  faskes_tujuan: string;
  url_kunjungan_token: string;
};

export function waAssign01(d: DataPenugasan) {
  return susun("WA-ASSIGN-01", [
    aman(d.nama_puskesmas, 40),
    aman(d.nama_rs, 40),
    aman(d.nama_ibu, 40),
    aman(d.nik, 16),
    aman(d.alamat_lengkap, 70),
    aman(d.no_whatsapp, 16),
    aman(d.diagnosis_sebelum_pulang, 50),
    aman(d.diagnosis_perawatan, 50),
    aman(d.rekomendasi_perawatan, 80),
    formatWaktu(d.deadline_sla),
    formatTanggal(d.jadwal_kunjungan_ulang),
    aman(d.faskes_tujuan, 40),
    aman(d.url_kunjungan_token, URL_MAKS),
  ]);
}

export type DataEdukasi = {
  nama_ibu: string;
  faskes_tujuan: string;
  jadwal_kunjungan_ulang: string;
  nama_bidan: string;
  no_whatsapp_bidan: string;
};

export function waEduPasien(d: DataEdukasi) {
  return susun("WA-EDU-PASIEN", [
    aman(d.nama_ibu, 40),
    aman(d.faskes_tujuan, 40),
    formatTanggal(d.jadwal_kunjungan_ulang),
    aman(d.nama_bidan, 40),
    aman(d.no_whatsapp_bidan, 16),
  ]);
}

export type DataSla = {
  nama_ibu: string;
  alamat_lengkap: string;
  nama_rs: string;
  deadline_sla: string;
  url_kunjungan_token: string;
};

export function waRemind24h(d: DataSla) {
  return susun("WA-REMIND-24H", [
    aman(d.nama_ibu, 40),
    aman(d.alamat_lengkap, 70),
    aman(d.nama_rs, 40),
    formatWaktu(d.deadline_sla),
    aman(d.url_kunjungan_token, URL_MAKS),
  ]);
}

export function waAlert48h(d: DataSla & { nama_bidan: string }) {
  return susun("WA-ALERT-48H", [
    aman(d.nama_ibu, 40),
    aman(d.alamat_lengkap, 70),
    aman(d.nama_rs, 40),
    aman(d.nama_bidan, 40),
    formatWaktu(d.deadline_sla),
    aman(d.url_kunjungan_token, URL_MAKS),
  ]);
}

export function waNomorPasienGagal(nama_ibu: string) {
  return susun("WA-PASIEN-GAGAL", [aman(nama_ibu, 40)]);
}

export function waEmergency(d: {
  nama_ibu: string;
  alamat_lengkap: string;
  no_whatsapp: string;
  deskripsi_gejala_bahaya: string;
  timestamp_laporan: string;
}) {
  return susun("WA-EMERGENCY", [
    aman(d.nama_ibu, 40),
    aman(d.alamat_lengkap, 70),
    aman(d.no_whatsapp, 16),
    aman(d.deskripsi_gejala_bahaya, 120),
    formatWaktu(d.timestamp_laporan),
  ]);
}
