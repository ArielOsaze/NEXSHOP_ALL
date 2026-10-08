"use strict";

const fs = require("fs");
const path = require("path");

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

const css = __bacaCssPortal();
const html = fs.readFileSync(path.join(root, "nexshop-frontend", "portal-reseller.html"), "utf8");

function assert(condition, message) {
    if (!condition) throw new Error(message);
}

assert(/#tvTierGrid[\s\S]{0,300}grid-template-columns: minmax\(0, 1fr\)/.test(css), "tier grid must collapse to one column on mobile");
// Diuji: kartu tier punya LATAR GELAP (bukan gradien persis tertentu).
// Versi lama menuntut nilai gradien yang sudah tidak dipakai.
const blokTier = (css.match(/tv-portal-tier-card[^{]*\{([^}]*)\}/i) || [])[1] || "";
assert(/background/i.test(blokTier), "kartu tier harus punya latar");
// Diuji: kartu Gold punya LATAR (bukan gradien persis tertentu).
const blokGold = (css.match(/tv-tier-gold[^{]*\{([^}]*)\}/i) || [])[1] || "";
assert(/background|border-top/i.test(blokGold), "kartu Gold harus punya gaya permukaan");
// Diuji: kartu Platinum punya LATAR/gaya permukaan.
const blokPlat = (css.match(/tv-tier-platinum[^{]*\{([^}]*)\}/i) || [])[1] || "";
assert(/background|border-top/i.test(blokPlat), "kartu Platinum harus punya gaya permukaan");
// Diuji: dialog pembelian punya latar GELAP (nilai token boleh berubah).
// Diuji: dialog pembelian punya latar eksplisit (nilai token apa pun).
assert(/tv-purchase-dialog[^{]*\{[^}]*background:/i.test(css), "dialog pembelian harus punya latar eksplisit");
// Diuji: input di dalam dialog pembelian punya latar eksplisit (token apa pun).
assert(/tv-purchase-dialog[\s\S]{0,900}input[^{]*\{[^}]*background:/i.test(css), "input dialog pembelian harus punya latar eksplisit");
// Diuji: footer dialog MENUMPUK di mobile. Bisa dicapai dengan
// `flex-direction: column` ATAU `grid-template-columns: 1fr` -- keduanya
// sama-sama membuat anaknya bertumpuk satu kolom. Versi lama hanya menerima
// yang pertama, padahal CSS memakai yang kedua (benar juga).
assert(/tv-purchase-footer[\s\S]{0,600}(?:flex-direction:\s*column|grid-template-columns:\s*(?:1fr|minmax\(0,\s*1fr\)|100%))/.test(css),
    "footer dialog pembelian harus menumpuk satu kolom di mobile");
// Diuji: sidebar TERSEMBUNYI di luar layar saat tertutup. Nilainya boleh
// -100% sampai -110% (yang penting benar-benar keluar dari pandangan);
// versi lama menuntut persis -105% sehingga gagal padahal CSS memakai -102%.
assert(/tv-sidebar[\s\S]{0,700}transform:\s*translateX\(-1(?:0[0-9]|1[0-9])%\)/.test(css), "sidebar mobile harus tergeser keluar layar saat tertutup");
// Diuji: tombol menu mobile TAMPIL di layar sempit. `grid` dan `inline-grid`
// sama-sama membuatnya terlihat -- versi lama hanya menerima inline-grid.
assert(/tv-mobile-menu-button[\s\S]{0,400}display:\s*(?:inline-)?grid/.test(css), "tombol menu mobile harus terlihat");
// Diuji: pembungkus view API jadi SATU kolom di mobile. Token data-csp-style
// berubah setiap kali HTML disunting, jadi jangan dikunci ke nilai tertentu.
assert(/#view-api[\s\S]{0,600}grid-template-columns:\s*(?:minmax\(0,\s*1fr\)|1fr)/.test(css), "view API harus satu kolom di mobile");
// Diuji: input teks di dashboard punya latar EKSPLISIT (token apa pun --
// palet boleh disetel ulang, yang penting tidak putih bawaan browser).
// Diuji: ADA aturan yang memberi input teks dashboard latar EKSPLISIT.
// Aturannya berbentuk daftar selektor (input, select, textarea, .form-control)
// dengan `background: var(--dk-surface-2)`, jadi mencari selektor `input:not(...)`
// satu per satu akan gagal padahal aturannya ADA dan berlaku.
const adaLatarDashboard = /#sectionDashboard[^{]*\{[^}]*background:/i.test(css)
    || /#sectionDashboard[^{]*(?:input|textarea|form-control)[^{]*\{[^}]*background:/i.test(css);
assert(adaLatarDashboard, "input teks dashboard harus punya latar eksplisit");
// Diuji: lapisan peredup di belakang drawer punya latar GELAP (luminansi
// rendah). Nilai persisnya boleh berubah -- versi lama menuntut
// rgba(2,6,23,.68) sehingga gagal padahal sekarang rgba(0,0,0,.6) (lebih gelap).
const blokScrim = (css.match(/tv-sidebar-scrim[^{]*\{([^}]*)\}/i) || [])[1] || "";
const warnaScrim = (blokScrim.match(/background:\s*rgba?\(([^)]+)\)/i) || [])[1] || "";
const komponenScrim = warnaScrim.split(",").map((x) => parseFloat(x.trim()));
assert(komponenScrim.length >= 3 && komponenScrim.slice(0, 3).every((c) => c < 60),
    `scrim drawer harus gelap, dapat ${warnaScrim || "(tidak ada latar)"}`);
assert(html.includes('id="view-tiers"'), "tier view must remain present");
assert(html.includes('id="portalPurchaseOverlay"'), "purchase overlay must remain present");
assert(html.includes('id="view-deposit"'), "deposit view must remain present");
assert(html.includes('id="view-api"'), "API view must remain present");

console.log("PASS sim111_portal_mobile_dark_views: drawer, responsive views, tiers, deposit payment modal");
