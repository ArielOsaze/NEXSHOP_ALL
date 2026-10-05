/**
 * DIAGNOSTIK: kenapa foto KTP gelap/abu-abu memberi jarak besar?
 *
 * Ada dua kemungkinan:
 *   (a) wajahnya SALAH DIDETEKSI (bounding box meleset) -> deskriptor
 *       yang dihitung bukan wajah orangnya
 *   (b) wajahnya benar tapi deskriptornya memang berubah karena warna
 *
 * Bedanya penting: kalau (a), memperbaiki deteksi menyelesaikan masalah.
 * Kalau (b), tidak ada ambang yang bisa menolong dan perlu preprocessing.
 */

"use strict";

const path = require("path");
const fs = require("fs");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const DIR = path.join(__dirname, "wajah-uji");
const baca = (f) => "data:image/jpeg;base64," + fs.readFileSync(path.join(DIR, f)).toString("base64");

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--enable-features=WebGL", "--ignore-gpu-blocklist"]
    });
    const page = await browser.newPage();
    await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });

    const gambar = { s1: baca("sample1.jpg"), s2: baca("sample2.jpg") };

    const out = await page.evaluate(async (gambar) => {
        await window.NexShopFaceVerification.ensureModels();
        const fa = window.faceapi;

        function muat(u) {
            return new Promise((res, rej) => {
                const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("muat gagal")); i.src = u;
            });
        }
        function ubah(img, filter) {
            const c = document.createElement("canvas");
            c.width = img.width; c.height = img.height;
            const x = c.getContext("2d");
            x.filter = filter || "none";
            x.drawImage(img, 0, 0);
            return c;
        }

        // Deteksi dengan pengaturan berbeda, lihat mana yang paling stabil
        async function analisa(sumber, label) {
            const opsi = [
                { nama: "inputSize 416 (dipakai sekarang)", o: { inputSize: 416, scoreThreshold: 0.5 } },
                { nama: "inputSize 608", o: { inputSize: 608, scoreThreshold: 0.5 } },
                { nama: "inputSize 320", o: { inputSize: 320, scoreThreshold: 0.5 } }
            ];
            const baris = [];
            for (const { nama, o } of opsi) {
                const r = await fa.detectAllFaces(sumber, new fa.TinyFaceDetectorOptions(o))
                    .withFaceLandmarks().withFaceDescriptors();
                baris.push({
                    opsi: nama,
                    jumlah: r.length,
                    skor: r.map((x) => Number(x.detection.score.toFixed(3))),
                    kotak: r.map((x) => `${Math.round(x.detection.box.width)}x${Math.round(x.detection.box.height)}`),
                    deskriptor: r.map((x) => Array.from(x.descriptor))
                });
            }
            return { label, baris };
        }

        const img1 = await muat(gambar.s1);
        const img2 = await muat(gambar.s2);
        const gelap = ubah(img1, "brightness(0.62) contrast(1.25)");
        const abu = ubah(img1, "grayscale(1) contrast(1.3)");

        const keluaran = {
            asli: await analisa(img1, "asli"),
            gelap: await analisa(gelap, "gelap 0.62"),
            abu: await analisa(abu, "abu-abu"),
            lain: await analisa(img2, "orang lain")
        };

        // Bandingkan deskriptor terbesar dari tiap kondisi terhadap acuan asli
        function jarak(a, b) {
            let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
            return Math.sqrt(s);
        }
        const acuan = keluaran.asli.baris[0].deskriptor[0];
        keluaran.jarak = {
            asli608: keluaran.asli.baris[1].deskriptor[0] ? Number(jarak(acuan, keluaran.asli.baris[1].deskriptor[0]).toFixed(3)) : null,
            gelap608: keluaran.gelap.baris[1].deskriptor[0] ? Number(jarak(acuan, keluaran.gelap.baris[1].deskriptor[0]).toFixed(3)) : null,
            abu608: keluaran.abu.baris[1].deskriptor[0] ? Number(jarak(acuan, keluaran.abu.baris[1].deskriptor[0]).toFixed(3)) : null
        };
        // bersihkan deskriptor dari keluaran besar
        for (const k of ["asli", "gelap", "abu", "lain"]) {
            keluaran[k].baris.forEach((b) => delete b.deskriptor);
        }
        return keluaran;
    }, gambar);

    await browser.close();

    console.log("\n=== DETEKSI WAJAH PADA BERBAGAI KONDISI ===");
    for (const k of ["asli", "gelap", "abu", "lain"]) {
        const d = out[k];
        console.log(`\n${d.label}:`);
        for (const b of d.baris) {
            console.log(`  ${b.opsi.padEnd(32)} -> ${b.jumlah} wajah, skor [${b.skor.join(", ")}], ukuran [${b.kotak.join(", ")}]`);
        }
    }
    console.log("\n=== JARAK DESKRIPTOR vs FOTO ASLI (acuan) ===");
    console.log("  asli (kontrol)   :", out.jarak.asli608);
    console.log("  gelap 0.62       :", out.jarak.gelap608);
    console.log("  abu-abu          :", out.jarak.abu608);
})().catch((e) => { console.error("gagal:", e.message); process.exitCode = 1; });
