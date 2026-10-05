/**
 * AUDIT UI/UX: periksa apa yang BENAR-BENAR dirender browser.
 *
 * Menjawab pertanyaan yang tidak bisa dijawab dari membaca berkas saja:
 * font apa yang sungguh terpakai, ukurannya, warna kontras, dan teks apa
 * yang benar-benar terlihat pendaftar. Dipakai untuk memutuskan perbaikan
 * UI/UX reseller berdasarkan keadaan nyata, bukan dugaan.
 *
 * Jalankan: node tmp/audit-reseller-ui.js [url]
 */

"use strict";

const path = require("path");
const fs = require("fs");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const CHROME = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe"
].find((p) => fs.existsSync(p));

const URL_UJI = process.argv[2] || "https://nexshop.cloud/portal-reseller";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000 });

    const gagal = [];
    page.on("requestfailed", (r) => gagal.push(`${r.url().slice(-60)} :: ${r.failure()?.errorText}`));

    await page.goto(URL_UJI, { waitUntil: "networkidle2", timeout: 90000 });

    // Buka tab pendaftaran supaya formnya terlihat
    await page.evaluate(() => {
        const b = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (b) b.click();
    });
    await new Promise((r) => setTimeout(r, 1500));

    const hasil = await page.evaluate(() => {
        const lihat = (sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const cs = getComputedStyle(el);
            return {
                teks: (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 90),
                fontFamily: cs.fontFamily.split(",")[0].replace(/["']/g, ""),
                fontSize: cs.fontSize,
                fontWeight: cs.fontWeight,
                lineHeight: cs.lineHeight,
                color: cs.color,
                bg: cs.backgroundColor
            };
        };

        // Font yang benar-benar dipakai (bukan yang diklaim di CSS)
        const fontTerpakai = {};
        document.querySelectorAll("h1,h2,h3,label,input,button,p,a,span,td").forEach((el) => {
            const t = (el.textContent || "").trim();
            if (!t) return;
            const f = getComputedStyle(el).fontFamily.split(",")[0].replace(/["']/g, "");
            fontTerpakai[f] = (fontTerpakai[f] || 0) + 1;
        });

        // Apakah font asli benar-benar terunduh?
        const fontTerdownload = performance.getEntriesByType("resource")
            .filter((r) => /\.(woff2?|ttf|otf)(\?|$)/i.test(r.name))
            .map((r) => ({ nama: r.name.split("/").pop().slice(0, 40), ok: r.responseStatus === 200 || r.transferSize > 0 }));

        return {
            fontTerpakai,
            fontTerdownload: fontTerdownload.slice(0, 10),
            jumlahFontGagal: fontTerdownload.filter((f) => !f.ok).length,
            judul: lihat("h1,h2,h3"),
            labelContoh: lihat("label"),
            inputContoh: lihat("input[type=text],input[type=email]"),
            tombolContoh: lihat("button[type=submit]"),
            paragrafContoh: lihat("p"),
            viewport: { w: window.innerWidth, h: window.innerHeight }
        };
    });

    console.log("=== FONT YANG BENAR-BENAR DIPAKAI BROWSER ===");
    Object.entries(hasil.fontTerpakai).sort((a, b) => b[1] - a[1]).forEach(([f, n]) => console.log(`  ${f.padEnd(24)} ${n} elemen`));
    console.log(`  berkas font terunduh: ${hasil.fontTerdownload.length}, gagal: ${hasil.jumlahFontGagal}`);
    hasil.fontTerdownload.slice(0, 5).forEach((f) => console.log(`     ${f.ok ? "OK " : "GAGAL"} ${f.nama}`));

    console.log("\n=== TIPOGRAFI YANG TERLIHAT ===");
    for (const [nama, v] of [["judul", hasil.judul], ["label", hasil.labelContoh], ["input", hasil.inputContoh], ["tombol", hasil.tombolContoh], ["paragraf", hasil.paragrafContoh]]) {
        if (!v) { console.log(`  ${nama}: (tidak ditemukan)`); continue; }
        console.log(`  ${nama.padEnd(9)} ${v.fontFamily} ${v.fontSize} w${v.fontWeight} lh${v.lineHeight}`);
        console.log(`            "${v.teks.slice(0, 70)}"`);
    }

    console.log("\n=== PERMINTAAN GAGAL ===");
    console.log(gagal.length ? gagal.slice(0, 8).join("\n") : "  (tidak ada)");

    await page.screenshot({ path: path.join(__dirname, "audit-portal-reseller.png"), fullPage: false });
    console.log("\nScreenshot: tmp/audit-portal-reseller.png");

    await browser.close();
})().catch((e) => {
    console.error("Gagal:", e.message);
    process.exitCode = 1;
});
