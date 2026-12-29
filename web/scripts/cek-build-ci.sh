#!/usr/bin/env bash
# Jalankan gerbang CI (tsc, lint, build) tanpa .env.local, seperti CI dan Vercel preview.
set -euo pipefail

web=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$web"

simpan=$(mktemp -d "${TMPDIR:-/tmp}/cek-build-ci.XXXXXX")
pulihkan() {
  if [ -f "$simpan/.env.local" ]; then
    mv "$simpan/.env.local" "$web/.env.local"
  fi
  rmdir "$simpan" 2>/dev/null || true
}
trap pulihkan EXIT

if [ -f .env.local ]; then
  mv .env.local "$simpan/.env.local"
fi

npx tsc --noEmit
npm run lint
npm run build
