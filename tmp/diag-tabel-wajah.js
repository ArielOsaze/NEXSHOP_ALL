"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.setViewport({ width: 1600, height: 1000 });

    // Halaman admin butuh login. Kita periksa berkas & fungsinya saja dulu.
    await p.goto("https://nexshop.cloud/admin/js/reseller.js?v=20261005-kyc-after-approval-1", { waitUntil: "domcontentloaded", timeout: 90000 });
    const isi = await p.evaluate(() => document.body.innerText);

    console.log("  berkas reseller.js dari server:");
    console.log("    ukuran        :", isi.length, "byte");
    console.log("    badgeWajah    :", /function badgeWajah/.test(isi));
    console.log("    Lihat Selfie  :", /Lihat Selfie/.test(isi));
    console.log("    face_match_score dipakai:", /face_match_score/.test(isi));
    console.log("    versi di URL  :", location.search);

    // cek urutan td di dalam rows.map
    const m = isi.match(/return `\s*<tr>([\s\S]*?)<\/tr>/);
    if (m) {
        const td = m[1].match(/<td[^>]*>[\s\S]*?(?=<td|$)/g) || [];
        console.log("\n  urutan <td> yang dirender:");
        td.forEach((t, i) => {
            const bersih = t.replace(/<[^>]+>/g, " ").replace(/\$\{[^}]+\}/g, "…").trim().slice(0, 60);
            console.log(`    ${i + 1}. ${bersih}`);
        });
    }
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
