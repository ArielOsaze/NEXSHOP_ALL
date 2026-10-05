"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.setViewport({ width: 393, height: 851, isMobile: true, hasTouch: true });
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await p.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 1500));
    await p.evaluate(() => {
        const isi = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        isi("regEmail", "a@b.com"); isi("regPassword", "rahasia123"); isi("regFullname", "Budi");
        isi("regWhatsapp", "081234567890"); isi("regNik", "3374110602050001");
        document.getElementById("btnLanjutStep2")?.click();
    });
    await new Promise((r) => setTimeout(r, 1200));
    const out = await p.evaluate(() => {
        // urutkan semua elemen besar di langkah 2 berdasarkan posisi vertikal
        const baris = [];
        document.querySelectorAll("#regStep2 > *, #regStep2 .reg-group, #regStep2 fieldset, #regStep2 > div").forEach((e) => {
            const r = e.getBoundingClientRect();
            if (r.height > 12) {
                baris.push({
                    tag: e.tagName,
                    cls: (e.className || "").toString().slice(0, 46),
                    atas: Math.round(r.top + window.scrollY),
                    bawah: Math.round(r.bottom + window.scrollY),
                    h: Math.round(r.height),
                    teks: (e.textContent || "").trim().slice(0, 40)
                });
            }
        });
        baris.sort((a, c) => a.atas - c.atas);
        // hitung celah antar elemen berurutan
        for (let i = 1; i < baris.length; i++) baris[i].celahDariAtas = baris[i].atas - baris[i - 1].bawah;
        return baris.slice(0, 22);
    });
    console.log("elemen di langkah 2 (urut atas->bawah):\n");
    for (const e of out) {
        console.log(`  ${String(e.atas).padStart(5)}-${String(e.bawah).padStart(5)} h=${String(e.h).padStart(4)} celah=${String(e.celahDariAtas).padStart(4)} ${e.tag}.${e.cls} "${e.teks}"`);
    }
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
