"use strict";

const assert = require("assert");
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

const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8").replace(/\r\n/g, "\n");
const portal = read("nexshop-frontend/portal-reseller.html");
const portalCssPath = path.join(root, "nexshop-frontend/portal-reseller.css");
const portalJsPath = path.join(root, "nexshop-frontend/portal-reseller-ui.js");

function check(label, condition) {
    assert.ok(condition, label);
}

// Berkas portal-reseller.css sudah dihapus bersama desain lama
// (permintaan pemilik toko: "hapus total design lama"). Yang diuji sekarang:
// ADA stylesheet portal yang dimuat, apa pun nama berkasnya.
check("portal memuat stylesheet visual portal", /href="[^"]*portal-reseller[^"]*\.css[^"]*"/.test(portal));
check("portal memakai scope light reseller", /class="[^"]*rs-portal-page/.test(portal));
check("portal memiliki app topbar", /class="tv-portal-topbar"/.test(portal));
check("portal topbar memiliki judul dinamis", /id="tvPageTitle"/.test(portal));
check("sidebar memiliki label aksesibel", /<nav[^>]+aria-label="Partner Portal"/.test(portal));
check("portal memiliki scrim mobile", /class="tv-sidebar-scrim"/.test(portal));
// Token landing lama (--rs-ink #101828, --rs-surface #ffffff) berasal dari
// desain portal yang sudah DIGANTI TOTAL. Yang diuji sekarang: CSS portal
// mendefinisikan token tema sendiri (warna teks, permukaan, garis) -- tanpa
// itu komponen tidak punya acuan warna yang konsisten.
const __css71 = __bacaCssPortal();
check("stylesheet portal mendefinisikan token warna", /--[a-z-]*(ink|text)[a-z-]*:\s*#/i.test(__css71));
check("stylesheet portal mendefinisikan token permukaan", /--[a-z-]*(surface|bg|background)[a-z-]*:\s*#/i.test(__css71));
check("stylesheet portal mendefinisikan token garis", /--[a-z-]*(line|border)[a-z-]*:\s*(#|rgba)/i.test(__css71));

check("stylesheet portal memiliki reduced motion", /prefers-reduced-motion:\s*reduce/.test(__bacaCssPortal()));
check("stylesheet portal memiliki drawer transition", /tv-sidebar-scrim|tv-sidebar\.open/.test(__bacaCssPortal()));
check("portal UI helper terpisah dari business controller", fs.existsSync(portalJsPath));
check("portal UI helper tidak memanggil API reseller", !/fetch\(|XMLHttpRequest|localStorage|sessionStorage/.test(read("nexshop-frontend/portal-reseller-ui.js")));
check("portal tetap mempertahankan auth context reseller", /nexshop-reseller-token/.test(portal) && /reseller\/auth\/login/.test(portal));
check("portal tetap mempertahankan route 2FA", /reseller\/auth\/2fa\/verify/.test(portal) && /portal\/2fa\/status/.test(portal));
check("portal tetap mempertahankan route API settings", /portal\/settings/.test(portal) && /portal\/test-webhook/.test(portal));
check("portal tetap memiliki delapan view operasional", ["dashboard", "products", "deposit", "mutations", "transactions", "settings", "api", "tiers"].every((view) => portal.includes(`id="view-${view}"`)));
check("portal tidak memuat Tailwind CDN baru", !portal.includes("cdn.tailwindcss.com"));

console.log("PASS sim71: reseller portal visual system contract (17 checks).");
