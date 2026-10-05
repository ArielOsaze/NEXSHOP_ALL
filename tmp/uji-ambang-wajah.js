/**
 * UJI AMBANG PENCocokan WAJAH — SKENARIO NYATA "FOTO KTP vs SELFIE"
 *
 * Uji sebelumnya salah rancang: sample1.jpg dan sample2.jpg ternyata foto
 * kelompok yang berbeda orang, jadi "orang sama" di situ sebenarnya orang
 * berbeda. Yang diuji di sini adalah skenario yang benar-benar terjadi:
 *
 *   A. Orang yang SAMA, tapi foto KTP-nya buruk — dipotret ulang dari
 *      layar/scan, lebih gelap/terang, kabur, ukuran kecil. Ini yang tiap
 *      hari terjadi: foto KTP jarang bagus. Kalau ambangnya terlalu ketat,
 *      pendaftar sah ikut ditolak.
 *
 *   B. Orang BERBEDA — pendaftar memakai KTP orang lain. Harus ditolak.
 *
 * Kalau A ditolak atau B diterima, verifikasi wajahnya tidak layak dipakai.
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
        s1: baca("sample1.jpg"),
        s2: baca("sample2.jpg"),
        s3: baca("sample3.jpg"),
        s4: baca("sample4.jpg")
    };

    console.log("Menyiapkan variasi foto KTP berkualitas buruk…\n");

    const hasil = await page.evaluate(async (gambar) => {
        await window.NexShopFaceVerification.ensureModels();
        const B = window.NexShopFaceVerification;

        function muat(dataUrl) {
            return new Promise((res, rej) => {
                const i = new Image();
                i.onload = () => res(i);
                i.onerror = () => rej(new Error("gagal memuat"));
                i.src = dataUrl;
            });
        }

        // Meniru foto KTP: diambil dari kartu, lalu dipotret ulang / discan.
        // Hasilnya lebih kecil, lebih kontras, sedikit kabur, dan miring.
        function jadiKtp(img, opsi) {
            const skala = opsi.skala || 1;
            const c = document.createElement("canvas");
            c.width = Math.round(img.width * skala);
            c.height = Math.round(img.height * skala);
            const x = c.getContext("2d");
            x.filter = opsi.filter || "none";
            if (opsi.miring) {
                x.translate(c.width / 2, c.height / 2);
                x.rotate((opsi.miring * Math.PI) / 180);
                x.translate(-c.width / 2, -c.height / 2);
            }
            x.drawImage(img, 0, 0, c.width, c.height);
            return c.toDataURL("image/jpeg", opsi.mutu || 0.85);
        }

        async function deskriptor(dataUrl) {
            const img = await muat(dataUrl);
            const r = await window.faceapi
                .detectSingleFace(img, new window.faceapi.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.4 }))
                .withFaceLandmarks()
                .withFaceDescriptor();
            return r ? r.descriptor : null;
        }

        // Wajah acuan = orang di foto ini (yang paling besar terdeteksi)
        const asli = await muat(gambar.s1);
        const acuan = await deskriptor(gambar.s1);
        if (!acuan) return { error: "wajah acuan tidak terdeteksi" };

        const variasi = {
            "ukuran 40% (foto KTP kecil)": jadiKtp(asli, { skala: 0.4, mutu: 0.7 }),
            "JPEG mutu rendah (scan)": jadiKtp(asli, { mutu: 0.35 }),
            "lebih gelap": jadiKtp(asli, { filter: "brightness(0.62) contrast(1.25)" }),
            "lebih terang": jadiKtp(asli, { filter: "brightness(1.35) contrast(0.9)" }),
            "kabur (blur)": jadiKtp(asli, { filter: "blur(1.6px)" }),
            "miring 7 derajat": jadiKtp(asli, { miring: 7 }),
            "abu-abu (fotokopi)": jadiKtp(asli, { filter: "grayscale(1) contrast(1.3)" })
        };

        const keluaran = { sama: [], beda: [] };

        for (const [nama, url] of Object.entries(variasi)) {
            const d = await deskriptor(url);
            if (!d) { keluaran.sama.push({ nama, gagalDeteksi: true }); continue; }
            keluaran.sama.push({ nama, ...B.bandingkan(acuan, d) });
        }

        for (const k of ["s2", "s3", "s4"]) {
            const d = await deskriptor(gambar[k]);
            if (!d) continue;
            keluaran.beda.push({ nama: "orang lain (" + k + ")", ...B.bandingkan(acuan, d) });
        }

        keluaran.ambang = B.FACE_DISTANCE_THRESHOLD;
        keluaran.ketat = B.FACE_DISTANCE_STRICT;
        return keluaran;
    }, gambar);

    await browser.close();

    if (hasil.error) {
        console.log("GAGAL: " + hasil.error);
        process.exitCode = 1;
        return;
    }

    let lulus = 0, total = 0;

    console.log("A. ORANG YANG SAMA — foto KTP buruk (harus DITERIMA)");
    console.log("   kondisi                        jarak   skor   putusan");
    console.log("   ────────────────────────────────────────────────────────");
    for (const r of hasil.sama) {
        total++;
        if (r.gagalDeteksi) {
            console.log("   " + r.nama.padEnd(30) + "  wajah tidak terdeteksi  <<< PERIKSA");
            continue;
        }
        const ok = r.cocok;
        if (ok) lulus++;
        console.log(
            "   " + r.nama.padEnd(30) + String(r.jarak.toFixed(3)).padStart(6) +
            String(r.skor).padStart(7) + "   " + (r.cocok ? "DITERIMA" : "DITOLAK <<<") 
        );
    }

    console.log("\nB. ORANG BERBEDA (harus DITOLAK)");
    console.log("   kondisi                        jarak   skor   putusan");
    console.log("   ────────────────────────────────────────────────────────");
    for (const r of hasil.beda) {
        total++;
        const ok = !r.cocok;
        if (ok) lulus++;
        console.log(
            "   " + r.nama.padEnd(30) + String(r.jarak.toFixed(3)).padStart(6) +
            String(r.skor).padStart(7) + "   " + (r.cocok ? "DITERIMA <<<" : "DITOLAK")
        );
    }

    console.log("\n────────────────────────────────────────────────────────────");
    console.log(`ambang: ${hasil.ambang}   ketat: ${hasil.ketat}`);
    console.log(`\n=== ${lulus}/${total} keputusan benar ===`);
    process.exitCode = lulus === total ? 0 : 1;
})().catch((e) => {
    console.error("Uji gagal dijalankan:", e.message);
    process.exitCode = 1;
});
