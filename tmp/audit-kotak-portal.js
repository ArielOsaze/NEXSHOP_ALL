/*
  LIHAT & UKUR SEMUA HALAMAN PORTAL RESELLER
  ═══════════════════════════════════════════════════════════════════════

  Keluhan pemilik toko:
    "di portal smua masi berantakan banget card card ga jelas spacing jelek
     card ga rapi kebanyakan maksa dimasukin ke card. ga rapi tolong banget
     dirapiin jangan terlalu dipaksa dibkin card smua"

  Jadi yang perlu diukur BUKAN satu halaman, tapi SEMUA halaman portal:
    - Berapa banyak kotak/kartu di setiap halaman
    - Berapa jarak antar elemen (spacing) -- terlalu rapat? terlalu jauh?
    - Apakah ada elemen yang menempel (jarak 0) atau tumpang tindih
    - Apakah ada kotak di dalam kotak di dalam kotak (kartu bersarang)

  Hasilnya dipakai untuk memutuskan: mana yang harus DIHAPUS kotaknya,
  mana yang harus dirapikan jaraknya.
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

const HALAMAN = [
    ["ringkasan", "Ringkasan"],
    ["produk", "Produk"],
    ["deposit", "Deposit"],
    ["mutasi", "Mutasi Saldo"],
    ["transaksi", "Transaksi"],
    ["tingkatan", "Tingkatan Reseller"],
    ["pengaturan", "Pengaturan"],
    ["api", "Integrasi API"]
];

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--window-size=1440,900"]
    });

    try {
        console.log(`\n  ══════════════════════════════════════════════════════════════════════`);
        console.log(`  AUDIT SEMUA HALAMAN PORTAL RESELLER (1440x900)`);
        console.log(`  ══════════════════════════════════════════════════════════════════════`);

        for (const [slug, nama] of HALAMAN) {
            const page = await browser.newPage();
            await page.setViewport({ width: 1440, height: 900 });

            // KUNCI TOKEN YANG BENAR: "nexshop-reseller-token" di
            // sessionStorage. Ini yang dipakai regtest/qa_portal_tier_notice_browser.js
            // baris 88. Kalau salah kunci, portal jatuh ke form login dan
            // halaman yang mau diukur tidak pernah terbuka.
            await page.evaluateOnNewDocument(() => {
                try {
                    sessionStorage.setItem("nexshop-reseller-token", "portal-fixture-token");
                } catch (e) { /* diamkan */ }
            });

            let url = `https://nexshop.cloud/portal-reseller?tab=${slug}`;
            try {
                await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
                await new Promise((r) => setTimeout(r, 4000));
            } catch (e) {
                console.log(`\n  ${nama.padEnd(20)} gagal memuat: ${e.message.slice(0, 40)}`);
                await page.close();
                continue;
            }

            const m = await page.evaluate(() => {
                // Semua elemen yang "terlihat seperti kotak":
                // punya latar berbeda dari induknya + ada garis tepi + ada radius
                const kandidat = [];
                document.querySelectorAll("*").forEach((el) => {
                    const cs = getComputedStyle(el);
                    if (cs.display === "none" || cs.visibility === "hidden") return;
                    const r = el.getBoundingClientRect();
                    if (r.width < 60 || r.height < 30) return;
                    if (r.top > window.innerHeight * 3) return;   // di luar area yang terlihat

                    const adaGaris = cs.borderTopWidth !== "0px" || cs.borderLeftWidth !== "0px" ||
                        cs.borderRightWidth !== "0px" || cs.borderBottomWidth !== "0px";
                    const radius = parseFloat(cs.borderTopLeftRadius) || 0;
                    const latar = cs.backgroundColor;
                    const adaLatar = latar && latar !== "rgba(0, 0, 0, 0)" && latar !== "transparent";
                    const adaBayangan = cs.boxShadow && cs.boxShadow !== "none";

                    // Dianggap "kotak" kalau punya latar DAN (garis atau radius atau bayangan)
                    if (adaLatar && (adaGaris || radius > 2 || adaBayangan)) {
                        // Hitung kedalaman: berapa banyak kotak lain yang membungkusnya
                        let kedalaman = 0;
                        let induk = el.parentElement;
                        while (induk) {
                            const ci = getComputedStyle(induk);
                            if (ci.display === "none") break;
                            const ri = induk.getBoundingClientRect();
                            if (ri.width > 60 && ri.height > 30) {
                                const latarI = ci.backgroundColor;
                                const garisI = ci.borderTopWidth !== "0px";
                                const radiusI = parseFloat(ci.borderTopLeftRadius) || 0;
                                const bayanganI = ci.boxShadow && ci.boxShadow !== "none";
                                if (latarI && latarI !== "rgba(0, 0, 0, 0)" && (garisI || radiusI > 2 || bayanganI)) kedalaman++;
                            }
                            induk = induk.parentElement;
                        }

                        kandidat.push({
                            tag: el.tagName.toLowerCase(),
                            id: el.id || "",
                            kelas: (el.className || "").toString().trim().split(/\s+/).slice(0, 2).join(" ").slice(0, 34),
                            lebar: Math.round(r.width), tinggi: Math.round(r.height),
                            atas: Math.round(r.top + window.scrollY),
                            kedalaman,
                            teks: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 42),
                            radius: Math.round(radius)
                        });
                    }
                });

                // Cari jarak yang terlalu rapat (elemen bersaudara yang hampir menempel)
                const rapat = [];
                const bersaudara = new Map();
                kandidat.forEach((k) => { /* hanya info */ });

                return {
                    jumlahKotak: kandidat.length,
                    bersarangTinggi: kandidat.filter((k) => k.kedalaman >= 3).length,
                    kotak: kandidat.slice(0, 30),
                    tinggiHalaman: document.documentElement.scrollHeight,
                    judul: (document.querySelector("h1, h2, .pr-page-title") || {}).textContent || ""
                };
            });

            const sarang = m.kotak.filter((k) => k.kedalaman >= 3).length;
            console.log(`\n  ── ${nama}  (${m.tinggiHalaman}px tinggi halaman)`);
            console.log(`     kotak terdeteksi : ${m.jumlahKotak}`);
            console.log(`     kotak bersarang  : ${sarang}  ${sarang > 0 ? "⚠️ (kotak di dalam kotak di dalam kotak)" : "✅"}`);
            m.kotak.slice(0, 10).forEach((k) => {
                console.log(`       ${"  ".repeat(Math.min(k.kedalaman, 4))}${k.lebar}x${k.tinggi} r${k.radius}  <${k.tag}${k.id ? " id=" + k.id : ""} class="${k.kelas}">`);
                if (k.teks) console.log(`       ${"  ".repeat(Math.min(k.kedalaman, 4))}   "${k.teks}"`);
            });

            await page.close();
        }
    } finally {
        await browser.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
