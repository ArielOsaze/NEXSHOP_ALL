"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    const blokir = [];
    p.on("console", (m) => { const t = m.text(); if (/violates|Refused/i.test(t)) blokir.push(t.slice(0, 90)); });
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 3000));
    const gaya = await p.evaluate(() => {
        const blok = [...document.querySelectorAll("style")];
        return blok.map((s, i) => ({ i, panjang: s.textContent.length, terpasang: !!s.sheet, aturan: s.sheet ? s.sheet.cssRules.length : 0 }));
    });
    console.log("  blok <style>:");
    for (const g of gaya) console.log(`    #${g.i} panjang=${g.panjang} terpasang=${g.terpasang} aturan=${g.aturan}`);
    // apakah cookie-consent.css termuat?
    const css = await p.evaluate(() => {
        const l = document.getElementById("nexshopCookieStyles");
        return l ? { ada: true, tag: l.tagName, href: l.href } : { ada: false };
    });
    console.log("  gaya cookie:", JSON.stringify(css));
    console.log("  pelanggaran CSP:", blokir.length);
    blokir.slice(0, 3).forEach((x) => console.log("    " + x));
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
