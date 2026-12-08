# Palet Warna SI-NIFA untuk Desain Logo

Sumber: token `@theme` di `web/src/app/globals.css`. Nama warna memakai istilah lokal yang sudah dipakai aplikasi.

## Inti Merek

| Peran | Token | Hex | Catatan |
|---|---|---|---|
| Primer | `selat` (pandan) | `#0a6b5d` | Warna utama layanan; latar logo saat ini |
| Primer gelap | `selat-tua` | `#064a40` | Teks di atas latar terang, panel gelap |
| Primer terang | `selat-muda` | `#2c7f72` | Aksen sekunder, gradasi |
| Primer 50 | `selat-50` / `kabut` | `#e3f2ee` | Latar lembut, halo |
| Aksen waktu | `kunyit` (fajar) | `#e8952b` | Busur 48 jam; satu-satunya aksen hangat di merek |
| Aksen gelap | `kunyit-tua` | `#8a520a` | Teks aksen di latar terang |
| Sekunder | `sirih` | `#1d7a4c` | Hijau daun, status aman |
| Sentuhan | `blush` | `#fbe6e8` | Wajah bayi di logo; hindari sebagai latar utama |

## Netral

| Peran | Token | Hex |
|---|---|---|
| Tinta (teks/latar gelap) | `tinta` | `#0e2a2f` |
| Tinta redup | `tinta-redup` | `#3d5359` |
| Garis | `garis` | `#dce5e3` |
| Kapas (latar terang) | `kapas` | `#f3f6f5` |
| Embun | `embun` | `#f6f8f3` |
| Jambu | `jambu` | `#fbeee2` |

## Semantik (bukan untuk logo)

`bahaya #c42b3c`, `waspada #a65f00`, `aman #1d7a4c`, `info #1f5fa8` beserta varian `-50`. Dipakai untuk status klinis; jangan dicampur ke identitas merek.

## Kombinasi yang Disarankan

1. **Utama**: mark `selat` `#0a6b5d`, elemen putih, busur `kunyit` `#e8952b`.
2. **Monokrom**: mark `selat-tua` `#064a40` di atas `kapas` `#f3f6f5`.
3. **Terang/invers**: mark putih di atas `selat-tua`, aksen tetap `kunyit`.
4. **Versi ringan**: mark `selat` di atas `selat-50` `#e3f2ee`.

## Batasan

- Maksimal 3 warna inti per varian logo: hijau (`selat`), amber (`kunyit`), netral (putih/`tinta`). `blush` hanya untuk detail kecil.
- Jangan pakai warna semantik (`bahaya`, `waspada`, `info`) sebagai warna merek.
- Pastikan kontras mark terhadap latar minimal 3:1 (WCAG untuk grafik).
