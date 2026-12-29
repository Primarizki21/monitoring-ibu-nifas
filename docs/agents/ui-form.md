# Kontrak Form–Server & Pedoman UI

Rujukan detail untuk aturan UI/form di `AGENTS.md`. Pedoman desain lengkap tetap di `docs/DESIGN.md`.

## Desain & frontend

- `docs/DESIGN.md` wajib dibaca sebelum mengubah halaman, komponen, gaya, atau draft SVG: token warna/tipografi, komponen reusable (panel, toolbar tabel, tabel, modal, pagination, tombol, tab form), pola halaman admin, aturan responsif, checklist selesai.
- Jangan menciptakan token/komponen/pola layout baru di luar pedoman; pakai komponen existing dan catat penyimpangan bila terpaksa. Draft desain direview dalam bentuk SVG di `docs/assets/` sebelum implementasi; file `draft-*` tidak di-commit (sudah diabaikan git).
- Komponen reusable bersama (mis. `Pagination`, `PER_HALAMAN`, filter periode, `PilihCari`) wajib dipakai ulang lintas halaman, bukan disalin.

## Kontrak form–server & maintainability

- **Reuse sebelum membuat baru**: sebelum membuat komponen, fungsi, hook, atau query baru, cek `docs/DESIGN.md`, pedoman desain, dan shared component/helper (`src/components/`, `src/lib/`). Pakai ulang yang sudah robust; buat baru hanya jika tidak ada yang cocok. Kandidat duplikat/stale dicatat untuk audit perf, bukan ditumpuk menjadi kode baru.
- Aturan peran (`role` → field faskes, kewenangan, label) disimpan di satu helper bersama; UI dan server action memakai helper yang sama, bukan ternary duplikat.
- Jangan tampilkan field yang akan dibuang server. Field turunan (mis. Puskesmas dari Kelurahan untuk Bidan Kelurahan) ditampilkan read-only atau tidak ditampilkan, bukan input yang bisa diubah.
- Daftar/filter lintas entitas memakai relasi ID (mis. `kelurahan.puskesmas_id`), bukan menyamakan label atau kunci buatan UI. Filter URL harus divalidasi terhadap opsi yang sah dan diselaraskan dengan hasil server.
- Aturan wilayah yang menyangkut integritas data (batas pindah kelurahan, larangan pindah puskesmas pada master terpakai) ditegakkan di RPC/trigger database, bukan hanya di UI atau server action.
- Efek samping domain (penugasan pasien, kirim WA, audit) hanya dipicu oleh perubahan yang relevan (transisi peran/status/wilayah), bukan setiap simpan.
- Penugasan ulang pasien tanpa bidan wajib memakai RPC `tugaskan_pasien_tanpa_bidan` yang memanggil `pilih_bidan_kelurahan`; dilarang update massal hanya berdasarkan `puskesmas_id`.
- Perubahan role atau penonaktifan akun Bidan Kelurahan wajib menghitung dan menampilkan peringatan bila masih ada pasien aktif (`PENDING`/`NOT_VISITED`) yang ditugaskan; jangan memblokir penonaktifan darurat, tetapi jangan sembunyikan dampaknya.
- Setiap form baru/ubah wajib diuji untuk semua role dan perubahan role; nilai yang tersimpan harus sama dengan yang terlihat di UI.
- Perbaikan bug wajib menelusuri pola serupa di form/filter lain dan mencatat temuan di luar scope sebagai follow-up.
- Form yang gagal validasi/server tidak boleh mengosongkan isian; sandi tidak boleh masuk storage/URL. Filter/pagination/redirect wajib mempertahankan state yang seharusnya.
