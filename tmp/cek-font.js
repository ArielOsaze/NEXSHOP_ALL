"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2500));
    const f = await p.evaluate(() => {
        // font apa yang diminta halaman?
        const tautan = [...document.querySelectorAll("link[href*=fonts], link[href*=font]")].map((l) => l.href);
        // font apa yang BENAR-BENAR terpakai pada elemen nyata?
        const contoh = ["h1", "h2", "p", "label", "input", "button"];
        const pakai = {};
        for (const sel of contoh) {
            const e = document.querySelector(sel);
            if (e) pakai[sel] = getComputedStyle(e).fontFamily;
        }
        // apakah font kustom benar-benar termuat (bukan jatuh ke cadangan)?
        const termuat = [...document.fonts].filter((x) => x.status === "loaded").map((x) => x.family + " " + x.weight);
        // deteksi: apakah teks benar-benar memakai font kustom?
        const uji = document.createElement("span");
        uji.textContent = "Wwwww";
        uji.style.cssText = "position:absolute;font-size:72px;visibility:hidden";
        document.body.appendChild(uji);
        uji.style.fontFamily = "'Plus Jakarta Sans', monospace";
        const lebarKustom = uji.getBoundingClientRect().width;
        uji.style.fontFamily = "monospace";
        const lebarMono = uji.getBoundingClientRect().width;
        uji.remove();
        return { tautan, pakai, termuat: [...new Set(termuat)], lebarKustom, lebarMono, kustomDipakai: Math.abs(lebarKustom - lebarMono) > 1 };
    });
    console.log("  Tautan font:", f.tautan.length ? f.tautan.join("\n              ") : "(TIDAK ADA)");
    console.log("\n  Font terpakai per elemen:");
    for (const [k, v] of Object.entries(f.pakai)) console.log(`    ${k.padEnd(8)} ${v.split(",")[0]}`);
    console.log("\n  Font kustom termuat:", f.termuat.join(", ") || "(tidak ada)");
    console.log(`  Uji lebar: kustom=${f.lebarKustom.toFixed(1)}px  monospace=${f.lebarMono.toFixed(1)}px`);
    console.log(`  -> font kustom ${f.kustomDipakai ? "BENAR-BENAR DIPAKAI" : "TIDAK dipakai (jatuh ke cadangan)"}`);
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
