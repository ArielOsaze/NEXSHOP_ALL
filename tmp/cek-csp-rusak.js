/**
 * VERIFIKASI: apakah halaman-halaman itu benar-benar diblokir CSP?
 * Jangan percaya script sendiri — buka halamannya dan lihat pelanggarannya.
 */
"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
const HALAMAN = ["index.html", "reseller.html", "berita.html", "docs-reseller.html", "portal-reseller", "berita-artikel.html"];
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    for (const h of HALAMAN) {
        const p = await b.newPage();
        const pelanggaran = [];
        p.on("console", (m) => {
            const t = m.text();
            if (/Content Security Policy|Refused to/i.test(t)) pelanggaran.push(t.slice(0, 130));
        });
        try {
            const url = "https://nexshop.cloud/" + h.replace(/\.html$/, "");
            const resp = await p.goto(url, { waitUntil: "networkidle2", timeout: 60000 });
            await new Promise((r) => setTimeout(r, 1200));
            // periksa apakah blok inline benar-benar diterapkan
            const cek = await p.evaluate(() => {
                const gayaInline = document.querySelectorAll("style").length;
                const skripInline = [...document.querySelectorAll("script")].filter((s) => !s.src && s.textContent.trim()).length;
                // apakah CSS benar-benar terpasang?
                const teksBerwarna = [...document.querySelectorAll("h1,h2,p,a,button")].slice(0, 60)
                    .filter((e) => { const c = getComputedStyle(e).color; return c && c !== "rgb(0, 0, 0)" && c !== "rgba(0, 0, 0, 0)"; }).length;
                return { gayaInline, skripInline, teksBerwarna };
            });
            console.log(`  ${h.padEnd(22)} HTTP ${resp ? resp.status() : "?"}  gaya-inline=${cek.gayaInline} skrip-inline=${cek.skripInline} teks-berwarna=${cek.teksBerwarna}  pelanggaran=${pelanggaran.length}`);
            if (pelanggaran.length) pelanggaran.slice(0, 2).forEach((x) => console.log("      " + x));
        } catch (e) {
            console.log(`  ${h.padEnd(22)} GAGAL: ${e.message.slice(0, 70)}`);
        }
        await p.close();
    }
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
