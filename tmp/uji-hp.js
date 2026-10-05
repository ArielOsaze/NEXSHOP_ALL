/**
 * UJI DI UKURAN HP (viewport mobile)
 *
 * Ini perangkat yang dipakai pendaftar, dan di sinilah face scan dilaporkan
 * menggantung. Uji desktop tidak membuktikan apa pun untuk kasus ini, jadi
 * pengujian diulang pada ukuran layar HP dengan sentuhan (touch) diaktifkan.
 *
 * Diuji pada dua kelas perangkat:
 *   - HP menengah (Pixel 5, 393x851)
 *   - HP kecil  (iPhone SE, 375x667)  <- paling ketat untuk tata letak
 */

"use strict";

const path = require("path");
const fs = require("fs");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const PERANGKAT = [
    { nama: "Pixel 5", lebar: 393, tinggi: 851, dpr: 2.75 },
    { nama: "iPhone SE", lebar: 375, tinggi: 667, dpr: 2 }
];

const hasil = [];
const catat = (nama, lulus, detail) => {
    hasil.push({ nama, lulus });
    console.log(`  ${lulus ? "LULUS" : "GAGAL"}  ${nama}${detail ? " — " + detail : ""}`);
};

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: [
            "--no-sandbox", "--disable-dev-shm-usage",
            "--use-fake-ui-for-media-stream",
            "--use-fake-device-for-media-stream"
        ]
    });

    for (const p of PERANGKAT) {
        console.log(`\n=== ${p.nama} (${p.lebar}x${p.tinggi}) ===`);

        const page = await browser.newPage();
        await page.setViewport({
            width: p.lebar, height: p.tinggi,
            deviceScaleFactor: p.dpr, isMobile: true, hasTouch: true
        });
        await page.setUserAgent(
            "Mozilla/5.0 (Linux; Android 13; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
        );

        const err = [];
        page.on("pageerror", (e) => err.push(e.message));

        await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
        await page.evaluate(() => {
            [...document.querySelectorAll("button")].forEach((b) => { if (/terima|setuju/i.test(b.textContent || "")) b.click(); });
            const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
            if (d) d.click();
        });
        await new Promise((r) => setTimeout(r, 1500));

        // Model wajah harus termuat di ukuran HP juga
        const model = await page.evaluate(async () => {
            const t0 = Date.now();
            try {
                await window.NexShopFaceVerification.ensureModels();
                return {
                    ok: true, ms: Date.now() - t0,
                    backend: window.faceapi.__backendTerpakai,
                    net: Object.values(window.faceapi.nets).filter((n) => n.isLoaded).length
                };
            } catch (e) { return { ok: false, error: e.message }; }
        });
        catat("model wajah termuat di HP", model.ok,
            model.ok ? `${model.ms}ms, backend ${model.backend}, ${model.net} net` : model.error);

        // Isi langkah 1 lalu pindah
        const pindah = await page.evaluate(() => {
            const isi = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
            isi("regEmail", "hp." + Date.now() + "@contoh.com");
            isi("regPassword", "rahasia123");
            isi("regFullname", "Budi Santoso");
            isi("regWhatsapp", "081234567890");
            isi("regNik", "3374110602050001");
            document.getElementById("btnLanjutStep2")?.click();
            return { step2Tampil: !document.getElementById("regStep2")?.hidden };
        });
        catat("pindah ke langkah verifikasi di HP", pindah.step2Tampil);

        // Bingkai KTP harus muat di layar HP (tidak terpotong).
        // PENTING: panel kamera dibuka dulu — kalau diukur saat panel masih
        // tersembunyi, lebarnya 0 dan uji lolos secara palsu.
        const bingkai = await page.evaluate(() => {
            const panel = document.getElementById("ktpCamPanel");
            const idle = document.getElementById("ktpIdlePanel");
            if (idle) idle.hidden = true;
            if (panel) panel.hidden = false;

            const f = document.querySelector(".ktp-frame");
            const w = document.querySelector(".ktp-cam-wrap");
            if (!f || !w) return { ok: false, alasan: "elemen tidak ada" };
            const rw = w.getBoundingClientRect();
            const rf = f.getBoundingClientRect();
            if (rw.width < 50) return { ok: false, alasan: "lebar nol setelah panel dibuka" };
            return {
                ok: true,
                lebarWrap: Math.round(rw.width),
                lebarBingkai: Math.round(rf.width),
                muatLayar: rw.width <= window.innerWidth,
                rasio: Number((rf.width / rf.height).toFixed(3))
            };
        });
        const rasioOk = bingkai.ok && Math.abs(bingkai.rasio - 1.586) < 0.05;
        catat("bingkai KTP muat & rasio benar",
            bingkai.ok && bingkai.muatLayar && rasioOk,
            bingkai.ok ? `wrap ${bingkai.lebarWrap}px, bingkai ${bingkai.lebarBingkai}px, rasio ${bingkai.rasio}` : bingkai.alasan);

        // Kamera harus bisa dibuka (izin kamera di HP)
        const kam = await page.evaluate(async () => {
            try {
                await window.NexShopKtpCamera.mulai({
                    video: document.getElementById("ktpVideo"), onStatus: () => {}, onHasil: () => {}
                });
                await new Promise((r) => setTimeout(r, 1200));
                const v = document.getElementById("ktpVideo");
                // Dibaca SEBELUM stream dihentikan: setelah hentikan(),
                // videoWidth kembali 0 dan hasilnya jadi menyesatkan.
                const w = v.videoWidth, h = v.videoHeight;
                const ok = !!(w && h);
                window.NexShopKtpCamera.hentikan();
                return { ok, w, h };
            } catch (e) { return { ok: false, error: e.message }; }
        });
        catat("kamera KTP terbuka di HP", kam.ok, kam.ok ? `${kam.w}x${kam.h}` : kam.error);

        // Tidak ada elemen yang meluber keluar layar
        const meluber = await page.evaluate(() => {
            const lebar = window.innerWidth;
            const buruk = [];
            document.querySelectorAll(".tv-auth-card *, .reg-group, .ktp-cam-wrap, .face-panel").forEach((el) => {
                const r = el.getBoundingClientRect();
                if (r.width > 0 && (r.right > lebar + 2 || r.left < -2)) {
                    buruk.push((el.className || el.tagName).toString().slice(0, 45));
                }
            });
            return { jumlah: buruk.length, contoh: buruk.slice(0, 3), scrollX: document.documentElement.scrollWidth > lebar + 2 };
        });
        catat("tidak ada elemen meluber keluar layar", meluber.jumlah === 0 && !meluber.scrollX,
            meluber.jumlah ? meluber.contoh.join(", ") : "bersih");

        await page.screenshot({ path: path.join(__dirname, `hp-${p.nama.replace(/\s/g, "")}.png`), fullPage: true });

        if (err.length) console.log("  error halaman: " + err.slice(0, 3).join(" | ").slice(0, 200));
        await page.close();
    }

    await browser.close();
    const lulus = hasil.filter((h) => h.lulus).length;
    console.log(`\n=== ${lulus}/${hasil.length} uji HP lulus ===`);
    process.exitCode = lulus === hasil.length ? 0 : 1;
})().catch((e) => { console.error("Uji gagal:", e.message); process.exitCode = 1; });
