#!/usr/bin/env node
/**
 * Apakah portal reseller benar-benar RUSAK di produksi, atau hanya hash-nya
 * yang tidak cocok tapi tidak berpengaruh?
 *
 * KENAPA INI PENTING
 *   Halaman bisa menjawab HTTP 200 sementara JavaScript-nya diblokir CSP.
 *   Persis itu yang pernah terjadi pada marketplace: halaman tampil, tapi
 *   katalog, pencarian, dan checkout semuanya mati. Satu-satunya cara tahu
 *   adalah membuka dengan browser sungguhan.
 *
 * YANG DIPERIKSA
 *   1. Apakah script inline portal benar-benar jalan (API_BASE terdefinisi)?
 *   2. Apakah token gaya portal berlaku (warna --tv-navy-dark terbaca)?
 *   3. Error CSP apa saja yang muncul di console?
 */

"use strict";

const fs = require("fs");
const path = require("path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

// Path Chrome dicari lintas platform. Sebelumnya hanya path Windows yang
// didaftarkan, jadi di VPS `chrome` bernilai undefined dan kontrak ini GAGAL
// DIJALANKAN -- artinya hasil "sehat" yang lama tidak pernah terbukti.
const chrome = [
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    process.env.CHROME_PATH,
].filter(Boolean).find(fs.existsSync);
if (!chrome) { console.error("Chrome/Chromium tidak ditemukan."); process.exit(1); }

(async () => {
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

        const consoleErrors = [];
        page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
        page.on("pageerror", (e) => consoleErrors.push("pageerror: " + e.message));

        const res = await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "domcontentloaded", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 6000));

        const state = await page.evaluate(() => {
            const root = getComputedStyle(document.documentElement);
            return {
                status: document.readyState,
                // CATATAN: `const API_BASE` di top-level TIDAK muncul sebagai
                // window.API_BASE — binding const/let hidup di scope script, bukan
                // di objek global. Memeriksa window.API_BASE akan melaporkan
                // "diblokir" padahal semuanya jalan. Yang benar: periksa fungsi
                // yang dideklarasikan di blok yang SAMA, karena function
                // declaration memang menjadi properti global.
                portalFetchDeclared: typeof window.portalFetchWithTimeout,
                portalLogoutDeclared: typeof window.portalLogout,
                // penanda bahwa blok inline benar-benar dieksekusi:
                inlineScriptRan: typeof window.portalFetchWithTimeout === "function",
                // gaya inline: apakah token portal berlaku?
                navyDark: root.getPropertyValue("--tv-navy-dark").trim(),
                bodyBg: getComputedStyle(document.body).backgroundColor,
                // apakah halaman punya konten nyata?
                textLength: document.body.innerText.trim().length,
                title: document.title,
            };
        });

        const cspErrors = consoleErrors.filter((e) => /Content Security Policy|Refused to (execute|apply)/i.test(e));

        console.log("=".repeat(74));
        console.log("PORTAL RESELLER DI PRODUKSI — APAKAH BENAR-BENAR RUSAK?");
        console.log("=".repeat(74));
        console.log(`HTTP              : ${res.status()}`);
        console.log(`judul             : ${state.title}`);
        console.log(`panjang teks      : ${state.textLength} karakter`);
        console.log(`portalFetchWithTimeout: ${state.portalFetchDeclared}`);
        console.log(`portalLogout          : ${state.portalLogoutDeclared}`);
        console.log(`--tv-navy-dark    : ${state.navyDark || "(KOSONG — token gaya diblokir)"}`);
        console.log(`warna latar body  : ${state.bodyBg}`);
        console.log();
        console.log(`error CSP         : ${cspErrors.length}`);
        cspErrors.slice(0, 4).forEach((e) => console.log("   - " + e.slice(0, 150)));

        console.log();
        const scriptBlocked = !state.inlineScriptRan;
        const styleBlocked = !state.navyDark;
        console.log("DIAGNOSIS:");
        console.log(`  script inline portal : ${scriptBlocked ? "DIBLOKIR CSP  <-- RUSAK" : "jalan"}`);
        console.log(`  token gaya portal    : ${styleBlocked ? "DIBLOKIR CSP  <-- RUSAK" : "berlaku"}`);
        console.log();
        console.log(scriptBlocked || styleBlocked
            ? "  => Portal RUSAK di produksi (bug yang sudah ada sebelumnya)."
            : "  => Portal SEHAT; hash yang tidak cocok itu tidak berpengaruh.");

    } finally {
        await browser.close();
    }
})().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
