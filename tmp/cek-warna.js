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
    await p.evaluate(() => {
        const isi = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        isi("regEmail", "b@gmail.com"); isi("regPassword", "rahasia123"); isi("regPassword2", "rahasia123");
        isi("regFullname", "Budi"); isi("regWhatsapp", "081234567890"); isi("regNik", "3374110602050001");
        document.querySelector(".channel-card")?.click();
        document.getElementById("btnLanjutStep2").click();
    });
    await new Promise((r) => setTimeout(r, 1200));

    const w = await p.evaluate(() => {
        const ambil = (sel, nama) => {
            const e = document.querySelector(sel);
            if (!e) return { nama, ada: false };
            const s = getComputedStyle(e);
            return { nama, ada: true, bg: s.backgroundColor, warna: s.color, border: s.borderColor };
        };
        return [
            ambil("textarea", "textarea catatan"),
            ambil("#formResellerRegister input[type=text]", "input teks"),
            ambil("#regStep2 .tv-auth-primary, #btnRegisterSubmit", "tombol Kirim"),
            ambil("[data-csp-onclick='hstartKtpCam']", "tombol Buka Kamera"),
            ambil("[data-csp-onclick='hstartFaceScan']", "tombol Verifikasi Wajah"),
            ambil(".auth-turnstile", "wadah Turnstile"),
            ambil(".reg-group", "kotak kelompok")
        ];
    });
    console.log("  elemen                  latar                        teks");
    console.log("  " + "-".repeat(78));
    for (const x of w) {
        if (!x.ada) { console.log(`  ${x.nama.padEnd(22)} (tidak ditemukan)`); continue; }
        console.log(`  ${x.nama.padEnd(22)} ${String(x.bg).padEnd(28)} ${x.warna}`);
    }
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
