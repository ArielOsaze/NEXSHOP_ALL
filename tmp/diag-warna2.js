"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1000 });
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await p.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 1500));

    // klik lalu TUNGGU transisi selesai (border-color 160ms)
    await p.evaluate(() => document.querySelector(".channel-card").click());
    await new Promise((r) => setTimeout(r, 700));   // <<< jeda yang sebelumnya tidak ada

    const d = await p.evaluate(() => {
        const k = document.querySelector(".channel-card.is-aktif");
        const s = getComputedStyle(k);
        // aturan mana yang benar-benar menang?
        let menang = [];
        for (const sh of document.styleSheets) {
            try {
                for (const r of sh.cssRules) {
                    if (r.selectorText && r.selectorText.includes("channel-card.is-aktif") && !r.selectorText.includes(" ")) {
                        menang.push({ berkas: sh.href.split("/").pop().split("?")[0], selector: r.selectorText, border: r.style.borderColor });
                    }
                }
            } catch (e) {}
        }
        return { border: s.borderColor, background: s.backgroundColor, boxShadow: s.boxShadow.slice(0, 60), menang };
    });
    console.log("  SETELAH transisi selesai:");
    console.log("    border   :", d.border);
    console.log("    background:", d.background);
    console.log("    boxShadow:", d.boxShadow);
    console.log("\n  aturan yang cocok:");
    d.menang.forEach((m) => console.log(`    ${m.berkas.padEnd(28)} ${m.selector}`));
    const ungu = /124, 108, 245|7c6cf5/i.test(d.border);
    console.log(`\n  -> warna aksen ${ungu ? "UNGU (benar)" : "BUKAN ungu (masih salah)"}`);
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
