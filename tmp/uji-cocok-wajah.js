/**
 * UJI PENCocokan WAJAH dengan foto orang sungguhan.
 *
 * Yang dibuktikan:
 *   1. orang yang SAMA difoto dua kali  -> skor tinggi, diterima
 *   2. orang BERBEDA                    -> skor rendah, ditolak
 *   3. gambar yang sama persis          -> diterima (kontrol)
 *
 * Uji ini penting: kalau orang berbeda ikut diterima, verifikasi wajahnya
 * tidak ada gunanya — pendaftar bisa memakai KTP dan wajah orang lain.
 */

"use strict";

const path = require("path");
const fs = require("fs");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const CHROME = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"
].find((p) => fs.existsSync(p));

const DIR = path.join(__dirname, "wajah-uji");
const baca = (f) => "data:image/jpeg;base64," + fs.readFileSync(path.join(DIR, f)).toString("base64");

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--enable-features=WebGL", "--ignore-gpu-blocklist"]
    });
    const page = await browser.newPage();
    await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });

    const gambar = {
        a1: baca("sample1.jpg"),
        a2: baca("sample2.jpg"),
        b1: baca("sample3.jpg"),
        b2: baca("sample4.jpg")
    };

    console.log("Menghitung deskriptor wajah dari foto asli…\n");

    const hasil = await page.evaluate(async (gambar) => {
        await window.NexShopFaceVerification.ensureModels();

        async function deskriptor(dataUrl) {
            const img = await new Promise((res, rej) => {
                const i = new Image();
                i.onload = () => res(i);
                i.onerror = () => rej(new Error("gagal memuat gambar"));
                i.src = dataUrl;
            });
            const r = await window.faceapi
                .detectSingleFace(img, new window.faceapi.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.4 }))
                .withFaceLandmarks()
                .withFaceDescriptor();
            return r ? r.descriptor : null;
        }

        const d = {};
        for (const [k, v] of Object.entries(gambar)) {
            d[k] = await deskriptor(v);
            if (!d[k]) return { error: `wajah tidak terdeteksi di ${k}` };
        }

        const B = window.NexShopFaceVerification;
        return {
            samaPersis: B.bandingkan(d.a1, d.a1),
            orangSama: B.bandingkan(d.a1, d.a2),
            orangBeda1: B.bandingkan(d.a1, d.b1),
            orangBeda2: B.bandingkan(d.a1, d.b2),
            orangBeda3: B.bandingkan(d.b1, d.b2),
            ambang: B.FACE_DISTANCE_THRESHOLD
        };
    }, gambar);

    await browser.close();

    if (hasil.error) {
        console.log("GAGAL: " + hasil.error);
        process.exitCode = 1;
        return;
    }

    const baris = [
        ["sama persis (kontrol)", hasil.samaPersis, true],
        ["orang sama, foto berbeda", hasil.orangSama, true],
        ["orang BEDA #1", hasil.orangBeda1, false],
        ["orang BEDA #2", hasil.orangBeda2, false],
        ["orang BEDA #3", hasil.orangBeda3, false]
    ];

    let lulus = 0;
    console.log("pasangan                       jarak   skor   putusan    benar?");
    console.log("─────────────────────────────────────────────────────────────");
    for (const [nama, r, harusCocok] of baris) {
        const benar = r.cocok === harusCocok;
        if (benar) lulus++;
        const putusan = r.cocok ? "DITERIMA" : "ditolak";
        console.log(
            nama.padEnd(30) + String(r.jarak.toFixed(3)).padStart(6) +
            String(r.skor).padStart(7) + "   " + putusan.padEnd(10) +
            (benar ? "OK" : "<<< SALAH")
        );
    }

    console.log("─────────────────────────────────────────────────────────────");
    console.log(`ambang jarak: ${hasil.ambang} (<= diterima)`);
    console.log(`\n=== ${lulus}/${baris.length} keputusan benar ===`);
    process.exitCode = lulus === baris.length ? 0 : 1;
})().catch((e) => {
    console.error("Uji gagal dijalankan:", e.message);
    process.exitCode = 1;
});
