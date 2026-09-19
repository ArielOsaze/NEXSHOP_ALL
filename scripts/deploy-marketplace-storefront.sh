#!/usr/bin/env bash
# Deploy the marketplace storefront to the VPS, then verify it there.
#
# WHY A SCRIPT
#   The server was unreachable while the work was done, so the deploy steps are
#   written down instead of typed from memory. Running this once is enough; it
#   stops on the first failure rather than leaving the site half-deployed.
#
# USAGE (from the repo root, on the machine that can reach the VPS):
#   bash scripts/deploy-marketplace-storefront.sh
#
# It is safe to re-run: every step is idempotent.

set -euo pipefail

HOST="${NEXSHOP_HOST:-nexshop}"
REMOTE_DIR="${NEXSHOP_DIR:-/var/www/NEXSHOP_ALL}"

say() { printf '\n=== %s ===\n' "$1"; }

say "1. Pull the committed work on the server"
ssh -o BatchMode=yes "$HOST" "cd '$REMOTE_DIR' && git fetch origin main && git merge --ff-only origin/main"

say "2. Re-hash any inline scripts into the live CSP"
# The inline script in marketplace.html changed, so its hash must be present in
# the LIVE nginx config as well as the repo copy. Surgical only: the live config
# also serves /wa-gateway/ and must not be overwritten.
ssh -o BatchMode=yes "$HOST" "cd '$REMOTE_DIR' && python3 audit-inline-csp.py --apply >/dev/null && echo 'CSP hashes applied'"

say "3. Validate and reload nginx"
ssh -o BatchMode=yes "$HOST" "sudo nginx -t && sudo systemctl reload nginx && echo 'nginx reloaded'"

say "4. Confirm the new assets are served"
for asset in marketplace-storefront.css marketplace-storefront-tokens.css marketplace-storefront.js; do
    code=$(ssh -o BatchMode=yes "$HOST" "curl -s -o /dev/null -w '%{http_code}' 'http://127.0.0.1/$asset'")
    printf '  %-36s HTTP %s\n' "$asset" "$code"
    [ "$code" = "200" ] || { echo "  !! $asset tidak tersaji"; exit 1; }
done

say "5. Run the storefront flow contract on the server"
ssh -o BatchMode=yes "$HOST" "cd '$REMOTE_DIR' && node regtest/qa_marketplace_storefront_flow.js"

say "6. Run the existing marketplace contracts (regression check)"
for t in qa_marketplace_text_contrast.js qa_marketplace_text_collision.js \
         qa_marketplace_palette.js qa_marketplace_launcher_flow.js \
         qa_marketplace_task_first_layout.js qa_marketplace_promo_production.js \
         qa_marketplace_promo_live.js qa_marketplace_sharpness.js; do
    printf '  %-44s ' "$t"
    ssh -o BatchMode=yes "$HOST" "cd '$REMOTE_DIR' && node --max-old-space-size=2048 regtest/$t 2>&1 | grep -E '^RESULT' | tail -1"
done

say "DONE"
ssh -o BatchMode=yes "$HOST" "cd '$REMOTE_DIR' && printf 'HEAD='; git rev-parse --short HEAD"
