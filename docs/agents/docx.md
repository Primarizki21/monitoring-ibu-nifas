# Pedoman Dokumen DOCX & Tipografi

## A. Integritas tipografi & alignment (anti-stretching)

1. **Dilarang `\n` pada paragraf `JUSTIFY`**: jangan gunakan `\n` di dalam `p.add_run()` pada teks beralignment `JUSTIFY`. `\n` diterjemahkan sebagai soft-break (`<w:br/>` / Shift+Enter) yang memaksa Word meregangkan spasi tidak wajar pada baris sebelum break. Setiap baris baru, butir catatan, atau sub-poin wajib paragraf mandiri (`<w:p>` / `doc.add_paragraph()` / `cell.add_paragraph()`).
2. **Struktur callout box & metadata**: judul callout dan setiap butir teks/catatan wajib paragraf (`<w:p>`) tersendiri di dalam sel tabel callout. Judul rata kiri (`LEFT`); butir penjelasan rata kanan-kiri (`JUSTIFY`) atau tengah (`CENTER` untuk box metadata cover).

## B. Standarisasi tabel & caption

1. **Pemisahan kolom nomor dan nama/tahapan**: kolom nomor urut (`No.`) dan nama tahap (`Tahapan`) wajib kolom tersendiri (jangan digabung seperti `1. Pendaftaran`).
2. **Caption tabel formal**: setiap tabel wajib caption di atas tabel dengan format konsisten `Tabel X.Y: <Judul Tabel>` (font 10pt bold, abu gelap, centered).
3. **Paragraf pengantar kontekstual**: setiap tabel didahului minimal 1 paragraf narasi relevansi data bagi pembaca non-teknis.
4. **Dual-width constraint & distribusi lebar kolom**: lebar kolom ditentukan eksplisit di tingkat sel (`cell.width`) dan tabel dengan satuan pasti (`Inches`/DXA), total sama dengan lebar konten halaman (6.27 inci pada A4 margin 1 inci).

## C. Penomoran otomatis & bolding

1. **Penomoran otomatis OpenXML (`w:numPr`)**: gunakan fitur penomoran Word (`List Paragraph` dengan `w:numPr`) untuk daftar bernomor, bukan hardcoded dalam string. Buat `w:numId` terpisah untuk setiap kelompok sub-bab agar nomor mulai dari 1 secara deterministik.
2. **Bolding istilah kunci**: setiap poin istilah klinis/teknis utama wajib ditebalkan di awal kalimat run (contoh: `**Zero Medical Hallucination**: penjelasan...`).
