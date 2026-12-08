# Alur Kerja Sistem Monitoring Kesehatan Ibu Nifas

Dokumen ini memuat diagram alir (*flowchart*) resmi sistem monitoring kesehatan ibu nifas skala pilot (Surabaya). Diagram menggunakan standar notasi ANSI/ISO:
- **Terminal (Mulai / Selesai)**: Oval / Stadium `([ ... ])`
- **Proses / Eksekusi**: Persegi panjang `[ ... ]`
- **Input / Output Data**: Jajar genjang `[/ ... /]`
- **Keputusan / Percabangan**: Belah ketupat `{" ... "}`
- **Garis Alur**: Orthogonal (koneksi 90 derajat rigid)

> **Catatan Aset Publikasi & Cetak**: Diagram Mermaid di bawah adalah acuan alur terkini. Aset diagram resolusi tinggi (300 DPI) untuk dokumen cetak dan Project Charter digenerate via `uv run python tools/report_docs/render_charts.py` dari definisi di `tools/report_docs/flowchart_definitions.py` dan tersimpan di `docs/assets/`.

---

## 1. Flowchart End-to-End Sistem

```mermaid
%%{init: {"flowchart": {"curve": "ortho", "htmlLabels": true}} }%%
flowchart TD

    subgraph RS ["BIDAN RS - DISCHARGE PLANNING"]
        A([Mulai: ibu nifas akan pulang])
        B[/Input KRS: NIK, nama ibu, WA ibu, alamat dan kelurahan, diagnosis, anjuran, jadwal kontrol/]
        C[Simpan tr_discharge]
    end

    subgraph DB ["DATABASE - TRIGGER"]
        D[Trigger hitung deadline_sla = T0 + 48 jam<br/>token 64 hex berlaku 7 hari<br/>kunci Puskesmas pembina dan Bidan Kelurahan]
        E[/Antrekan WA-ASSIGN-01 ke Bidan Kelurahan dan Kepala Puskesmas<br/>WA-EDU-PASIEN ke ibu/]
    end

    subgraph WA ["GATEWAY NOTIFIKASI WHATSAPP - SATU ARAH"]
        F[Worker kirim antrean log_notifikasi_wa]
        G[/Bidan Kelurahan terima penugasan dan tautan /visit/token/]
        H[/Ibu terima edukasi dan tanda bahaya/]
    end

    subgraph KUNJ ["KUNJUNGAN RUMAH - BIDAN KELURAHAN"]
        I[Buka /visit/token]
        J[/Isi laporan: suhu tubuh, checklist 5 tanda bahaya, status hasil, catatan klinis/]
        K[Submit laporan kunjungan]
    end

    subgraph TRIASE ["TRIASE DETERMINISTIK - TRIGGER DATABASE"]
        L{Ada tanda bahaya<br/>atau suhu > 38 C?}
        M[TANDA_BAHAYA<br/>is_emergency = true]
        N{Status hasil<br/>= ADA_MASALAH?}
        O[KOMPLIKASI<br/>is_emergency = true]
        P[SEHAT]
        Q[/Buat tr_emergency_alert<br/>antrekan WA-EMERGENCY ke Bidan Kelurahan dan Kepala Puskesmas/]
    end

    subgraph SLA ["PEMANTAUAN SLA 48 JAM - CRON TIAP MENIT"]
        R{Belum ada laporan?}
        S[T0 + 24 jam:<br/>WA-REMIND-24H ke Bidan Kelurahan]
        T[T0 + 48 jam:<br/>WA-ALERT-48H ke Kepala Puskesmas<br/>status NOT_VISITED]
    end

    subgraph DASH ["DASHBOARD DAN ESKALASI"]
        U[Dashboard RS / Puskesmas / Dinkes]
        V[Red Alert ditindaklanjuti nakes]
        W([Selesai: status klinis dicatat, pasien tetap terpantau untuk audit])
    end

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
    F --> H
    G --> I
    I --> J
    J --> K
    K --> L
    L -- "Ya" --> M
    L -- "Tidak" --> N
    N -- "Ya" --> O
    N -- "Tidak" --> P
    M --> Q
    O --> Q
    Q --> U
    P --> U
    C --> R
    R -- "Ya, 24 jam" --> S
    R -- "Ya, 48 jam" --> T
    S --> R
    T --> U
    U --> V
    V --> W
```

---

## 2. Penjelasan Logika & Titik Keputusan

1. **Registrasi Pasien (KRS)**:
   - Dilakukan Bidan RS melalui `/krs` saat pasien akan pulang.
   - Field mengikuti PRD: NIK 16 digit, nama ibu, nomor WhatsApp ibu, alamat dan kelurahan, diagnosis sebelum pulang, diagnosis perawatan, anjuran perawatan rumah, jadwal kontrol ulang, dan faskes kontrol.
   - Tidak ada field kontak darurat suami/pendamping; PRD tidak memuatnya.
2. **Notifikasi WhatsApp Satu Arah**:
   - Sistem adalah gateway notifikasi outbound, bukan bot percakapan. Tidak ada skrining interaktif lewat WhatsApp.
   - Saat KRS disimpan: `WA-ASSIGN-01` ke Bidan Kelurahan dan Kepala Puskesmas, `WA-EDU-PASIEN` ke ibu.
   - T0 + 24 jam tanpa laporan: `WA-REMIND-24H` ke Bidan Kelurahan. T0 + 48 jam: `WA-ALERT-48H` ke Kepala Puskesmas dan status `NOT_VISITED`.
   - Kegagalan WA ke pasien memicu `WA-PASIEN-GAGAL` ke Bidan Kelurahan, dengan fallback Kepala Puskesmas.
3. **Triase Deterministik**:
   - Suhu > 38 C atau satu checklist tanda bahaya: `TANDA_BAHAYA`, `is_emergency = true`, Red Alert, `WA-EMERGENCY`.
   - `status_hasil = ADA_MASALAH` tanpa checklist bahaya: `KOMPLIKASI`, `is_emergency = true`.
   - Tanpa tanda bahaya: `SEHAT`.
   - Aturan dijalankan trigger database, bukan model generatif.
4. **Status dan Siklus Hidup**:
   - Status kunjungan: `PENDING`, `VISITED_ON_TIME`, `VISITED_LATE`, `NOT_VISITED`.
   - Status kesehatan: `SEHAT`, `KOMPLIKASI`, `TANDA_BAHAYA`, `DIRAWAT_KEMBALI`, `MENINGGAL`.
   - Tidak ada siklus KF1-KF4 atau pemantauan 42 hari. Setelah laporan diterima, pasien tetap tampil di dashboard untuk pemantauan dan audit maternal; status lanjutan diubah manual oleh nakes berwenang.
