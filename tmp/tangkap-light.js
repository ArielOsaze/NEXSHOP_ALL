"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1100, deviceScaleFactor: 2 });
    const blokir = [];
    p.on("console", (m) => { const t = m.text(); if (/violates|Refused/i.test(t)) blokir.push(t.slice(0, 90)); });
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await p.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 2200));
    await p.screenshot({ path: path.join(__dirname, "light-1.png"), fullPage: false });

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
    await new Promise((r) => setTimeout(r, 900));
    const f = await p.$("#formResellerRegister");
    if (f) await f.screenshot({ path: path.join(__dirname, "light-2.png") });

    const ukur = await p.evaluate(() => {
        const g = (sel) => { const e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e); return { bg: s.backgroundColor, color: s.color, border: s.borderColor }; };
        return {
            body: g("body"),
            kartu: g(".tv-auth-card"),
            input: g("#regEmail"),
            kartuTerpilih: g(".channel-card.is-aktif"),
            tombol: g("#btnLanjutStep2"),
            tab: g(".tv-auth-tabs button"),
            sakelar: !!document.querySelector(".pr-switch"),
            sakelarPressed: document.querySelector(".pr-switch")?.getAttribute("aria-pressed"),
            shiny: !!document.querySelector(".pr-shiny"),
            spot: document.querySelectorAll(".pr-spot").length,
            sisaFA: document.querySelectorAll("i.fa-solid, i.fas, i.fa-brands").length,
            svg: document.querySelectorAll("svg").length
        };
    });
    console.log("  UKURAN WARNA (harus terang):");
    for (const [k, v] of Object.entries(ukur)) {
        if (v && typeof v === "object") console.log(`    ${k.padEnd(14)} latar ${String(v.bg).padEnd(22)} teks ${v.color}`);
    }
    console.log("\n  KOMPONEN:");
    console.log("    sakelar geser :", ukur.sakelar, "| aria-pressed:", ukur.sakelarPressed);
    console.log("    judul kilau   :", ukur.shiny);
    console.log("    kartu sorot   :", ukur.spot);
    console.log("    ikon SVG      :", ukur.svg);
    console.log("    sisa FontAwesome:", ukur.sisaFA);
    console.log("    pelanggaran CSP:", blokir.length);
    blokir.slice(0, 3).forEach((x) => console.log("      " + x));
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
