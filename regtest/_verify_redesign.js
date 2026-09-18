#!/usr/bin/env node
/**
 * Lihat hasil redesign marketplace dan ukur apa yang berubah.
 *
 * KENAPA
 *   "Sudah dirombak" hanya bisa dibuktikan dengan gambar dan angka. Skrip ini
 *   mengambil tangkapan layar dalam KEDUA tema dan mengukur hal-hal yang
 *   mencirikan bahasa desain template: apakah hero benar-benar kartu
 *   bergradien, apakah ubin kategori berwarna, apakah sudutnya membesar,
 *   dan apakah tombol ganti tema bekerja.
 */

"use strict";

const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(fs.existsSync);

(async () => {
    const browser = await puppeteer.launch({ executablePath: chrome, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"] });
    try {
        for (const theme of ["light", "dark"]) {
            const page = await browser.newPage();
            await page.setViewport({ width: 1440, height: 1000 });

            await page.goto("https://nexshop.cloud/", { waitUntil: "domcontentloaded", timeout: 45000 });
            await page.evaluate((t) => {
                localStorage.setItem("nexshop-public-theme", t);
                document.cookie = "nexshop_user_theme=" + t + "; path=/; max-age=86400";
            }, theme);

            await page.goto(`https://nexshop.cloud/marketplace?theme=${theme}`, { waitUntil: "domcontentloaded", timeout: 45000 });
            await new Promise((r) => setTimeout(r, 11000));

            const m = await page.evaluate(() => {
                const cs = (sel, prop) => {
                    const el = document.querySelector(sel);
                    return el ? getComputedStyle(el)[prop] : null;
                };
                const hero = document.querySelector(".mkt-hero");
                const heroCS = hero ? getComputedStyle(hero) : null;
                const tiles = [...document.querySelectorAll(".cat-btn-icon")].slice(0, 12);
                const tileBgs = tiles.map((t) => getComputedStyle(t).backgroundImage.slice(0, 60));
                const uniqueTileBgs = new Set(tileBgs.filter((b) => b && b !== "none"));
                const card = document.querySelector(".market-card");
                const action = document.querySelector(".mkt-banking-action");
                return {
                    themeAttr: document.documentElement.getAttribute("data-theme"),
                    bodyBg: getComputedStyle(document.body).backgroundColor,
                    heroExists: Boolean(hero),
                    heroBgImage: heroCS ? heroCS.backgroundImage.slice(0, 70) : null,
                    heroRadius: heroCS ? heroCS.borderRadius : null,
                    heroHeight: hero ? Math.round(hero.getBoundingClientRect().height) : 0,
                    heroTextColor: cs(".mkt-hero h1", "color"),
                    tileCount: tiles.length,
                    uniqueTileGradients: uniqueTileBgs.size,
                    tileRadius: tiles[0] ? getComputedStyle(tiles[0]).borderRadius : null,
                    tileSize: tiles[0] ? Math.round(tiles[0].getBoundingClientRect().width) : 0,
                    cardRadius: card ? getComputedStyle(card).borderRadius : null,
                    actionBg: action ? getComputedStyle(action).backgroundColor : null,
                    actionTextColor: action ? getComputedStyle(action).color : null,
                    actionHeight: action ? Math.round(action.getBoundingClientRect().height) : 0,
                    toggleExists: Boolean(document.getElementById("mktThemeToggle")),
                    toggleIcon: document.querySelector("#mktThemeToggle i")?.className || null,
                    searchBtnH: (() => { const b = document.querySelector(".mkt-search-btn"); return b ? Math.round(b.getBoundingClientRect().height) : 0; })(),
                    productCards: document.querySelectorAll("#marketGrid .market-card").length,
                    promoCards: document.querySelectorAll(".mktp-card").length,
                    docScrollW: document.documentElement.scrollWidth,
                    docClientW: document.documentElement.clientWidth,
                };
            });

            console.log("=".repeat(74));
            console.log(`TEMA: ${theme.toUpperCase()}  (data-theme="${m.themeAttr}")`);
            console.log("=".repeat(74));
            console.log(`  latar body            : ${m.bodyBg}`);
            console.log(`  hero ada              : ${m.heroExists}`);
            console.log(`  hero gradien          : ${m.heroBgImage}`);
            console.log(`  hero radius / tinggi  : ${m.heroRadius} / ${m.heroHeight}px`);
            console.log(`  warna judul hero      : ${m.heroTextColor}`);
            console.log(`  ubin kategori         : ${m.tileCount} (gradien unik: ${m.uniqueTileGradients})`);
            console.log(`  ubin radius / ukuran  : ${m.tileRadius} / ${m.tileSize}px`);
            console.log(`  radius kartu produk   : ${m.cardRadius}`);
            console.log(`  tombol aksi           : latar ${m.actionBg} teks ${m.actionTextColor} tinggi ${m.actionHeight}px`);
            console.log(`  tombol tema           : ${m.toggleExists ? "ADA" : "TIDAK ADA"} (ikon: ${m.toggleIcon})`);
            console.log(`  tombol cari tinggi    : ${m.searchBtnH}px`);
            console.log(`  kartu produk / promo  : ${m.productCards} / ${m.promoCards}`);
            console.log(`  overflow horizontal   : ${m.docScrollW > m.docClientW + 1 ? "ADA  <-- MASALAH" : "tidak"}`);

            await page.screenshot({ path: `/tmp/redesign-${theme}-top.png` });
            await page.screenshot({ path: `/tmp/redesign-${theme}-full.png`, fullPage: true });
            console.log(`  tangkapan layar       : /tmp/redesign-${theme}-top.png`);
            console.log();

            await page.close();
        }

        // Uji tombol ganti tema benar-benar bekerja.
        console.log("=".repeat(74));
        console.log("UJI TOMBOL GANTI TEMA");
        console.log("=".repeat(74));
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto("https://nexshop.cloud/marketplace?toggletest=1", { waitUntil: "domcontentloaded", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 10000));

        // PENTING: cookie-consent.js menghapus pilihan tema kalau pengguna
        // memilih "Hanya Esensial" — tema dianggap cookie preferensi. Jadi
        // sebelum menguji, izin preferensi harus diberikan dulu. Tanpa ini,
        // temanya memang sengaja dihapus dan tombolnya tampak rusak padahal
        // bukan.
        await page.goto("https://nexshop.cloud/", { waitUntil: "domcontentloaded", timeout: 45000 });
        await page.evaluate(() => {
            document.cookie = "nexshop_cookie_consent=v1.all; Path=/; Max-Age=31536000; SameSite=Lax";
            localStorage.setItem("nexshop_cookie_consent", "v1.all");
        });

        await page.goto("https://nexshop.cloud/marketplace?toggletest=2", { waitUntil: "domcontentloaded", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 10000));

        const before = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));

        // Klik seperti pengguna. Tombol memuat ulang halaman, jadi navigasinya
        // ditunggu — kalau tidak, yang terukur adalah halaman yang sedang pergi.
        await Promise.all([
            page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => null),
            page.click("#mktThemeToggle"),
        ]);
        await new Promise((r) => setTimeout(r, 9000));

        const after = await page.evaluate(() => ({
            theme: document.documentElement.getAttribute("data-theme"),
            bodyBg: getComputedStyle(document.body).backgroundColor,
            beforeBg: getComputedStyle(document.body, "::before").backgroundColor,
            stored: localStorage.getItem("nexshop-public-theme"),
            cookie: (document.cookie.split("; ").find((c) => c.startsWith("nexshop_user_theme=")) || "").split("=")[1] || null,
            heroBg: (() => { const h = document.querySelector(".mkt-hero"); return h ? getComputedStyle(h).backgroundImage.slice(0, 55) : null; })(),
        }));

        console.log(`  sebelum klik : ${before}`);
        console.log(`  sesudah klik : ${after.theme}`);
        console.log(`  latar body   : ${after.bodyBg}`);
        console.log(`  lapisan body::before : ${after.beforeBg}`);
        console.log(`  tersimpan    : ${after.stored}`);
        console.log(`  cookie       : ${after.cookie}`);
        console.log(`  hero         : ${after.heroBg}`);

        const bgIsLight = /248|250|252/.test(after.bodyBg) || after.bodyBg.includes("255");
        const changed = before !== after.theme;
        console.log(`  => ${changed && bgIsLight ? "TOMBOL BEKERJA, latar ikut berubah" : changed ? "tema berganti TAPI latar tidak  <-- MASALAH" : "TOMBOL TIDAK MENGUBAH APA PUN  <-- MASALAH"}`);

        await browser.close();
    } catch (e) {
        await browser.close();
        throw e;
    }
})().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
