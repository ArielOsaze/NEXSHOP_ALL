/**
 * UJI NYATA: pemuatan model verifikasi wajah di browser sungguhan.
 *
 * Memeriksa hal yang TIDAK bisa dibuktikan oleh regtest statis: apakah
 * browser benar-benar berhasil memuat pustaka + model face-api di bawah
 * kebijakan CSP produksi. Ini penting karena kegagalannya sunyi — CSP
 * memblokir Web Worker tanpa error yang jelas, dan gejalanya cuma
 * "stuck di menyiapkan model".
 *
 * Jalankan: node tmp/uji-face-browser.js
 */

"use strict";

const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const CHROME = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe"
].find((p) => require("fs").existsSync(p));

const URL_UJI = process.argv[2] || "https://nexshop.cloud/portal-reseller";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });

    const konsol = [];
    page.on("console", (m) => konsol.push(`[${m.type()}] ${m.text()}`));
    page.on("pageerror", (e) => konsol.push(`[pageerror] ${e.message}`));
    page.on("requestfailed", (r) => konsol.push(`[gagal] ${r.url().slice(-70)} :: ${r.failure()?.errorText}`));

    console.log(`Membuka ${URL_UJI} …`);
    await page.goto(URL_UJI, { waitUntil: "networkidle2", timeout: 90000 });

    // Modul harus termuat
    const modul = await page.evaluate(() => ({
        ada: typeof window.NexShopFaceVerification === "object",
        verifikasiWajah: typeof (window.NexShopFaceVerification || {}).verifikasiWajah === "function"
    }));
    console.log("Modul:", JSON.stringify(modul));

    // Pemuatan model — ini yang tadinya stuck
    console.log("Memuat model (maks 120 detik)…");
    const hasil = await page.evaluate(async () => {
        const t0 = Date.now();
        try {
            await window.NexShopFaceVerification.ensureModels();
            const nets = window.faceapi ? Object.keys(window.faceapi.nets) : [];
            const terisi = window.faceapi
                ? Object.entries(window.faceapi.nets).filter(([, n]) => n && n.isLoaded).map(([k]) => k)
                : [];
            return { ok: true, ms: Date.now() - t0, terisi, jumlahNet: nets.length };
        } catch (e) {
            return { ok: false, ms: Date.now() - t0, error: String((e && e.message) || e) };
        }
    });
    console.log("Hasil pemuatan model:", JSON.stringify(hasil));

    // Deteksi wajah pada gambar buatan (kanvas kosong) — memastikan
    // mesinnya benar-benar bisa dipakai, bukan sekadar "selesai memuat".
    const deteksi = await page.evaluate(async () => {
        try {
            const c = document.createElement("canvas");
            c.width = 320; c.height = 240;
            const ctx = c.getContext("2d");
            ctx.fillStyle = "#8899aa"; ctx.fillRect(0, 0, 320, 240);
            const hasil = await window.faceapi.detectAllFaces(c, new window.faceapi.TinyFaceDetectorOptions());
            return { ok: true, jumlahWajah: hasil.length };
        } catch (e) {
            return { ok: false, error: String((e && e.message) || e) };
        }
    });
    console.log("Uji deteksi (kanvas kosong, harus 0 wajah):", JSON.stringify(deteksi));

    console.log("\n--- catatan konsol yang relevan ---");
    const penting = konsol.filter((l) => /error|csp|worker|blob|gagal|refused|blocked/i.test(l));
    console.log(penting.length ? penting.slice(0, 12).join("\n") : "(tidak ada error/CSP/worker)");

    await browser.close();

    const lulus = hasil.ok && deteksi.ok && deteksi.jumlahWajah === 0;
    console.log(`\nKESIMPULAN: ${lulus ? "BERHASIL — model termuat & mesin deteksi jalan" : "GAGAL — lihat detail di atas"}`);
    process.exitCode = lulus ? 0 : 1;
})().catch((e) => {
    console.error("Uji gagal dijalankan:", e.message);
    process.exitCode = 1;
});
