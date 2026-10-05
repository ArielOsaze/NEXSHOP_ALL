/**
 * Tangkap tampilan akhir kedua langkah pendaftaran reseller, untuk diperiksa
 * dengan mata. Uji fungsi saja tidak cukup — tampilan yang membingungkan
 * tetap membuat pendaftar gagal walaupun kodenya benar.
 */

"use strict";

const path = require("path");
const fs = require("fs");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"]
    });

    // Desktop
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await page.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((b) => { if (/terima|setuju|accept/i.test(b.textContent || "")) b.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 1500));

    await page.screenshot({ path: path.join(__dirname, "final-langkah1.png"), fullPage: true });
    console.log("tersimpan: final-langkah1.png (langkah 1)");

    // Isi lalu pindah ke langkah 2
    await page.evaluate(() => {
        const isi = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        isi("regEmail", "budi.contoh@gmail.com");
        isi("regPassword", "rahasia123");
        isi("regFullname", "Budi Santoso");
        isi("regWhatsapp", "081234567890");
        isi("regNik", "3374110602050001");
        const usaha = document.getElementById("regBusiness");
        if (usaha) usaha.value = "Top up game dan voucher";
        document.getElementById("btnLanjutStep2")?.click();
    });
    await new Promise((r) => setTimeout(r, 1200));
    await page.screenshot({ path: path.join(__dirname, "final-langkah2.png"), fullPage: true });
    console.log("tersimpan: final-langkah2.png (langkah 2 - verifikasi)");

    // Buka kamera KTP supaya bingkai panduannya terlihat
    await page.evaluate(async () => {
        try {
            await window.NexShopKtpCamera.mulai({ video: document.getElementById("ktpVideo"), onStatus: () => {}, onHasil: () => {} });
            document.getElementById("ktpIdlePanel").hidden = true;
            document.getElementById("ktpCamPanel").hidden = false;
        } catch (e) { console.log("kamera:", e.message); }
    });
    await new Promise((r) => setTimeout(r, 1500));
    await page.screenshot({ path: path.join(__dirname, "final-kamera-ktp.png"), fullPage: false });
    console.log("tersimpan: final-kamera-ktp.png (kamera + bingkai KTP)");

    await browser.close();
})().catch((e) => { console.error("gagal:", e.message); process.exitCode = 1; });
