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
    await new Promise((r) => setTimeout(r, 1800));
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
    // potong bagian form saja supaya terlihat detail
    const form = await p.$("#formResellerRegister");
    if (form) await form.screenshot({ path: path.join(__dirname, "banding-form.png") });
    console.log("tersimpan: banding-form.png");

    // ukur warna & font yang BENAR-BENAR terpasang
    const ukur = await p.evaluate(() => {
        const ambil = (sel, nama) => {
            const e = document.querySelector(sel);
            if (!e) return { nama, ada: false };
            const s = getComputedStyle(e);
            return { nama, bg: s.backgroundColor, warna: s.color, font: s.fontFamily.split(",")[0].replace(/["']/g, ""), ukuran: s.fontSize, bobot: s.fontWeight };
        };
        return [
            ambil("body", "body"),
            ambil("#formResellerRegister .form-label", "label"),
            ambil("#formResellerRegister input[type=email]", "input email"),
            ambil(".channel-card", "kartu cara jual"),
            ambil(".channel-card.is-aktif", "kartu terpilih"),
            ambil(".channel-teks strong", "judul kartu"),
            ambil(".channel-ikon", "ikon kartu"),
            ambil(".pw-strength-text", "teks kekuatan"),
            ambil(".reg-step.is-active", "penanda langkah aktif")
        ];
    });
    console.log("\n  elemen                latar                      teks                       font                 ukuran");
    console.log("  " + "-".repeat(112));
    for (const u of ukur) {
        if (!u.ada) continue;
        console.log(`  ${u.nama.padEnd(20)} ${String(u.bg).padEnd(26)} ${String(u.warna).padEnd(26)} ${u.font.padEnd(20)} ${u.ukuran}`);
    }
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
