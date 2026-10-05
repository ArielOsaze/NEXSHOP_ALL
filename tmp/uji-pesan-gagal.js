/**
 * UJI PESAN GAGAL — inti keluhan "stuck tanpa pesan"
 *
 * Keluhan aslinya bukan cuma "tidak jalan", tapi "menggantung tanpa
 * keterangan". Jadi yang diuji di sini: setiap jalur kegagalan harus
 * menghasilkan pesan yang bisa ditindaklanjuti, bukan diam.
 */
"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
const hasil = [];
const catat = (n, l, d) => { hasil.push(l); console.log(`  ${l ? "LULUS" : "GAGAL"}  ${n}${d ? " — " + d : ""}`); };

(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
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

    // 1. Verifikasi wajah ditekan SEBELUM KTP dipotret
    const sebelumKtp = await p.evaluate(() => {
        document.querySelector("[data-csp-onclick*='hstartFaceScan']")?.click();
        return new Promise((r) => setTimeout(() => {
            const t = document.body.innerText;
            r({ adaPesan: /potret ktp|KTP dulu|belum diambil/i.test(t), cuplikan: (t.match(/.{0,60}potret.{0,60}/i) || [""])[0] });
        }, 1200));
    });
    catat("menekan verifikasi wajah sebelum KTP -> ada pesan jelas", sebelumKtp.adaPesan, sebelumKtp.cuplikan.trim().slice(0, 80));

    // 2. Pustaka diblokir -> harus muncul pesan, bukan menggantung
    const pustakaGagal = await p.evaluate(async () => {
        const asli = window.NexShopFaceVerification.ensureModels;
        window.NexShopFaceVerification.ensureModels = () => Promise.reject(new Error("gagal jaringan"));
        try {
            // Gambar asli, bukan byte acak — kalau bukan gambar, kegagalannya
            // terjadi di tahap baca berkas dan tidak menguji yang dimaksud.
            const c = document.createElement("canvas");
            c.width = 400; c.height = 300;
            const x = c.getContext("2d");
            x.fillStyle = "#ccc"; x.fillRect(0, 0, 400, 300);
            const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.8));
            const h = await window.NexShopFaceVerification.verifikasiWajah({
                video: document.getElementById("ktpVideo"), fileKtp: new File([blob], "a.jpg", { type: "image/jpeg" }),
                onProgress: () => {}
            });
            return { ditangani: true, pesan: h.pesan || h.reason || JSON.stringify(h).slice(0, 80) };
        } catch (e) {
            return { ditangani: false, pesan: "error tak tertangkap: " + e.message };
        } finally { window.NexShopFaceVerification.ensureModels = asli; }
    });
    catat("pustaka gagal dimuat -> dikembalikan sebagai pesan, bukan crash",
        pustakaGagal.ditangani, (pustakaGagal.pesan || "").slice(0, 90));

    // 3. Foto KTP tanpa wajah -> pesan yang menuntun
    const tanpaWajah = await p.evaluate(async () => {
        const c = document.createElement("canvas");
        c.width = 640; c.height = 400;
        const x = c.getContext("2d");
        x.fillStyle = "#dfe6ee"; x.fillRect(0, 0, 640, 400);
        x.fillStyle = "#333"; x.font = "20px sans-serif"; x.fillText("KTP TANPA WAJAH", 180, 200);
        const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9));
        const h = await window.NexShopFaceVerification.verifikasiWajah({
            video: document.getElementById("ktpVideo"),
            fileKtp: new File([blob], "ktp.jpg", { type: "image/jpeg" }),
            onProgress: () => {}
        });
        return { ok: h.ok, pesan: h.pesan || "", reason: h.reason };
    });
    catat("KTP tanpa wajah -> pesan menuntun, bukan gagal senyap",
        tanpaWajah.ok === false && /KTP/i.test(tanpaWajah.pesan || ""),
        (tanpaWajah.pesan || tanpaWajah.reason || "").slice(0, 90));

    // 4. Batas waktu model benar-benar ada
    const timeout = await p.evaluate(() => {
        const s = [...document.querySelectorAll("script")].map((x) => x.src).find((x) => /face-verification/.test(x));
        return fetch(s).then((r) => r.text()).then((t) => ({
            ada: /MODEL_LOAD_TIMEOUT_MS/.test(t),
            nilai: (t.match(/MODEL_LOAD_TIMEOUT_MS\s*=\s*(\d+)/) || [])[1]
        }));
    });
    catat("pemuatan model punya batas waktu", timeout.ada, `${timeout.nilai} ms (bukan menggantung selamanya)`);

    await b.close();
    const lulus = hasil.filter(Boolean).length;
    console.log(`\n=== ${lulus}/${hasil.length} uji pesan gagal lulus ===`);
    process.exitCode = lulus === hasil.length ? 0 : 1;
})().catch((e) => { console.error("Uji gagal:", e.message); process.exitCode = 1; });
