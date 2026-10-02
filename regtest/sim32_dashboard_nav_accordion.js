"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");

const dashboard = read("nexshop-frontend/admin/dashboard.html");
const script = read("nexshop-frontend/admin/js/dashboard.js");

// PENTING: CSS yang benar-benar di-load dashboard adalah admin-cockpit.css
// (dia di-load paling akhir dan menang). Versi lama test ini memeriksa
// admin/css/style.css — file yang TIDAK dipakai dashboard — sehingga bug
// nyata lolos: selector `+` yang tidak pernah cocok membuat semua sub-menu
// tersembunyi permanen. Setiap berkas CSS yang menyentuh sidebar diperiksa
// di sini supaya bug yang sama tidak bisa lolos lagi lewat berkas lain.
const cssFiles = [
    "nexshop-frontend/admin/css/admin-cockpit.css",
    "nexshop-frontend/admin/css/style.css"
].filter((file) => fs.existsSync(path.join(root, file)));

const style = read("nexshop-frontend/admin/css/style.css");
const cockpit = read("nexshop-frontend/admin/css/admin-cockpit.css");

assert.ok((dashboard.match(/sidebar-section-toggle/g) || []).length >= 5, "kategori sidebar harus berupa tombol toggle");
assert.match(dashboard, /data-nav-group="catalog-sales"/);
assert.match(dashboard, /data-nav-items="catalog-sales"/);
assert.match(dashboard, /aria-expanded="false"/);

// ---------------------------------------------------------------------------
// Struktur DOM: .sidebar-section-items harus ANAK dari .sidebar-nav-group,
// bukan saudaranya. Kalau suatu saat markup diubah jadi sibling, test ini
// gagal dan memberi tahu bahwa selector `>` di CSS harus ikut diubah.
// ---------------------------------------------------------------------------
const grupCatalog = dashboard.match(/<li[^>]*data-nav-group-wrap="catalog-sales"[\s\S]*?<\/li>/)?.[0] || "";
assert.ok(grupCatalog, "grup catalog-sales harus ditemukan di dashboard.html");
assert.match(
    grupCatalog,
    /<li[^>]*class="[^"]*sidebar-nav-group[^"]*"[\s\S]*<button[^>]*class="[^"]*sidebar-section-toggle[^"]*"[\s\S]*<div[^>]*class="[^"]*sidebar-section-items[^"]*"/,
    ".sidebar-section-items harus berada DI DALAM <li class=\"sidebar-nav-group\"> (setelah tombol toggle)"
);

// ---------------------------------------------------------------------------
// CSS: aturan pembuka grup WAJIB memakai child combinator `>`.
// Memakai `+` (adjacent sibling) berarti sub-menu tidak pernah terbuka —
// inilah bug yang membuat seluruh sub-kategori hilang dari sidebar.
// ---------------------------------------------------------------------------
for (const file of cssFiles) {
    const css = read(file);
    const aturanBuka = css.match(/[^\n{]*sidebar-nav-group\.is-open[^\n{]*sidebar-section-items[^\n{]*\{[^}]*max-height[^}]*\}/g) || [];
    assert.ok(aturanBuka.length > 0, `${file}: harus punya aturan pembuka grup (is-open + max-height)`);
    for (const aturan of aturanBuka) {
        assert.doesNotMatch(
            aturan,
            /\.sidebar-nav-group\.is-open\s*\+/,
            `${file}: selector memakai '+' padahal .sidebar-section-items adalah ANAK .sidebar-nav-group — sub-menu tidak akan pernah terbuka. Pakai '>'`
        );
    }
}

// Aturan tertutup (max-height:0) harus ada di cockpit, dan aturan buka harus
// menimpanya dengan max-height lebih besar.
//
// SPESIFISITAS: aturan tertutup TIDAK BOLEH memakai ID (#sidebarNav),
// karena ID (1,1,0) selalu mengalahkan aturan buka berbasis class (0,3,0) —
// berapa pun jumlah class-nya. Kalau ini dilanggar, sub-menu tertutup
// permanen walau kombinatornya sudah benar. Ini bug nyata yang pernah lolos.
const aturanTertutup = cockpit.match(/([^\n{]*)\{[^}]*max-height:\s*0[;\s}]/);
assert.ok(aturanTertutup, "cockpit: aturan tertutup (max-height:0) harus ada");
assert.doesNotMatch(
    aturanTertutup[1],
    /#sidebarNav/,
    "cockpit: aturan tertutup TIDAK boleh memakai ID (#sidebarNav) — ID akan selalu mengalahkan aturan buka berbasis class, sehingga sub-menu tidak pernah terbuka"
);
assert.match(cockpit, /\.sidebar-nav-group\.is-open\s*>\s*\.sidebar-section-items\s*\{[^}]*max-height:\s*(?!0)/, "cockpit: grup terbuka harus membuka max-height");
assert.match(cockpit, /transition:[^;]*(max-height|opacity)/, "cockpit: transisi buka/tutup harus ada");

assert.match(script, /setupSidebarGroups/);
assert.match(script, /openNavGroupForView/);
assert.match(dashboard, /sidebar-dashboard-link[\s\S]{0,180}data-view="dashboard"/);
const overviewGroup = dashboard.match(/data-nav-items="overview"[\s\S]*?<\/div>\s*<\/li>/)?.[0] || "";
assert.doesNotMatch(overviewGroup, /data-view="dashboard"/, "Dashboard harus berdiri sendiri");
assert.match(style, /sidebar-dashboard-link/);
assert.match(style, /sidebar-section-toggle[\s\S]*text-transform:\s*none/);

console.log("sim32_dashboard_nav_accordion: passed");
