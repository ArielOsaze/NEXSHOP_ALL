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
    const d = await p.evaluate(() => {
        // apakah CSS desain baru termuat?
        const tautan = [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => l.href.split("/").pop());
        const adaDesain = tautan.some((x) => /desain/.test(x));
        // apakah aturan dari file itu benar-benar ada?
        let aturanDesain = 0, contohAturan = [];
        for (const sh of document.styleSheets) {
            try {
                for (const r of sh.cssRules) {
                    if (r.cssText && r.cssText.includes("--aksen")) { aturanDesain++; if (contohAturan.length < 2) contohAturan.push(r.cssText.slice(0, 90)); }
                }
            } catch (e) {}
        }
        // klik kartu & periksa kelas
        const kartu = document.querySelector(".channel-card");
        kartu.click();
        return {
            tautan, adaDesain, aturanDesain, contohAturan,
            kelasKartu: kartu.className,
            borderKartu: getComputedStyle(kartu).borderColor,
            varAksen: getComputedStyle(document.getElementById("formResellerRegister")).getPropertyValue("--aksen")
        };
    });
    console.log("  CSS termuat:", d.tautan.filter((x) => /reseller/.test(x)).join(", "));
    console.log("  file desain termuat:", d.adaDesain);
    console.log("  aturan dgn --aksen ditemukan:", d.aturanDesain);
    d.contohAturan.forEach((a) => console.log("     " + a));
    console.log("  kelas kartu setelah diklik:", d.kelasKartu);
    console.log("  --aksen terhitung:", d.varAksen.trim() || "(KOSONG)");
    console.log("  border kartu aktif:", d.borderKartu);
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
