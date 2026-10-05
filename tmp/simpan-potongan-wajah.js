/**
 * Simpan semua potongan wajah dari foto uji supaya identitasnya bisa
 * dipastikan dengan mata, bukan diasumsikan.
 *
 * Pelajaran dari uji sebelumnya: aku menganggap "wajah dari berkas berbeda =
 * orang berbeda". Ternyata salah — foto-foto uji ini dari sesi pesta yang
 * sama, jadi orang yang sama bisa muncul di beberapa foto. Akibatnya
 * kesimpulan "verifikasi gagal" itu keliru.
 */

"use strict";

const path = require("path");
const fs = require("fs");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const DIR = path.join(__dirname, "wajah-uji");
const KELUAR = path.join(DIR, "potongan");
fs.mkdirSync(KELUAR, { recursive: true });

const baca = (f) => "data:image/jpeg;base64," + fs.readFileSync(path.join(DIR, f)).toString("base64");

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--enable-features=WebGL", "--ignore-gpu-blocklist"]
    });
    const page = await browser.newPage();
    await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });

    const gambar = {
        f1: baca("sample1.jpg"),
        f2: baca("sample2.jpg"),
        f3: baca("sample3.jpg"),
        f4: baca("sample4.jpg"),
        f5: baca("sample5.jpg")
    };

    const out = await page.evaluate(async (gambar) => {
        await window.NexShopFaceVerification.ensureModels();
        const fa = window.faceapi;

        function muat(u) {
            return new Promise((res, rej) => {
                const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("gagal")); i.src = u;
            });
        }
        function potong(img, box) {
            const m = box.width * 0.35;
            const x0 = Math.max(0, box.x - m), y0 = Math.max(0, box.y - m);
            const w = Math.min(img.width - x0, box.width + m * 2);
            const h = Math.min(img.height - y0, box.height + m * 2);
            const sisi = Math.max(w, h);
            const c = document.createElement("canvas");
            c.width = 420; c.height = 420;
            c.getContext("2d").drawImage(img, x0, y0, sisi, sisi, 0, 0, 420, 420);
            return c;
        }

        const hasil = [];
        for (const [nama, url] of Object.entries(gambar)) {
            let img;
            try { img = await muat(url); } catch (e) { continue; }
            const semua = await fa.detectAllFaces(img, new fa.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.45 }))
                .withFaceLandmarks().withFaceDescriptors();
            // urutkan kiri->kanan supaya penomorannya stabil
            semua.sort((a, b) => a.detection.box.x - b.detection.box.x);
            semua.forEach((r, i) => {
                const c = potong(img, r.detection.box);
                hasil.push({
                    id: `${nama}#${i + 1}`,
                    cuplikan: c.toDataURL("image/jpeg", 0.72),
                    skorDeteksi: Number(r.detection.score.toFixed(3)),
                    deskriptor: Array.from(r.descriptor)
                });
            });
        }
        return hasil;
    }, gambar);

    await browser.close();

    console.log(`Tersimpan ${out.length} potongan wajah:\n`);
    const daftar = [];
    for (const o of out) {
        const berkas = path.join(KELUAR, o.id.replace("#", "_") + ".jpg");
        fs.writeFileSync(berkas, Buffer.from(o.cuplikan.split(",")[1], "base64"));
        daftar.push({ id: o.id, skor: o.skorDeteksi, berkas });
        console.log(`  ${o.id.padEnd(6)} skor deteksi ${o.skor}`);
    }

    fs.writeFileSync(path.join(DIR, "daftar-potongan.json"), JSON.stringify(daftar, null, 2));
    console.log(`\nBerkas: tmp/wajah-uji/potongan/`);
})().catch((e) => { console.error("gagal:", e.message); process.exitCode = 1; });
