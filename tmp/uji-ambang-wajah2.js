/**
 * UJI AMBANG PENCocokan WAJAH — VERSI BENAR
 *
 * Uji sebelumnya cacat: foto ujinya berisi 3 orang, dan urutan deteksi tidak
 * stabil antar kondisi. Jadi yang dibandingkan kadang bukan orang yang sama —
 * terbukti dari "asli vs asli" yang seharusnya berjarak 0 tapi hasilnya 0.24.
 *
 * Sekarang tiap wajah dipotong lebih dulu sehingga satu gambar = satu wajah,
 * lalu diuji skenario yang benar-benar terjadi di lapangan:
 *
 *   A. Orang SAMA — foto KTP-nya buruk (gelap, abu-abu, kabur, kecil, miring).
 *      Foto KTP hampir selalu lebih jelek dari selfie; kalau ini ditolak,
 *      pendaftar yang sah ikut tertolak.
 *   B. Orang BEDA — memakai KTP orang lain. Harus ditolak, tanpa kecuali.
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

    const gambar = {
        f1: baca("sample1.jpg"),
        f2: baca("sample2.jpg"),
        f3: baca("sample3.jpg")
    };

    console.log("Memotong tiap wajah supaya satu gambar = satu orang…\n");

    const out = await page.evaluate(async (gambar) => {
        await window.NexShopFaceVerification.ensureModels();
        const fa = window.faceapi;
        const B = window.NexShopFaceVerification;

        function muat(u) {
            return new Promise((res, rej) => {
                const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("muat gagal")); i.src = u;
            });
        }

        // Potong tiap wajah + margin 40%, lalu perbesar supaya setara foto KTP
        // yang dipotret dari dekat.
        function potong(img, box) {
            const m = box.width * 0.4;
            const x0 = Math.max(0, box.x - m), y0 = Math.max(0, box.y - m);
            const w = Math.min(img.width - x0, box.width + m * 2);
            const h = Math.min(img.height - y0, box.height + m * 2);
            const sisi = Math.max(w, h);
            const c = document.createElement("canvas");
            c.width = 480; c.height = 480;
            const x = c.getContext("2d");
            x.drawImage(img, x0, y0, sisi, sisi, 0, 0, 480, 480);
            return c;
        }

        // Meniru foto KTP: hasil potret ulang dari kartu.
        function jadiKtp(canvas, opsi) {
            const c = document.createElement("canvas");
            c.width = Math.round(canvas.width * (opsi.skala || 1));
            c.height = Math.round(canvas.height * (opsi.skala || 1));
            const x = c.getContext("2d");
            x.filter = opsi.filter || "none";
            if (opsi.miring) {
                x.translate(c.width / 2, c.height / 2);
                x.rotate((opsi.miring * Math.PI) / 180);
                x.translate(-c.width / 2, -c.height / 2);
            }
            x.drawImage(canvas, 0, 0, c.width, c.height);
            return c;
        }

        async function wajahDari(sumber) {
            const r = await fa.detectSingleFace(sumber, new fa.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.4 }))
                .withFaceLandmarks().withFaceDescriptor();
            return r || null;
        }

        // Kumpulkan wajah dari tiap foto (potongan = satu orang)
        const orang = [];
        for (const [nama, url] of Object.entries(gambar)) {
            const img = await muat(url);
            const semua = await fa.detectAllFaces(img, new fa.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.5 }))
                .withFaceLandmarks().withFaceDescriptors();
            semua.forEach((r, i) => {
                const potongan = potong(img, r.detection.box);
                orang.push({
                    id: `${nama}#${i + 1}`,
                    potongan,
                    deskriptor: Array.from(r.descriptor),
                    // simpan versi kecil untuk diperiksa mata
                    cuplikan: potongan.toDataURL("image/jpeg", 0.7)
                });
            });
        }

        if (orang.length < 4) return { error: `hanya ${orang.length} wajah terdeteksi, perlu >= 4` };

        // Ambil 4 orang yang berbeda-beda
        const A = orang[0], B2 = orang[1], C = orang[2], D = orang[3];

        // --- A. Orang sama, foto KTP buruk ---
        const kondisi = {
            "ukuran 35% (KTP kecil)": { skala: 0.35, mutu: 0.6 },
            "JPEG mutu 30% (scan)": { mutu: 0.3 },
            "gelap (kurang cahaya)": { filter: "brightness(0.62) contrast(1.25)" },
            "terang berlebih": { filter: "brightness(1.35) contrast(0.9)" },
            "kabur (tangan goyang)": { filter: "blur(1.6px)" },
            "miring 8 derajat": { miring: 8 },
            "abu-abu (fotokopi KTP)": { filter: "grayscale(1) contrast(1.3)" },
            "kombinasi terburuk (kecil+gelap+kabur)": { skala: 0.5, filter: "brightness(0.7) blur(1.2px)" }
        };

        const sama = [];
        for (const [nama, o] of Object.entries(kondisi)) {
            const canvas = jadiKtp(A.potongan, o);
            const r = await wajahDari(canvas);
            if (!r) { sama.push({ nama, gagalDeteksi: true }); continue; }
            sama.push({ nama, ...B.bandingkan(A.deskriptor, Array.from(r.descriptor)) });
        }

        // --- B. Orang berbeda ---
        const beda = [];
        for (const lain of [B2, C, D]) {
            beda.push({ nama: "orang lain " + lain.id, ...B.bandingkan(A.deskriptor, lain.deskriptor) });
            // sekaligus: orang lain sebagai foto KTP yang buruk — kasus paling
            // berbahaya, karena foto jelek bisa menutupi perbedaan orang
            const canvas = jadiKtp(lain.potongan, { skala: 0.5, filter: "brightness(0.75) blur(1px)" });
            const r = await wajahDari(canvas);
            if (r) beda.push({ nama: "orang lain " + lain.id + " (KTP buruk)", ...B.bandingkan(A.deskriptor, Array.from(r.descriptor)) });
        }

        return {
            jumlahOrang: orang.length,
            idAcuan: A.id,
            cuplikan: { acuan: A.cuplikan, pembanding: B2.cuplikan },
            sama, beda,
            ambang: B.FACE_DISTANCE_THRESHOLD,
            ketat: B.FACE_DISTANCE_STRICT
        };
    }, gambar);

    await browser.close();

    if (out.error) { console.log("GAGAL: " + out.error); process.exitCode = 1; return; }

    // Simpan cuplikan supaya bisa diperiksa mata bahwa yang dibandingkan
    // memang orang yang berbeda
    fs.writeFileSync(path.join(DIR, "_acuan.jpg"), Buffer.from(out.cuplikan.acuan.split(",")[1], "base64"));
    fs.writeFileSync(path.join(DIR, "_pembanding.jpg"), Buffer.from(out.cuplikan.pembanding.split(",")[1], "base64"));

    console.log(`wajah terdeteksi: ${out.jumlahOrang} orang. Acuan: ${out.idAcuan}\n`);

    let lulus = 0, total = 0;
    const gagal = [];

    console.log("A. ORANG YANG SAMA — foto KTP buruk (harus DITERIMA)");
    console.log("   kondisi                                jarak   skor   putusan");
    console.log("   " + "─".repeat(66));
    for (const r of out.sama) {
        total++;
        if (r.gagalDeteksi) {
            console.log("   " + r.nama.padEnd(38) + "  wajah tidak terdeteksi");
            gagal.push(r.nama + " (tidak terdeteksi)");
            continue;
        }
        if (r.cocok) lulus++; else gagal.push(r.nama);
        console.log("   " + r.nama.padEnd(38) + String(r.jarak.toFixed(3)).padStart(6) +
            String(r.skor).padStart(7) + "   " + (r.cocok ? "DITERIMA" : "DITOLAK  <<<"));
    }

    console.log("\nB. ORANG BERBEDA (harus DITOLAK)");
    console.log("   kondisi                                jarak   skor   putusan");
    console.log("   " + "─".repeat(66));
    for (const r of out.beda) {
        total++;
        if (!r.cocok) lulus++; else gagal.push(r.nama);
        console.log("   " + r.nama.padEnd(38) + String(r.jarak.toFixed(3)).padStart(6) +
            String(r.skor).padStart(7) + "   " + (r.cocok ? "DITERIMA  <<<" : "DITOLAK"));
    }

    console.log("\n" + "─".repeat(70));
    console.log(`ambang: ${out.ambang}   ketat: ${out.ketat}`);
    console.log(`=== ${lulus}/${total} keputusan benar ===`);
    if (gagal.length) console.log("salah: " + gagal.join(" | "));
    console.log("\nCuplikan untuk diperiksa mata: tmp/wajah-uji/_acuan.jpg vs _pembanding.jpg");
    process.exitCode = lulus === total ? 0 : 1;
})().catch((e) => { console.error("Uji gagal:", e.message); process.exitCode = 1; });
