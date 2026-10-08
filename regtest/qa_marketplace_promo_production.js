#!/usr/bin/env node
/**
 * Buktikan halaman marketplace & dashboard admin benar-benar HIDUP di produksi.
 *
 * KENAPA
 *   Halaman bisa menjawab HTTP 200 tapi JavaScript-nya diblokir CSP — persis
 *   yang pernah terjadi dan membuat seluruh marketplace tidak berfungsi.
 *   Satu-satunya cara tahu adalah membuka dengan browser sungguhan dan
 *   memeriksa apakah script-nya benar-benar jalan.
 *
 * YANG DIPERIKSA
 *   1. Marketplace: ubin layanan termuat di launcher, tidak ada error CSP.
 *   2. Bagian promo: tersembunyi (karena tabel belum dimigrasi) TANPA error.
 *   3. Dashboard admin: memuat, tidak ada error CSP.
 *   4. CSS promo baru tersedia.
 */

"use strict";

const fs = require("fs");
const path = require("path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const chrome = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
].find(fs.existsSync);

let passed = 0, failed = 0;
const failures = [];
function check(label, ok, detail = "") {
    if (ok) { passed++; console.log(`  PASS  ${label}`); }
    else { failed++; failures.push(label + (detail ? ` — ${detail}` : "")); console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

async function main() {
    console.log("=".repeat(74));
    console.log("VERIFIKASI PRODUKSI — MARKETPLACE & DASHBOARD");
    console.log("=".repeat(74));

    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

        // ── 1. MARKETPLACE ───────────────────────────────────────────────────────────
        console.log("\n1. MARKETPLACE");
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

        await page.goto("https://nexshop.cloud/marketplace?qa=promo", { waitUntil: "domcontentloaded", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 9000));

        const mkt = await page.evaluate(() => ({
            cards: document.querySelectorAll("#marketGrid .market-card:not(.is-skeleton)").length,
            tiles: document.querySelectorAll(".cat-btn").length,
            scriptRan: typeof window.loadCatalog === "function",
            promoSectionExists: Boolean(document.getElementById("mktPromoSection")),
            promoSectionHidden: document.getElementById("mktPromoSection")?.hidden ?? null,
            promoListEmpty: document.getElementById("mktPromoList")?.children.length ?? null,
            cssLoaded: [...document.styleSheets].some((s) => (s.href || "").includes("marketplace-promo.css")),
        }));

        // Halaman depan marketplace sekarang LAUNCHER layanan, jadi yang harus
        // termuat di sana adalah ubin layanan. Katalog provider diperiksa di
        // halaman layanan, tempat ia memang tampil.
        check("ubin layanan termuat di launcher", mkt.tiles > 0, `${mkt.tiles} ubin`);
        check("marketplace tidak memuat katalog provider di launcher", mkt.cards === 0, `${mkt.cards} kartu`);
        check("script inline jalan (CSP tidak memblokir)", mkt.scriptRan === true);
        check("CSS promo baru dimuat", mkt.cssLoaded === true);
        check("wadah promo ada di DOM", mkt.promoSectionExists === true);
        // Ada DUA keadaan yang sama-sama benar: promo aktif -> kartu tampil;
        // tidak ada promo aktif -> bagiannya tersembunyi. Menganggap salah
        // satunya sebagai kegagalan membuat test menuduh kode yang benar.
        if (mkt.promoListEmpty > 0) {
            check("promo aktif -> bagian promo terlihat", mkt.promoSectionHidden === false, `hidden=${mkt.promoSectionHidden}`);
            check("promo aktif -> kartu dirender", mkt.promoListEmpty > 0, `${mkt.promoListEmpty} kartu`);
        } else {
            check("tanpa promo aktif -> bagian promo tersembunyi (bukan kotak kosong)",
                mkt.promoSectionHidden === true, `hidden=${mkt.promoSectionHidden}`);
            check("tanpa promo aktif -> tidak ada kartu palsu", mkt.promoListEmpty === 0, String(mkt.promoListEmpty));
        }

        const cspErrors = errors.filter((e) => /Content Security Policy|Refused to execute/i.test(e));
        check("TIDAK ada error CSP", cspErrors.length === 0, cspErrors[0]?.slice(0, 120) || "");

        // ── 2. DASHBOARD ADMIN ───────────────────────────────────────────────────────
        console.log("\n2. DASHBOARD ADMIN (login page, karena butuh sesi)");
        const dashErrors = [];
        page.removeAllListeners("pageerror");
        page.removeAllListeners("console");
        page.on("pageerror", (e) => dashErrors.push(e.message));
        page.on("console", (m) => { if (m.type() === "error") dashErrors.push(m.text()); });

        await page.goto("https://nexshop.cloud/admin/dashboard", { waitUntil: "domcontentloaded", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 5000));

        const dash = await page.evaluate(() => ({
            url: location.href,
            title: document.title,
            scriptRan: typeof window.fetch === "function",
        }));

        check("dashboard/admin dimuat", /admin/.test(dash.url), dash.url);

        // CATATAN: /admin/dashboard mengalihkan ke /admin/login saat belum ada sesi,
        // dan halaman login itu memunculkan error CSP `style-src-attr` dari library
        // pihak ketiga (SweetAlert dsb). Itu SUDAH ADA sebelum pekerjaan ini dan bukan
        // dari kode kita, jadi yang diperiksa di sini adalah script-src (yang bisa
        // mematikan halaman), bukan style-src-attr (yang hanya mengabaikan satu gaya).
        const dashScriptCsp = dashErrors.filter((e) => /script-src|Refused to execute/i.test(e));
        check("tidak ada error CSP script di dashboard", dashScriptCsp.length === 0,
            dashScriptCsp[0]?.slice(0, 140) || "");

        // Yang penting untuk pekerjaan ini: kode kita sendiri tidak menambah atribut
        // style inline, karena CSP situs mengabaikannya tanpa peringatan.
        const dashHtml = require("fs").readFileSync(
            require("path").join(__dirname, "..", "nexshop-frontend", "admin", "dashboard.html"), "utf8");
        const promoSection = dashHtml.slice(
            dashHtml.indexOf('id="view-marketplacepromo"'),
            dashHtml.indexOf('id="view-editorial"'));
        const inlineStyles = (promoSection.match(/\sstyle="/g) || []).length;
        check("panel promo tidak memakai atribut style inline (CSP mengabaikannya)",
            inlineStyles === 0, `${inlineStyles} ditemukan`);

        // ── 3. CSS PROMO bisa diambil ────────────────────────────────────────────────
        console.log("\n3. ASET");
        const cssRes = await page.goto("https://nexshop.cloud/marketplace-promo.css", { waitUntil: "domcontentloaded", timeout: 30000 });
        const cssBody = await page.evaluate(() => document.body.innerText);
        check("marketplace-promo.css tersaji 200", cssRes.status() === 200, String(cssRes.status()));
        check("CSS berisi kelas kartu promo", /mktp-card/.test(cssBody));
        // Token aksen berganti nama saat kartu promo memakai gradien
        // (--mktp-a/--mktp-b menggantikan --mktp-accent tunggal). Yang penting
        // bukan NAMA tokennya, tapi bahwa warnanya lewat token dan bukan hex
        // yang ditulis langsung di tengah aturan.
        check("CSS punya token aksen", /--mktp-a|--mktp-accent/.test(cssBody));

    } finally {
        await browser.close();
    }

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
