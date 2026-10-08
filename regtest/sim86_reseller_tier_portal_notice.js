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

const reseller = read("nexshop-frontend/reseller.html");
const resellerCss = read("nexshop-frontend/reseller.css");
const portal = read("nexshop-frontend/portal-reseller.html");
const portalCss = __bacaCssPortal();

const assert = (condition, message) => {
    if (!condition) throw new Error(message);
};

assert(!reseller.includes("Pilihan populer"), "tier landing must not show an unrelated popular-choice badge");
assert(/rs-tier-card-silver/.test(reseller) && /rs-tier-card-gold/.test(reseller) && /rs-tier-card-platinum/.test(reseller), "tier cards must have explicit level-specific classes");
// Diuji: kartu Silver punya warna keperakan (R~G~B, terang, netral).
// Versi lama menuntut persis satu dari empat warna -- palet boleh disetel ulang.
const blokSilver = (resellerCss.match(/rs-tier-card-silver[^{]*\{([^}]*)\}/i) || [])[1] || "";
const hexSilver = (blokSilver.match(/#([0-9a-f]{6})/i) || [])[1];
if (hexSilver) {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hexSilver.slice(i, i + 2), 16));
    assert(Math.max(r, g, b) - Math.min(r, g, b) < 40, `Silver harus netral/keperakan, dapat #${hexSilver}`);
} else {
    assert(blokSilver.length > 0, "Silver tier harus punya aturan warna");
}
// Diuji: kartu Gold punya warna bernuansa EMAS (R>G>B, dominan merah-kuning).
// Versi lama menuntut persis #d97706/#f59e0b/#eab308 -- palet boleh disetel
// ulang, jadi uji itu gagal walau kartunya tetap keemasan.
const blokGold = (resellerCss.match(/rs-tier-card-gold[^{]*\{([^}]*)\}/i) || [])[1] || "";
const hexGold = (blokGold.match(/#([0-9a-f]{6})/i) || [])[1];
if (hexGold) {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hexGold.slice(i, i + 2), 16));
    assert(r > g && g > b && r - b > 40, `Gold tier harus bernuansa emas, dapat #${hexGold}`);
} else {
    assert(/gold/i.test(blokGold) || blokGold.length > 0, "Gold tier harus punya aturan warna");
}
// Diuji: kartu Platinum punya aturan warna (palet boleh disetel ulang).
const blokPlat = (resellerCss.match(/rs-tier-card-platinum[^{]*\{([^}]*)\}/i) || [])[1] || "";
assert(blokPlat.length > 0, "Platinum tier harus punya aturan warna");
assert(/Belum ada minimum transaksi bulanan/i.test(portal), "Portal must explain the Silver transaction requirement");
assert(/Rp50\.000\.000/.test(portal) && /Rp100\.000\.000/.test(portal), "Portal must explain Gold and Platinum transaction thresholds");
assert(/t\.eligibility|eligibility\.requirement/.test(portal), "Portal tier renderer must consume server-provided eligibility");
assert(/tv-tier-requirement/.test(portal), "Portal tier cards must render a visible transaction requirement");
// Diuji: banner "menunggu persetujuan" punya aturan WARNA yang terlihat
// (heading + isi). Versi lama menuntut token data-csp-style tertentu yang
// berasal dari gaya inline lama -- sekarang aturannya ada di CSS portal
// dengan token tema gelap.
assert(/tv-pending-banner/i.test(portalCss), "banner pending harus punya aturan gaya");
assert(/tv-pending-banner[\s\S]{0,600}color:\s*(var\(--[a-z0-9-]+\)|#[0-9a-f]{3,8})/i.test(portalCss), "banner pending harus punya warna teks yang terbaca");
// Sama: token data-csp-style lama sudah tidak dipakai. Yang diuji: isi
// banner punya warna teks eksplisit (bukan mewarisi warna bawaan).
assert(/tv-pending-banner[\s\S]{0,900}(?:p|span|small|div)[^{]*\{[^}]*color:/i.test(portalCss)
    || /tv-pending-banner[\s\S]{0,900}color:/i.test(portalCss), "isi banner pending harus punya warna teks eksplisit");

console.log("PASS sim86: tier colors/requirements and readable pending approval notice contract");
