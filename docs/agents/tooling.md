# Tooling: CodeGraph, Graphify, Supabase MCP, Issue Tracker

## CodeGraph (AST & relasi pemanggilan simbol)

- Direktori indeks: `.codegraph/` (database SQLite lokal & daemon tracking).
- Fungsi: memetakan simbol (fungsi, class, interface, route API) beserta callers/callees; menampilkan definisi verbatim dan blast radius dalam satu panggilan.
- Penggunaan: MCP `codegraph_explore` atau shell `codegraph explore "<simbol atau pertanyaan>"` sebelum membaca/mengedit file; `codegraph callers <simbol>`; `codegraph impact <simbol>`.
- **Aturan sinkronisasi**: wajib `codegraph sync` setelah perbaikan atau modifikasi kode.
- Utamakan CodeGraph sebelum grep/find luas atau membaca file satu per satu.

## Graphify (arsitektur makro & komunitas)

- Output: `graphify-out/` (`graph.json`, `graph.html`, `GRAPH_REPORT.md`).
- Fungsi: topologi makro sistem, deteksi komunitas modul, identifikasi god nodes, visualisasi interaktif (`graphify-out/graph.html`).
- Penggunaan: baca `graphify-out/GRAPH_REPORT.md` untuk audit arsitektur; `graphify query "<pertanyaan arsitektur>"`; `graphify update .` setelah penambahan file/refactor besar.

## Supabase MCP (opsional)

- **Tidak wajib**; ketersediaan tergantung setup developer. Agent tidak boleh mengasumsikan tool ini ada.
- Konfigurasi: project-level `.omp/mcp.json` (gitignored, jangan commit `.omp/`). Rujukan: `https://mcp.supabase.com/mcp?project_ref=<ref>&features=docs,database,debugging&read_only=true` (`project_ref` wajib; `read_only=true`; jangan pakai `skip_elicitations`).
- Bila tersedia boleh untuk inspeksi skema, advisor/index, log & performa query, dokumentasi Supabase. Bila tidak tersedia: gunakan CodeGraph (`.codegraph/`), `web/supabase/migrations/`, dan Supabase CLI (`supabase inspect`, `supabase db diff`).
- Larangan tetap: **dilarang** memakai MCP untuk `apply_migration`, menulis data, atau mengubah skema (perubahan skema hanya lewat file migrasi CLI + `db push` manual pengguna). Jangan menempelkan data pasien (NIK, diagnosis, nomor WA) atau kredensial ke prompt/tool call MCP. Pertahankan manual approval & review hasil tool (risiko prompt injection dari isi tabel).

## Issue tracker, triage, dan domain

- Issues dan spesifikasi dilacak di GitHub Issues (`Primarizki21/monitoring-ibu-nifas`) memakai `gh` — detail konvensi: `docs/agents/issue-tracker.md`.
- Lima peran triase kanonik dipetakan 1:1 ke label GitHub (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`) — detail: `docs/agents/triage-labels.md`.
- Domain docs: layout single-context, `GLOSSARY.md` di root, ADR di `docs/adr/` — detail: `docs/agents/domain.md`.
