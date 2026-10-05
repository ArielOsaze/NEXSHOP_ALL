"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.setViewport({ width: 393, height: 851, isMobile: true, hasTouch: true });
    const err = [];
    p.on("pageerror", (e) => err.push("pageerror: " + e.message));
    p.on("console", (m) => { if (m.type() === "error") err.push("console: " + m.text().slice(0, 150)); });

    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await p.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 1500));

    // isi semua field persis seperti user
    const sebelum = await p.evaluate(() => {
        const isi = (id, v) => { const el = document.getElementById(id); if (el) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } };
        isi("regEmail", "testuser@gmail.com");
        isi("regPassword", "rahasia123");
        isi("regFullname", "Budi Santoso");
        isi("regWhatsapp", "081234567890");
        isi("regNik", "3374110602050001");
        isi("regStoreName", "Rex Topup");
        const hasil = {};
        ["regEmail","regPassword","regFullname","regWhatsapp","regNik","regStoreName"].forEach((id) => {
            const el = document.getElementById(id);
            hasil[id] = el ? { nilai: el.value, valid: el.checkValidity(), pesan: el.validationMessage || "" } : "TIDAK ADA";
        });
        hasil.step2Tersembunyi = !!document.getElementById("regStep2")?.hidden;
        return hasil;
    });
    console.log("=== SEBELUM KLIK ===");
    for (const [k, v] of Object.entries(sebelum)) {
        if (k === "step2Tersembunyi") continue;
        console.log(`  ${k.padEnd(15)} valid=${v.valid ? "ya " : "TIDAK"} ${v.pesan ? "pesan: " + v.pesan : ""}`);
    }

    // klik tombol lanjut seperti user (klik sungguhan, bukan .click())
    const tombol = await p.$("#btnLanjutStep2");
    console.log("\ntombol ditemukan:", !!tombol);
    if (tombol) {
        const kotak = await tombol.boundingBox();
        console.log("posisi tombol:", kotak ? `${Math.round(kotak.x)},${Math.round(kotak.y)} ${Math.round(kotak.width)}x${Math.round(kotak.height)}` : "TIDAK TERLIHAT (di luar viewport?)");
        if (kotak) {
            await tombol.click();
        } else {
            await p.evaluate(() => document.getElementById("btnLanjutStep2").click());
            console.log("(dipakai .click() karena tombol tidak terlihat)");
        }
    }
    await new Promise((r) => setTimeout(r, 1500));

    const sesudah = await p.evaluate(() => ({
        step2Tampil: !document.getElementById("regStep2")?.hidden,
        step1Tersembunyi: !!document.getElementById("regStep1")?.hidden,
        // apakah fungsi handler-nya ada?
        adaHandler: typeof window.hlanjutStep2 === "function",
        adaFungsi: typeof window.lanjutStep2 === "undefined" ? "tidak diekspos" : "ada",
        pesanValidasi: [...document.querySelectorAll("input")].map((el) => el.validationMessage).filter(Boolean)
    }));
    console.log("\n=== SESUDAH KLIK ===");
    console.log("  step2 tampil   :", sesudah.step2Tampil);
    console.log("  step1 tersembunyi:", sesudah.step1Tersembunyi);
    console.log("  handler terdaftar:", sesudah.adaHandler);
    if (sesudah.pesanValidasi.length) console.log("  pesan validasi :", sesudah.pesanValidasi.join(" | "));

    if (err.length) { console.log("\n=== ERROR HALAMAN ==="); err.slice(0, 6).forEach((e) => console.log("  " + e)); }
    await b.close();
})().catch((e) => { console.error("gagal:", e.message); process.exitCode = 1; });
