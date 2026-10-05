/**
 * Tangkap bagian-bagian penting UI reseller untuk ditinjau.
 *
 * Menghasilkan beberapa potret supaya bisa dinilai satu per satu: hero,
 * form pendaftaran (yang dikeluhkan terlalu panjang), dan keadaan setelah
 * pendaftaran berhasil. Juga mengumpulkan teks yang benar-benar terlihat
 * supaya penilaian copywriting berdasarkan isi nyata.
 *
 * Jalankan: node tmp/tangkap-reseller.js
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

const DIR = __dirname;

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
    await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });

    // Tutup popup cookie supaya tidak menutupi
    await page.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((b) => {
            if (/terima|accept|setuju|ok/i.test(b.textContent || "")) b.click();
        });
    });
    await new Promise((r) => setTimeout(r, 800));

    // 1. Hero
    await page.screenshot({ path: path.join(DIR, "r1-hero.png") });

    // Buka tab pendaftaran
    await page.evaluate(() => {
        const b = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (b) b.click();
    });
    await new Promise((r) => setTimeout(r, 1500));

    // 2. Form pendaftaran — potret area form saja
    const formBox = await page.evaluate(() => {
        const f = document.getElementById("formResellerRegister");
        if (!f) return null;
        const r = f.getBoundingClientRect();
        return { x: Math.max(0, r.x - 20), y: Math.max(0, r.y - 20), w: r.width + 40, h: Math.min(r.height + 40, 2200) };
    });
    if (formBox) {
        await page.evaluate(() => {
            const f = document.getElementById("formResellerRegister");
            if (f) f.scrollIntoView({ block: "start" });
        });
        await new Promise((r) => setTimeout(r, 600));
        await page.screenshot({ path: path.join(DIR, "r2-form-atas.png") });
        await page.evaluate(() => window.scrollBy(0, 800));
        await new Promise((r) => setTimeout(r, 400));
        await page.screenshot({ path: path.join(DIR, "r3-form-bawah.png") });
    }

    // 3. Kumpulkan teks nyata yang terlihat di form
    const teks = await page.evaluate(() => {
        const f = document.getElementById("formResellerRegister");
        if (!f) return null;
        const out = [];
        f.querySelectorAll("label, button, input, select, textarea, p, small, div").forEach((el) => {
            // Hanya elemen yang langsung memuat teks (bukan wadah besar)
            const langsung = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").trim();
            if (!langsung) return;
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden") return;
            out.push({
                tag: el.tagName.toLowerCase(),
                teks: langsung.replace(/\s+/g, " ").slice(0, 120),
                size: cs.fontSize,
                weight: cs.fontWeight,
                warna: cs.color
            });
        });
        return out;
    });

    console.log("=== TEKS YANG BENAR-BENAR TERLIHAT DI FORM PENDAFTARAN ===");
    (teks || []).forEach((t) => {
        console.log(`  [${t.tag.padEnd(6)} ${t.size.padStart(7)} w${t.weight.padEnd(3)}] ${t.teks}`);
    });

    // 4. Hitung tinggi total form & jumlah field
    const ukuran = await page.evaluate(() => {
        const f = document.getElementById("formResellerRegister");
        if (!f) return null;
        const kolom = f.querySelectorAll("input, select, textarea").length;
        return {
            tinggiForm: Math.round(f.getBoundingClientRect().height),
            jumlahField: kolom,
            tinggiLayar: window.innerHeight
        };
    });
    console.log("\n=== UKURAN FORM ===");
    console.log(`  tinggi form   : ${ukuran.tinggiForm}px`);
    console.log(`  tinggi layar  : ${ukuran.tinggiLayar}px`);
    console.log(`  jumlah field  : ${ukuran.jumlahField}`);
    console.log(`  => pendaftar harus menggulir ~${(ukuran.tinggiForm / ukuran.tinggiLayar).toFixed(1)}x tinggi layar untuk mengisi`);

    await browser.close();
    console.log("\nScreenshot: tmp/r1-hero.png, tmp/r2-form-atas.png, tmp/r3-form-bawah.png");
})().catch((e) => {
    console.error("Gagal:", e.message);
    process.exitCode = 1;
});
