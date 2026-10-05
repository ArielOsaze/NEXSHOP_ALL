/**
 * UJI BROWSER: verifikasi wajah + kamera KTP dengan pustaka baru.
 *
 * Memakai kamera palsu Chrome (--use-fake-device-for-media-stream) supaya
 * getUserMedia berhasil tanpa perangkat fisik, lalu memeriksa:
 *   1. model wajah benar-benar termuat (penyebab "stuck" sebelumnya)
 *   2. form dua langkah bisa berpindah
 *   3. kamera KTP terbuka dan bingkai panduan tampil
 *
 * Jalankan: node tmp/uji-reseller-lengkap.js
 */

"use strict";

const path = require("path");
const fs = require("fs");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const CHROME = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe"
].find((p) => fs.existsSync(p));

const hasil = [];
function catat(nama, lulus, detail) {
    hasil.push({ nama, lulus, detail });
    console.log(`  ${lulus ? "LULUS" : "GAGAL"}  ${nama}${detail ? " — " + detail : ""}`);
}

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: [
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--use-fake-ui-for-media-stream",
            "--use-fake-device-for-media-stream",
            "--enable-features=WebGL",
            "--ignore-gpu-blocklist"
        ]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000 });

    const konsol = [];
    page.on("console", (m) => konsol.push(m.text()));
    page.on("pageerror", (e) => konsol.push("[pageerror] " + e.message));

    console.log("Membuka portal…");
    await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });

    await page.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((b) => {
            if (/terima|accept|setuju/i.test(b.textContent || "")) b.click();
        });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 1500));

    // ---- 1. Pustaka baru termuat? ----
    // Pustaka sengaja dimuat MALAS (saat dibutuhkan), bukan di awal halaman,
    // supaya pendaftar tidak mengunduh 1,3 MB sebelum menekan tombol apa pun.
    // Jadi yang diperiksa di sini adalah modul pembungkusnya, lalu pemuatan
    // pustaka yang sebenarnya diuji pada langkah berikutnya.
    const lib = await page.evaluate(() => ({
        modulAda: typeof window.NexShopFaceVerification === "object",
        siap: typeof (window.NexShopFaceVerification || {}).ensureModels === "function"
    }));
    catat("modul verifikasi wajah siap (pustaka dimuat malas)", lib.modulAda && lib.siap,
        "pustaka baru diunduh saat tombol verifikasi ditekan");

    // ---- 2. Model wajah termuat (inti keluhan "stuck") ----
    console.log("  memuat model wajah (maks 120 detik)…");
    const model = await page.evaluate(async () => {
        const t0 = Date.now();
        try {
            await window.NexShopFaceVerification.ensureModels();
            const terisi = Object.entries(window.faceapi.nets)
                .filter(([, n]) => n && n.isLoaded).map(([k]) => k);
            return {
                ok: true,
                ms: Date.now() - t0,
                terisi,
                backend: window.faceapi.__backendTerpakai || window.faceapi.tf?.getBackend?.() || "?"
            };
        } catch (e) {
            return { ok: false, error: String(e && e.message || e), ms: Date.now() - t0 };
        }
    });
    catat("model wajah termuat", model.ok, model.ok ? `${model.ms}ms, backend ${model.backend}, ${model.terisi.length} net` : model.error);
    if (model.ok) console.log("     net terisi: " + model.terisi.join(", "));

    // ---- 3. Mesin deteksi benar-benar jalan ----
    const deteksi = await page.evaluate(async () => {
        try {
            const c = document.createElement("canvas");
            c.width = 320; c.height = 240;
            c.getContext("2d").fillRect(0, 0, 320, 240);
            const r = await window.faceapi.detectAllFaces(c, new window.faceapi.TinyFaceDetectorOptions());
            return { ok: true, jumlah: r.length };
        } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    });
    catat("mesin deteksi wajah jalan", deteksi.ok && deteksi.jumlah === 0,
        deteksi.ok ? `kanvas kosong -> ${deteksi.jumlah} wajah` : deteksi.error);

    // ---- 4. Form dua langkah ----
    const langkah = await page.evaluate(() => ({
        step1: !!document.getElementById("regStep1"),
        step2: !!document.getElementById("regStep2"),
        step1Tampil: !document.getElementById("regStep1")?.hidden,
        step2Tersembunyi: !!document.getElementById("regStep2")?.hidden,
        penanda: document.querySelectorAll(".reg-step").length
    }));
    catat("form dua langkah tersusun", langkah.step1 && langkah.step2 && langkah.penanda === 2,
        `step1 tampil=${langkah.step1Tampil}, step2 tersembunyi=${langkah.step2Tersembunyi}`);

    // ---- 5. Perpindahan langkah ditahan kalau kosong ----
    const ditahan = await page.evaluate(() => {
        document.getElementById("btnLanjutStep2")?.click();
        return { step2MasihTersembunyi: !!document.getElementById("regStep2")?.hidden };
    });
    catat("langkah ditahan saat isian kosong", ditahan.step2MasihTersembunyi, "tidak pindah sebelum data diisi");

    // ---- 6. Isi lalu pindah ----
    const pindah = await page.evaluate(() => {
        const isi = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        isi("regEmail", "uji." + Date.now() + "@contoh.com");
        isi("regPassword", "rahasia123");
        isi("regFullname", "Budi Santoso");
        isi("regWhatsapp", "081234567890");
        isi("regNik", "3374110602050001");
        document.getElementById("btnLanjutStep2")?.click();
        return {
            step2Tampil: !document.getElementById("regStep2")?.hidden,
            step1Tersembunyi: !!document.getElementById("regStep1")?.hidden
        };
    });
    catat("pindah ke langkah verifikasi setelah diisi", pindah.step2Tampil && pindah.step1Tersembunyi);

    // ---- 7. Kamera KTP ----
    const ktpAda = await page.evaluate(() => ({
        modul: typeof window.NexShopKtpCamera === "object",
        video: !!document.getElementById("ktpVideo"),
        bingkai: !!document.querySelector(".ktp-frame"),
        sudut: document.querySelectorAll(".ktp-corner").length,
        inputFile: !!document.querySelector('#formResellerRegister input[type="file"]')
    }));
    catat("modul kamera KTP tersedia", ktpAda.modul && ktpAda.video, `bingkai=${ktpAda.bingkai}, sudut=${ktpAda.sudut}`);
    catat("TIDAK ada input file untuk KTP", !ktpAda.inputFile, "sesuai syarat: wajib kamera langsung");

    console.log("  membuka kamera KTP (kamera palsu)…");
    const kam = await page.evaluate(async () => {
        try {
            await window.NexShopKtpCamera.mulai({
                video: document.getElementById("ktpVideo"),
                onStatus: () => {},
                onHasil: () => {}
            });
            const v = document.getElementById("ktpVideo");
            await new Promise((r) => setTimeout(r, 1200));
            const ok = !!(v.videoWidth && v.videoHeight);
            window.NexShopKtpCamera.hentikan();
            return { ok, w: v.videoWidth, h: v.videoHeight };
        } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    });
    catat("kamera KTP terbuka & mengalir", kam.ok, kam.ok ? `${kam.w}x${kam.h}` : kam.error);

    // ---- 8. Foto bisa diambil & lolos pemeriksaan ----
    const potret = await page.evaluate(async () => {
        try {
            await window.NexShopKtpCamera.mulai({
                video: document.getElementById("ktpVideo"),
                onStatus: () => {}, onHasil: () => {}
            });
            await new Promise((r) => setTimeout(r, 1200));
            const h = await window.NexShopKtpCamera.ambil();
            window.NexShopKtpCamera.hentikan();
            return { ok: !!h && h.ok, ukuran: h && h.file ? h.file.size : 0, pesan: h && h.pesan };
        } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    });
    // Kamera palsu menampilkan pola uji, jadi bisa saja ditolak pemeriksaan
    // ketajaman. Yang penting: fungsi ambil() berjalan dan memberi jawaban.
    catat("fungsi ambil foto berjalan", potret.ok || !!potret.pesan,
        potret.ok ? `file ${potret.ukuran} byte` : `ditolak dengan pesan: ${potret.pesan}`);

    await page.screenshot({ path: path.join(__dirname, "uji-reseller-final.png"), fullPage: false });
    console.log("\nScreenshot: tmp/uji-reseller-final.png");

    const errKritis = konsol.filter((l) => /pageerror|is not a function|undefined is not|SyntaxError/i.test(l));
    if (errKritis.length) {
        console.log("\nERROR KRITIS DI KONSOL:");
        errKritis.slice(0, 6).forEach((l) => console.log("  " + l.slice(0, 160)));
    }
    const logWajah = konsol.filter((l) => l.includes("[face-verify]"));
    if (logWajah.length) {
        console.log("\nJEJAK VERIFIKASI WAJAH:");
        logWajah.slice(0, 6).forEach((l) => console.log("  " + l.slice(0, 120)));
    }

    await browser.close();

    const lulus = hasil.filter((h) => h.lulus).length;
    console.log(`\n=== ${lulus}/${hasil.length} uji browser lulus ===`);
    process.exitCode = lulus === hasil.length ? 0 : 1;
})().catch((e) => {
    console.error("Uji gagal dijalankan:", e.message);
    process.exitCode = 1;
});
