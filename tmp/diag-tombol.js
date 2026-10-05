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
    await new Promise((r) => setTimeout(r, 2000));
    const d = await p.evaluate(() => {
        const t = document.getElementById("btnLanjutStep2");
        if (!t) return { ada: false };
        const s = getComputedStyle(t);
        // cari semua aturan yg menyentuh tombol ini
        const aturan = [];
        for (const sh of document.styleSheets) {
            try {
                for (const r of sh.cssRules) {
                    if (r.selectorText && /tv-auth-primary/.test(r.selectorText)) {
                        aturan.push({ berkas: sh.href.split("/").pop().split("?")[0], sel: r.selectorText.slice(0, 60), bg: r.style.background || r.style.backgroundImage || "-", color: r.style.color || "-" });
                    }
                }
            } catch (e) {}
        }
        return {
            ada: true,
            bg: s.backgroundColor, bgImage: s.backgroundImage.slice(0, 70), color: s.color, border: s.borderColor,
            aturan
        };
    });
    console.log("  tombol Lanjut:");
    console.log("    background-color:", d.bg);
    console.log("    background-image:", d.bgImage);
    console.log("    color           :", d.color);
    console.log("    border          :", d.border);
    console.log("\n  aturan CSS yang menyentuh tv-auth-primary:");
    d.aturan.forEach((a) => console.log(`    ${a.berkas.padEnd(26)} ${a.sel.padEnd(62)} bg=${a.bg} color=${a.color}`));
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
