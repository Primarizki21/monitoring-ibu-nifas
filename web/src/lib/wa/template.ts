// Kontrak teks pesan otomatis (PRD 6.2). Diubah di sini saja agar konsisten dengan PRD.
// `parameter` harus sama urutannya dengan template yang disetujui di Meta.

const zonaWIB = { timeZone: "Asia/Jakarta" } as const;

// Template Meta tidak boleh berakhir dengan variabel, jadi tiga pesan yang berakhir
// dengan tautan diberi kalimat penutup tetap.
const PENUTUP = "\n\nPesan otomatis SI-NIFA Kota Surabaya.";

export type PesanWa = { teks: string; parameter: string[] };

// Meta menolak baris baru/tab di nilai variabel template. Baris baru dari isian
// petugas tetap dipertahankan sebagai pemisah agar daftar tidak menempel.
export function rapikanParameter(teks: string) {
  const baris = teks
    .split(/\r?\n/)
    .map((b) => b.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (!baris.length) return "-";
  return baris.map((b, i) => (i > 0 ? b.replace(/^[-•*]\s*/, "") : b)).join(" • ");
}

export function formatTanggal(iso: string) {
  const tanggal = new Date(iso);
  if (Number.isNaN(tanggal.getTime())) return "-";
  return tanggal.toLocaleDateString("id-ID", { ...zonaWIB, day: "numeric", month: "long", year: "numeric" });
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

export type DataPenugasan = {
  nama_puskesmas: string;
  nama_faskes_asal: string;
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

// NIK utuh tidak dikirim lewat WA (tersimpan selamanya di ponsel penerima); cukup 4 digit terakhir.
export const samarkanNik = (nik: string) => `************${nik.slice(-4)}`;

export function waAssign01(d: DataPenugasan): PesanWa {
  const nik = samarkanNik(d.nik);
  return {
    teks: `[NOTIFIKASI MONITORING IBU NIFAS - KOTA SURABAYA]

Yth. Bidan Kelurahan & Kepala Puskesmas ${d.nama_puskesmas},

Terdapat pasien ibu nifas baru yang dipulangkan dari ${d.nama_faskes_asal} dan memerlukan kunjungan rumah:

- Nama Ibu: ${d.nama_ibu}
- NIK: ${nik}
- Alamat Lengkap: ${d.alamat_lengkap}
- No. WhatsApp: ${d.no_whatsapp}
- Diagnosis Sebelum Pulang: ${d.diagnosis_sebelum_pulang}
- Diagnosis Perawatan: ${d.diagnosis_perawatan}
- Rekomendasi di Rumah: ${d.rekomendasi_perawatan}

BATAS WAKTU KUNJUNGAN: Maksimal 2x24 Jam (Sebelum ${formatWaktu(d.deadline_sla)})
Jadwal Kunjungan Ulang: ${formatTanggal(d.jadwal_kunjungan_ulang)} di ${d.faskes_tujuan}

Segera lakukan kunjungan rumah dan laporkan hasilnya melalui tautan resmi berikut:
${d.url_kunjungan_token}${PENUTUP}`,
    parameter: [
      d.nama_puskesmas,
      d.nama_faskes_asal,
      d.nama_ibu,
      nik,
      d.alamat_lengkap,
      d.no_whatsapp,
      d.diagnosis_sebelum_pulang,
      d.diagnosis_perawatan,
      d.rekomendasi_perawatan,
      formatWaktu(d.deadline_sla),
      formatTanggal(d.jadwal_kunjungan_ulang),
      d.faskes_tujuan,
      d.url_kunjungan_token,
    ],
  };
}

export type DataEdukasi = {
  nama_ibu: string;
  faskes_tujuan: string;
  jadwal_kunjungan_ulang: string;
  nama_bidan: string;
  no_whatsapp_bidan: string;
};

export function waEduPasien(d: DataEdukasi): PesanWa {
  return {
    teks: `Halo Ibu ${d.nama_ibu},

Salam hangat dari Tim Layanan Kesehatan Ibu dan Anak Kota Surabaya. Kami siap mendampingi masa pemulihan Ibu pasca-melahirkan.

Jangan lupa untuk melakukan Kunjungan Ulang (Kontrol Nifas) ke ${d.faskes_tujuan} pada:
Tanggal: ${formatTanggal(d.jadwal_kunjungan_ulang)}

Segera hubungi bidan atau faskes terdekat jika Ibu merasakan salah satu TANDA BAHAYA NIFAS berikut:
1. Demam > 38°C
2. Perdarahan banyak dari jalan lahir
3. Nyeri hebat pada bagian perut
4. Bau tidak sedap atau cairan nanah pada luka jahitan
5. Pusing berat, muntah terus-menerus, atau lemas ekstrem

Kontak Bidan Kelurahan Pendamping Anda:
Bidan ${d.nama_bidan} dengan nomor ${d.no_whatsapp_bidan}

Bersama Kita Pastikan Ibu dan Bayi Sehat, Aman, dan Sejahtera.`,
    parameter: [d.nama_ibu, d.faskes_tujuan, formatTanggal(d.jadwal_kunjungan_ulang), d.nama_bidan, d.no_whatsapp_bidan],
  };
}

// Teks berikut tidak dirinci di PRD 6.2; disusun mengikuti gaya template di atas.

export type DataSla = {
  nama_ibu: string;
  alamat_lengkap: string;
  nama_faskes_asal: string;
  deadline_sla: string;
  url_kunjungan_token: string;
};

export function waRemind24h(d: DataSla): PesanWa {
  return {
    teks: `[PENGINGAT KUNJUNGAN NIFAS - SISA WAKTU 24 JAM]

Kunjungan rumah untuk pasien berikut belum dilaporkan:
- Nama Ibu: ${d.nama_ibu}
- Alamat Lengkap: ${d.alamat_lengkap}
- Dipulangkan dari: ${d.nama_faskes_asal}

Batas waktu kunjungan: ${formatWaktu(d.deadline_sla)}

Laporkan hasil kunjungan melalui tautan berikut:
${d.url_kunjungan_token}${PENUTUP}`,
    parameter: [d.nama_ibu, d.alamat_lengkap, d.nama_faskes_asal, formatWaktu(d.deadline_sla), d.url_kunjungan_token],
  };
}

export function waAlert48h(d: DataSla & { nama_bidan: string }): PesanWa {
  return {
    teks: `[ESKALASI KETERLAMBATAN KUNJUNGAN NIFAS]

Batas waktu kunjungan 2x24 jam telah TERLEWATI tanpa laporan:
- Nama Ibu: ${d.nama_ibu}
- Alamat Lengkap: ${d.alamat_lengkap}
- Dipulangkan dari: ${d.nama_faskes_asal}
- Bidan Kelurahan: ${d.nama_bidan}
- Batas waktu: ${formatWaktu(d.deadline_sla)}

Mohon Kepala Puskesmas segera memastikan kunjungan rumah dilakukan.
Tautan laporan kunjungan:
${d.url_kunjungan_token}${PENUTUP}`,
    parameter: [
      d.nama_ibu,
      d.alamat_lengkap,
      d.nama_faskes_asal,
      d.nama_bidan,
      formatWaktu(d.deadline_sla),
      d.url_kunjungan_token,
    ],
  };
}

export function waNomorPasienGagal(nama_ibu: string): PesanWa {
  return {
    teks: `Nomor WA Pasien ${nama_ibu} tidak valid. Mohon lakukan pengecekan langsung saat kunjungan rumah.`,
    parameter: [nama_ibu],
  };
}

export function waEmergency(d: {
  nama_ibu: string;
  alamat_lengkap: string;
  no_whatsapp: string;
  deskripsi_gejala_bahaya: string;
  timestamp_laporan: string;
}): PesanWa {
  return {
    teks: `[PERINGATAN BAHAYA NIFAS - SEGERA TINDAK LANJUT]

Ditemukan indikasi tanda bahaya pada pasien nifas binaan Anda:
- Nama Ibu: ${d.nama_ibu}
- Alamat Lengkap: ${d.alamat_lengkap}
- No. WhatsApp: ${d.no_whatsapp}
- Jenis Masalah: ${d.deskripsi_gejala_bahaya}
- Waktu Laporan: ${formatWaktu(d.timestamp_laporan)}

Instruksi: Bidan Kelurahan bersama Tim Puskesmas dimohon segera melakukan pemeriksaan fisik langsung atau memfasilitasi rujukan cepat ke IGD Faskes/RS terdekat!`,
    parameter: [d.nama_ibu, d.alamat_lengkap, d.no_whatsapp, d.deskripsi_gejala_bahaya, formatWaktu(d.timestamp_laporan)],
  };
}
