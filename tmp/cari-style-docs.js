"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.goto("https://nexshop.cloud/docs-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2500));
    // Cari elemen yang punya atribut style asli (bukan token data-csp-style)
    const hasil = await p.evaluate(() => {
        const keluar = [];
        document.querySelectorAll("[style]").forEach((e) => {
            const s = e.getAttribute("style");
            // token csp-style pendek tanpa titik dua; CSS asli mengandung ':'
            if (s && s.includes(":")) {
                keluar.push({ tag: e.tagName, cls: (e.className || "").toString().slice(0, 30), style: s.slice(0, 80) });
            }
        });
        return keluar;
    });
    console.log("  elemen dgn atribut style CSS asli:", hasil.length);
    hasil.slice(0, 6).forEach((h) => console.log(`    <${h.tag}> .${h.cls}  style="${h.style}"`));
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
