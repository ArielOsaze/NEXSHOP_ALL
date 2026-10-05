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
    await new Promise((r) => setTimeout(r, 1800));
    // isi sebagian supaya terlihat kekuatan password & kecocokan
    await p.evaluate(() => {
        const isi = (id, v) => { const el = document.getElementById(id); if (el) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } };
        isi("regEmail", "budi.santoso@gmail.com");
        isi("regPassword", "Rahasia123!");
        isi("regPassword2", "Rahasia123!");
        isi("regFullname", "Budi Santoso");
        isi("regWhatsapp", "081234567890");
        isi("regNik", "3374110602050001");
        document.querySelector(".channel-card")?.click();
    });
    await new Promise((r) => setTimeout(r, 600));
    await p.screenshot({ path: path.join(__dirname, "akhir-langkah1.png"), fullPage: true });
    console.log("tersimpan: akhir-langkah1.png");
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
