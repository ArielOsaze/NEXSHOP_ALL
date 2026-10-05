"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await p.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 2000));
    await p.screenshot({ path: path.join(__dirname, "skrg-1-awal.png"), fullPage: false });

    // Isi data supaya kekuatan password & kartu terlihat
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
    await new Promise((r) => setTimeout(r, 700));
    await p.screenshot({ path: path.join(__dirname, "skrg-2-terisi.png"), fullPage: true });

    // Info font & ikon yang benar-benar terpakai
    const info = await p.evaluate(() => {
        const fontDipakai = new Set();
        document.querySelectorAll("#regStep1 *, #regStep2 *, .tv-auth-card *").forEach((e) => {
            const f = getComputedStyle(e).fontFamily;
            fontDipakai.add(f.split(",")[0].replace(/["']/g, ""));
        });
        const ikon = [];
        document.querySelectorAll("#regStep1 i, #regStep2 i, .tv-auth-card i").forEach((e) => {
            const c = (e.className || "").toString();
            if (/fa-/.test(c)) ikon.push(c.replace("fa-solid ", "").replace("fa-regular ", "").replace("fa-brands ", ""));
        });
        const fontDimuat = [...document.fonts].map((f) => f.family + " " + f.weight + " " + f.status);
        return { fontDipakai: [...fontDipakai], ikon, fontDimuat: [...new Set(fontDimuat)] };
    });
    console.log("FONT dipakai di form:");
    info.fontDipakai.forEach((f) => console.log("   " + f));
    console.log("\nFONT yang benar-benar termuat:");
    info.fontDimuat.slice(0, 12).forEach((f) => console.log("   " + f));
    console.log("\nIKON di form (" + info.ikon.length + "):");
    console.log("   " + info.ikon.join(", "));
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
