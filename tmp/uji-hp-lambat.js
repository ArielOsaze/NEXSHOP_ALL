/**
 * UJI DENGAN JARINGAN HP LAMBAT + CPU DIBATASI
 *
 * Semua uji sebelumnya memakai koneksi lokal cepat, jadi pemuatan model
 * selalu terlihat "berhasil". Pendaftar nyata memakai data seluler.
 *
 * Yang diuji: berapa lama model termuat pada kecepatan 4G buruk, dan
 * apakah benar-benar menggantung atau hanya lambat.
 */
"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new", args: ["--no-sandbox"]
    });
    const p = await b.newPage();
    await p.setViewport({ width: 393, height: 851, isMobile: true, hasTouch: true });

    // Batasi jaringan: 400 kbps, latensi 400ms (4G buruk di daerah)
    const cdp = await p.target().createCDPSession();
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
        offline: false, latency: 400,
        downloadThroughput: (400 * 1024) / 8,   // 400 kbps
        uploadThroughput: (200 * 1024) / 8
    });

    // Catat setiap unduhan
    const unduhan = [];
    p.on("response", async (r) => {
        const u = r.url();
        if (/face-api|models\/.*\.(bin|json)/.test(u)) {
            const h = r.headers();
            unduhan.push({ nama: u.split("/").slice(-2).join("/"), ukuran: Number(h["content-length"] || 0), status: r.status() });
        }
    });

    console.log("  Jaringan: 400 kbps, latensi 400ms (4G buruk)\n");
    const t0 = Date.now();
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "domcontentloaded", timeout: 180000 });
    console.log(`  halaman HTML termuat: ${Date.now() - t0}ms`);

    await p.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 2000));

    // Ukur pemuatan model — ini yang dilaporkan "stuck di menyiapkan model"
    console.log("\n  Memuat model wajah (batas 300 detik)…");
    const t1 = Date.now();
    const hasil = await p.evaluate(async () => {
        const t = Date.now();
        try {
            await window.NexShopFaceVerification.ensureModels();
            return { ok: true, ms: Date.now() - t, backend: window.faceapi.__backendTerpakai };
        } catch (e) {
            return { ok: false, ms: Date.now() - t, error: String(e.message).slice(0, 120) };
        }
    }).catch((e) => ({ ok: false, error: "timeout evaluasi: " + e.message }));
    console.log(`  hasil: ${hasil.ok ? "BERHASIL" : "GAGAL"} dalam ${((Date.now() - t1) / 1000).toFixed(1)}s`);
    if (hasil.backend) console.log(`  backend: ${hasil.backend}`);
    if (hasil.error) console.log(`  error: ${hasil.error}`);

    console.log("\n  Berkas yang diunduh:");
    let total = 0;
    for (const u of unduhan) {
        total += u.ukuran;
        console.log(`    ${u.nama.padEnd(48)} ${(u.ukuran / 1024 / 1024).toFixed(2)} MB  HTTP ${u.status}`);
    }
    console.log(`\n  TOTAL: ${(total / 1024 / 1024).toFixed(2)} MB`);
    console.log(`  Pada 400 kbps, mengunduh ${(total / 1024 / 1024).toFixed(1)} MB butuh ~${Math.round(total * 8 / 400000)} detik`);

    await b.close();
})().catch((e) => { console.error("gagal:", e.message); process.exitCode = 1; });
