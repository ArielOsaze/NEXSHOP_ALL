"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");

// ── Gabungan SEMUA CSS portal yang BENAR-BENAR dimuat halaman ─────────────
// Regtest lama membaca satu berkas (portal-reseller.css) yang sudah dihapus
// bersama desain lama. Membaca gabungan dari <link> di HTML membuat uji ini
// tidak bergantung pada nama berkas tertentu, dan tetap menguji hal yang
// sama: apakah aturannya ADA di CSS yang dikirim ke browser.
function __bacaCssPortal() {
    const html = fs.readFileSync(path.join(__dirname, "..", "nexshop-frontend", "portal-reseller.html"), "utf8");
    const berkas = [...html.matchAll(/href="([^"]*portal-reseller[^"]*\.css)[^"]*"/g)]
        .map((m) => m[1].replace(/^\//, ""))
        .filter((v, i, a) => a.indexOf(v) === i);
    return berkas
        .map((f) => {
            const p = path.join(__dirname, "..", "nexshop-frontend", f);
            return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
        })
        .join("\n");
}

const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
const portal = __bacaCssPortal();
const docs = read("nexshop-frontend/docs-reseller.css");

// #ktpDropzone / #ktpUploadPrompt berasal dari desain portal LAMA -- elemen
// itu sudah tidak ada lagi (alurnya sekarang #ktpIdlePanel -> kamera ->
// pratinjau). Yang diuji sekarang: SELURUH alur verifikasi KTP punya gaya
// gelap, dan tidak memakai token aksen yang tidak terdefinisi.
assert.match(portal, /ktpIdlePanel[\s\S]{0,500}background:\s*var\(--dk-/i,
    "panel awal KTP harus punya latar tema gelap");
assert.match(portal, /ktp-cam-wrap[\s\S]{0,500}background:\s*var\(--dk-/i,
    "panel kamera KTP harus punya latar tema gelap");
assert.match(portal, /ktp-preview-wrap[\s\S]{0,500}background:\s*var\(--dk-/i,
    "panel pratinjau KTP harus punya latar tema gelap");
assert.doesNotMatch(portal, /color:\s*var\(--portal-accent\)/i, "portal tidak boleh memakai token aksen yang tidak terdefinisi");




assert.match(docs, /--docs-cyan:\s*#0e7490/i);
assert.match(docs, /\.reseller-docs-page\s+\.docs-endpoint-url[\s\S]*?color:\s*var\(--docs-ink\)/i);
assert.match(docs, /\.reseller-docs-page\s+\.docs-http-method--get[\s\S]*?color:\s*#087f69/i);
assert.match(docs, /\.reseller-docs-page\s+\.docs-http-method--post[\s\S]*?color:\s*#0647a0/i);
assert.match(docs, /\.reseller-docs-page\s+\.docs-code-content\s+\.comment[\s\S]*?color:\s*#9ca3af/i);
assert.match(docs, /\.reseller-docs-page\s+\.mkt-nav-links[\s\S]*?background:\s*var\(--docs-surface\)/i);
assert.match(docs, /\.reseller-docs-page\s+\.docs-cta-actions\s+\.mkt-btn-secondary[\s\S]*?color:\s*var\(--docs-blue-dark\)/i);

console.log("sim99_remaining_contrast_contract: passed");
