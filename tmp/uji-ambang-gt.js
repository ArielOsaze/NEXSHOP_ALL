/**
 * UJI AMBANG PENCocokan WAJAH — GROUND TRUTH YANG PASTI
 *
 * Dua uji sebelumnya cacat karena aku MENGASUMSIKAN identitas orang di foto
 * pesta. Uji ini memakai set yang identitasnya tidak bisa diperdebatkan:
 *
 *   obama.jpg, obama2.jpg  -> orang yang SAMA (dua foto berbeda)
 *   biden.jpg              -> orang yang BERBEDA
 *
 * Ditambah simulasi foto KTP yang buruk, karena foto KTP hampir selalu lebih
 * jelek dari selfie: kecil, gelap, abu-abu hasil fotokopi, atau kabur.
 *
 * Pertanyaan yang dijawab: apakah ambang 0.6 bisa memisahkan keduanya?
 * Kalau tidak, ambangnya harus diperbaiki — kalau dibiarkan, pendaftar sah
 * tertolak sementara pemakai KTP orang lain lolos.
 */

"use strict";

const path = require("path");
const fs = require("fs");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const DIR = path.join(__dirname, "lfw");
const baca = (f) => "data:image/jpeg;base64," + fs.readFileSync(path.join(DIR, f)).toString("base64");

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--enable-features=WebGL", "--ignore-gpu-blocklist"]
    });
    const page = await browser.newPage();
    await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });

    const gambar = { obama: baca("obama.jpg"), obama2: baca("obama2.jpg"), biden: baca("biden.jpg") };

    const out = await page.evaluate(async (gambar) => {
        await window.NexShopFaceVerification.ensureModels();
        const fa = window.faceapi;
        const B = window.NexShopFaceVerification;

        function muat(u) {
            return new Promise((res, rej) => {
                const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("gagal")); i.src = u;
            });
        }

        // Ambil wajah TERBESAR (biden.jpg berisi 3 orang; kita mau Biden saja)
        async function wajahTerbesar(img) {
            const semua = await fa.detectAllFaces(img, new fa.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.4 }))
                .withFaceLandmarks().withFaceDescriptors();
            if (!semua.length) return null;
            semua.sort((a, b) => (b.detection.box.width * b.detection.box.height) - (a.detection.box.width * a.detection.box.height));
            return semua[0];
        }

        // Potong wajah + margin, lalu perbesar supaya setara foto KTP dekat
        function potong(img, box) {
            const m = box.width * 0.35;
            const x0 = Math.max(0, box.x - m), y0 = Math.max(0, box.y - m);
            const w = Math.min(img.width - x0, box.width + m * 2);
            const h = Math.min(img.height - y0, box.height + m * 2);
            const sisi = Math.max(w, h);
            const c = document.createElement("canvas");
            c.width = 480; c.height = 480;
            c.getContext("2d").drawImage(img, x0, y0, sisi, sisi, 0, 0, 480, 480);
            return c;
        }

        // Meniru foto KTP yang buruk
        function jadiKtp(canvas, o) {
            const c = document.createElement("canvas");
            c.width = Math.round(canvas.width * (o.skala || 1));
            c.height = Math.round(canvas.height * (o.skala || 1));
            const x = c.getContext("2d");
            x.filter = o.filter || "none";
            x.drawImage(canvas, 0, 0, c.width, c.height);
            return c;
        }

        // PENTING: memakai jalur deteksi yang benar-benar dipakai produksi
        // (bertingkat: cepat -> dinormalkan -> SSD). Kalau uji memakai
        // deteksi sekali-coba sendiri, hasilnya tidak mencerminkan apa yang
        // dialami pendaftar.
        async function deskriptorDari(sumber) {
            const r = await B.deteksiWajahTangguh(sumber, { label: "uji" });
            return r.ok ? Array.from(r.descriptor) : null;
        }

        const imgO1 = await muat(gambar.obama);
        const imgO2 = await muat(gambar.obama2);
        const imgB = await muat(gambar.biden);

        const wO1 = await wajahTerbesar(imgO1);
        const wO2 = await wajahTerbesar(imgO2);
        const wB = await wajahTerbesar(imgB);
        if (!wO1 || !wO2 || !wB) return { error: "ada wajah yang tidak terdeteksi di gambar sumber" };

        const potO1 = potong(imgO1, wO1.detection.box);
        const potO2 = potong(imgO2, wO2.detection.box);
        const potB = potong(imgB, wB.detection.box);

        const dO1 = Array.from(wO1.descriptor);
        const dO2 = Array.from(wO2.descriptor);
        const dB = Array.from(wB.descriptor);

        // Variasi foto KTP buruk untuk Obama
        const kondisi = {
            "bersih (kontrol)": {},
            "ukuran 35% (KTP kecil)": { skala: 0.35 },
            "gelap (kurang cahaya)": { filter: "brightness(0.62) contrast(1.25)" },
            "abu-abu (fotokopi KTP)": { filter: "grayscale(1) contrast(1.3)" },
            "kabur (tangan goyang)": { filter: "blur(1.6px)" },
            "terang berlebih (silau)": { filter: "brightness(1.35) contrast(0.9)" },
            "kecil + gelap + kabur": { skala: 0.5, filter: "brightness(0.7) blur(1.2px)" },
            "kecil + abu-abu": { skala: 0.45, filter: "grayscale(1) brightness(0.8)" }
        };

        const sama = [];
        for (const [nama, o] of Object.entries(kondisi)) {
            const c = jadiKtp(potO1, o);
            const r = await B.deteksiWajahTangguh(c, { label: "uji" });
            if (!r.ok) { sama.push({ nama, gagalDeteksi: true }); continue; }
            sama.push({ nama, cara: r.cara, ...B.bandingkan(dO1, Array.from(r.descriptor)) });
        }

        // Pembanding: orang berbeda
        const beda = [
            { nama: "orang lain (bersih)", d: dB },
            { nama: "orang lain (KTP abu-abu)", d: await deskriptorDari(jadiKtp(potB, { filter: "grayscale(1) contrast(1.3)" })) },
            { nama: "orang lain (KTP gelap)", d: await deskriptorDari(jadiKtp(potB, { filter: "brightness(0.65) contrast(1.2)" })) }
        ].filter((x) => x.d).map((x) => ({ nama: x.nama, ...B.bandingkan(dO1, x.d) }));

        // Jarak antar dua foto Obama yang berbeda (batas atas "orang sama")
        const kontrol = B.bandingkan(dO1, dO2);

        return { sama, beda, kontrol, ambang: B.FACE_DISTANCE_THRESHOLD, ketat: B.FACE_DISTANCE_STRICT };
    }, gambar);

    await browser.close();

    if (out.error) { console.log("GAGAL: " + out.error); process.exitCode = 1; return; }

    console.log("Ground truth: obama.jpg & obama2.jpg = orang SAMA, biden.jpg = orang BEDA\n");
    console.log("Kontrol — Obama foto 1 vs Obama foto 2 (dua foto berbeda):");
    console.log(`   jarak ${out.kontrol.jarak}   skor ${out.kontrol.skor}   putusan ${out.kontrol.cocok ? "DITERIMA" : "DITOLAK"}\n`);

    let lulus = 0, total = 0;
    const salah = [];

    console.log("A. ORANG SAMA — foto KTP buruk (harus DITERIMA)");
    console.log("   kondisi                              jarak   skor   putusan");
    console.log("   " + "─".repeat(64));
    for (const r of out.sama) {
        total++;
        if (r.gagalDeteksi) {
            console.log("   " + r.nama.padEnd(36) + "  wajah TIDAK terdeteksi");
            salah.push(r.nama + " (tak terdeteksi)");
            continue;
        }
        if (r.cocok) lulus++; else salah.push(r.nama);
        console.log("   " + r.nama.padEnd(36) + String(r.jarak.toFixed(3)).padStart(6) + String(r.skor).padStart(7) +
            "   " + (r.cocok ? "DITERIMA" : "DITOLAK  <<<") + "  [" + (r.cara || "?") + "]");
    }

    console.log("\nB. ORANG BERBEDA (harus DITOLAK)");
    console.log("   kondisi                              jarak   skor   putusan");
    console.log("   " + "─".repeat(64));
    for (const r of out.beda) {
        total++;
        if (!r.cocok) lulus++; else salah.push(r.nama);
        console.log("   " + r.nama.padEnd(36) + String(r.jarak.toFixed(3)).padStart(6) + String(r.skor).padStart(7) +
            "   " + (r.cocok ? "DITERIMA  <<<" : "DITOLAK"));
    }

    console.log("\n" + "─".repeat(68));
    console.log(`ambang sekarang: ${out.ambang}   (ketat: ${out.ketat})`);
    console.log(`=== ${lulus}/${total} keputusan benar ===`);
    if (salah.length) console.log("SALAH: " + salah.join(" | "));
    process.exitCode = lulus === total ? 0 : 1;
})().catch((e) => { console.error("Uji gagal:", e.message); process.exitCode = 1; });
