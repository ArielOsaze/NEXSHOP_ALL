#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# DEPLOY NEXSHOP KE VPS — versi AMAN
#
# KENAPA ADA BERKAS INI
#   Prosedur lama memindahkan SEMUA berkas untracked (`git status` -> `??`)
#   ke /tmp/sisaN sebelum `git checkout -f`. Itu ikut memindahkan foto yang
#   baru diunduh ke nexshop-frontend/images/ — akibatnya 255 URL gambar
#   menjadi 404 dan pemilik toko melihat "thumbnail berita gada semua".
#
#   Sekarang: berkas untracked di nexshop-frontend/images/ DIPERTAHANKAN
#   (gambar adalah aset produksi, bukan sampah), sisanya dipindah.
#
# PAKAI
#   bash scripts/deploy-server.sh "pesan commit"
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

PESAN="${1:-deploy}"
REMOTE="${NEXSHOP_SSH:-nexshop}"
DIR="/var/www/NEXSHOP_ALL"
STAMP="$(date +%Y%m%d-%H%M%S)"

echo "== push ke GitHub =="
git add -A
if ! git diff --cached --quiet; then
    git commit -m "$PESAN"
fi
git push origin main

echo "== tarik di server =="
ssh "$REMOTE" "bash -s" <<REMOTE_SCRIPT
set -e
cd $DIR
# Pindahkan berkas untracked KECUALI aset gambar (aset produksi).
git status --short --untracked-files=all \
  | awk '\$1=="??"{print substr(\$0,4)}' \
  | grep -v '^nexshop-frontend/images/' \
  | while read -r f; do
        mkdir -p "/tmp/sisa-$STAMP/\$(dirname "\$f")"
        mv "\$f" "/tmp/sisa-$STAMP/\$f" 2>/dev/null || true
    done
git checkout -f
git pull origin main
pm2 restart nexshop-backend >/dev/null
echo "deploy selesai, gambar tetap: \$(ls nexshop-frontend/images | wc -l) berkas"
REMOTE_SCRIPT
