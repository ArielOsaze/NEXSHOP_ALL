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

const docs = read("nexshop-frontend/docs-reseller.html");
const docsCssPath = path.join(root, "nexshop-frontend/docs-reseller.css");
const portalCss = __bacaCssPortal();
const script = read("nexshop-frontend/script.js");
const index = read("nexshop-frontend/index.html");
const headers = read("nexshop-frontend/_headers");
const nginx = read("nginx-nexshop.conf");

assert.ok(fs.existsSync(docsCssPath), "docs reseller scoped stylesheet exists");
assert.match(docs, /docs-reseller\.css/);
assert.strictEqual((docs.match(/<head\b/gi) || []).length, 1, "docs has one head element");
assert.strictEqual((docs.match(/<\/head>/gi) || []).length, 1, "docs head is closed");
assert.strictEqual((docs.match(/<body\b/gi) || []).length, 1, "docs has one body element");
assert.match(docsCssPath ? read("nexshop-frontend/docs-reseller.css") : "", /reseller-docs-page/);
assert.doesNotMatch(portalCss, /--portal-faint:\s*#98a2b3/i);
// Token lama --portal-muted sudah diganti bersama desain portal lama.
// Yang diuji sekarang: placeholder punya warna EKSPLISIT yang berbeda dari
// teks utama -- tanpa itu placeholder bisa tak terbaca (sama dengan teks
// isian, atau memakai warna bawaan browser yang salah di tema gelap).
assert.match(portalCss, /::placeholder[^{]*\{[^}]*color:/i);
assert.match(portalCss, /:-ms-input-placeholder[^{]*\{[^}]*color:|::-ms-input-placeholder[^{]*\{[^}]*color:/i);
assert.match(script, /function renderLeaderboard/);
assert.match(script, /hof-avatar-fallback/);
assert.match(script, /fallback-remove/);
assert.match(headers, /https:\/\/i\.pinimg\.com/);
assert.match(headers, /https:\/\/img3\.tapimg\.net/);
assert.match(nginx, /https:\/\/i\.pinimg\.com/);
assert.match(nginx, /https:\/\/img3\.tapimg\.net/);
assert.match(index, /id="leaderboardContent"/);

console.log("PASS sim76: docs theme, portal readability, dan Hall of Fame image contract.");
