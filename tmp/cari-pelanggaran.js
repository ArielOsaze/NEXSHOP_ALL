"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await p.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 2500));
    // Cari elemen <style> yg tidak ada hash-nya / blok yg diblokir
    const info = await p.evaluate(() => {
        const gaya = [...document.querySelectorAll("style")];
        return gaya.map((s, i) => ({
            indeks: i,
            panjang: s.textContent.length,
            // apakah lembar gaya ini benar-benar terpasang?
            terpasang: !!s.sheet,
            jumlahAturan: s.sheet ? s.sheet.cssRules.length : 0,
            awal: s.textContent.trim().slice(0, 70)
        }));
    });
    console.log("  blok <style> di halaman:");
    for (const g of info) {
        console.log(`    #${g.indeks} panjang=${g.panjang} terpasang=${g.terpasang} aturan=${g.jumlahAturan}`);
        console.log(`       "${g.awal}"`);
    }
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
