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
    await new Promise((r) => setTimeout(r, 2500));
    const d = await p.evaluate(() => {
        const hasil = [];
        document.querySelectorAll(".reg-step").forEach((e, i) => {
            const s = getComputedStyle(e);
            const num = e.querySelector(".reg-step-num");
            hasil.push({
                ke: i + 1,
                kelas: e.className,
                border: s.borderColor,
                background: s.backgroundImage.slice(0, 55) || s.backgroundColor,
                numBg: num ? getComputedStyle(num).backgroundColor : "-",
                numWarna: num ? getComputedStyle(num).color : "-"
            });
        });
        // aturan yang benar-benar menang untuk step aktif
        let menang = [];
        for (const sh of document.styleSheets) {
            try {
                for (const r of sh.cssRules) {
                    if (r.selectorText && /reg-step\.is-active/.test(r.selectorText) && !/ /.test(r.selectorText.trim().replace(/^\.rs-portal-page #formResellerRegister /, ""))) {
                        menang.push({ berkas: sh.href.split("/").pop().split("?")[0], sel: r.selectorText.slice(-45), border: r.style.borderColor });
                    }
                }
            } catch (e) {}
        }
        return { hasil, menang };
    });
    console.log("  penanda langkah:");
    for (const h of d.hasil) {
        console.log(`    langkah ${h.ke} [${h.kelas}]`);
        console.log(`       border: ${h.border}`);
        console.log(`       latar : ${h.background}`);
        console.log(`       nomor : bg=${h.numBg} teks=${h.numWarna}`);
    }
    console.log("\n  aturan .reg-step.is-active yang cocok:");
    d.menang.forEach((m) => console.log(`    ${m.berkas.padEnd(28)} ...${m.sel}  border=${m.border}`));
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
