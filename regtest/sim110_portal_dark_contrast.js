"use strict";

const assert = require("assert");
const fs = require("fs");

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

const css = __bacaCssPortal();
const darkBrand = /html\.dark\s+\.rs-portal-page\s+\.tv-sidebar-brand\s*,\s*html\[data-theme="dark"\]\s+\.rs-portal-page\s+\.tv-sidebar-brand\s*\{[^}]*background:\s*var\(--portal-surface\)\s*!important/i;
const darkActions = /html\.dark\s+\.rs-portal-page\s+\.tv-topbar-link\s*,[\s\S]*?html\[data-theme="dark"\]\s+\.rs-portal-page\s+\.tv-subvariant-btn\s*\{[^}]*background:\s*var\(--portal-surface-soft\)\s*!important/i;
const darkChart = /html\.dark\s+\.rs-portal-page\s+\.tv-chart-container\s*,\s*html\[data-theme="dark"\]\s+\.rs-portal-page\s+\.tv-chart-container\s*\{[^}]*background:\s*var\(--portal-surface-soft\)\s*!important/i;
assert(darkBrand.test(css), "RED: dark portal brand header harus memakai surface tema gelap, bukan background putih");
assert(darkActions.test(css), "RED: tombol portal dark harus memakai surface soft dan teks kontras");
assert(darkChart.test(css), "RED: chart dark tidak boleh menjadi panel putih");
const darkProductCards = /html\.dark\s+\.rs-portal-page\s+\.tv-product-card-item\s*,\s*html\[data-theme="dark"\]\s+\.rs-portal-page\s+\.tv-product-card-item\s*\{[^}]*background:\s*var\(--portal-surface-soft\)\s*!important[^}]*color:\s*var\(--portal-ink\)\s*!important/i;
assert(darkProductCards.test(css), "RED: kartu katalog produk dark harus memakai surface portal, bukan putih");
assert(!/html\.dark\s+\.rs-portal-page\s+\.tv-auth-card\s*\{[^}]*background:\s*var\(--portal-surface-soft\)/i.test(css), "login auth card tidak boleh ikut diubah oleh override katalog");
const darkDepositApiFields = /html\.dark\s+\.rs-portal-page\s+#view-deposit\s+input\.form-control\s*,[\s\S]*?html\[data-theme="dark"\][\s\S]*?#view-api[^\{]*\{[^}]*background:\s*var\(--portal-surface-soft\)\s*!important[^}]*color:\s*var\(--portal-ink\)\s*!important/i;
assert(darkDepositApiFields.test(css), "RED: field Deposit dan Integrasi API dark tidak boleh memakai background putih");
const darkPrimaryActions = /html\.dark\s+\.rs-portal-page\s+#btnSubmitDeposit\s*,\s*html\.dark\s+\.rs-portal-page\s+#btnSaveSettings\s*,\s*html\[data-theme="dark"\][\s\S]*?#btnSaveSettings\s*\{[^}]*background:\s*var\(--portal-blue\)\s*!important[^}]*color:\s*#06111f\s*!important/i;
assert(darkPrimaryActions.test(css), "RED: CTA Deposit/API dark tidak boleh white-on-white");
console.log("sim110_portal_dark_contrast: PASS");
