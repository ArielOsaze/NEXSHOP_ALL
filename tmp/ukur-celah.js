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
    const celah = await p.evaluate(() => {
        const cari = (sel) => { const e = document.querySelector(sel); return e ? e.getBoundingClientRect() : null; };
        const face = cari(".face-panel") || cari("#facePanel");
        const catatan = cari("#regNotes") || [...document.querySelectorAll("textarea")].map((t) => t.getBoundingClientRect())[0];
        const label = [...document.querySelectorAll("label,span,div")].find((e) => /Catatan untuk Verifikator/i.test(e.textContent || "") && e.children.length === 0);
        const r = { faceBawah: face ? Math.round(face.bottom) : null, labelAtas: label ? Math.round(label.getBoundingClientRect().top) : null };
        r.celah = (r.faceBawah !== null && r.labelAtas !== null) ? r.labelAtas - r.faceBawah : null;
        // elemen apa saja di antara keduanya
        if (r.celah !== null && r.celah > 0) {
            const antara = [];
            document.querySelectorAll("#regStep2 *").forEach((e) => {
                const b = e.getBoundingClientRect();
                if (b.top >= r.faceBawah - 2 && b.bottom <= r.labelAtas + 2 && b.height > 10) {
                    antara.push({ tag: e.tagName, cls: (e.className || "").toString().slice(0, 40), h: Math.round(b.height), hidden: e.hidden });
                }
            });
            r.antara = antara.slice(0, 6);
        }
        return r;
    });
    console.log(JSON.stringify(celah, null, 2));
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
