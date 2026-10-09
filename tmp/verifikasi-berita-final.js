/*
  VERIFIKASI HALAMAN BERITA DI BROWSER SUNGGUHAN
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang ... boleh
     ada dua foto atau lebih wajib layak berita profesional"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  Skrip ini membuka halaman berita sungguhan dan MENGUKUR:
    - berapa karakter isi yang benar-benar tampil
    - berapa foto yang termuat (bukan cuma ada di HTML)
    - apakah setiap foto punya keterangan & kredit
    - apakah ada teks "contoh" yang bocor
    - apakah halaman tampil rapi di desktop & ponsel
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    console.log(`\n  ═══ VERIFIKASI HALAMAN BERITA ═══\n`);

    // ── 1. Ambil satu berita panjang dari API ──
    const page0 = await browser.newPage();
    await page0.goto(`${BASE}/api/news/articles?limit=5`, { waitUntil: "domcontentloaded", timeout: 30000 });
    const isiApi = await page0.evaluate(() => document.body.innerText);

    let daftar = [];
    try {
        const j = JSON.parse(isiApi);
        daftar = j.data && j.data.articles ? j.data.articles : (Array.isArray(j.data) ? j.data : (j.articles || []));
    } catch (e) {
        console.log(`  ❌ API tidak terbaca: ${isiApi.slice(0, 120)}`);
    }
    await page0.close();

    if (daftar.length === 0) { console.log("  ❌ tidak ada berita dari API"); await browser.close(); return; }

    // Pilih yang isinya paling banyak foto
    let terpilih = daftar[0];
    for (const a of daftar) {
        const n = ((a.content || "").match(/article-inline-image/g) || []).length;
        const nTerpilih = ((terpilih.content || "").match(/article-inline-image/g) || []).length;
        if (n > nTerpilih) terpilih = a;
    }

    console.log(`  berita uji : ${terpilih.title.slice(0, 60)}`);
    console.log(`  penulis    : ${terpilih.author}`);
    console.log(`  slug       : ${terpilih.slug}`);
    console.log(`  foto di HTML: ${((terpilih.content || "").match(/article-inline-image/g) || []).length}\n`);

    // ── 2. Buka halaman artikelnya ──
    for (const [nama, lebar, tinggi] of [["desktop", 1440, 900], ["ponsel", 390, 844]]) {
        const page = await browser.newPage();
        await page.setViewport({ width: lebar, height: tinggi, deviceScaleFactor: 1 });

        const url = `${BASE}/berita/${terpilih.slug}`;
        try {
            await page.goto(url, { waitUntil: "networkidle2", timeout: 45000 });
            await new Promise((r) => setTimeout(r, 2500));

            // Gulir supaya foto malas-muat ikut termuat
            await page.evaluate(async () => {
                for (let y = 0; y < document.body.scrollHeight; y += 700) {
                    window.scrollTo(0, y);
                    await new Promise((r) => setTimeout(r, 120));
                }
                window.scrollTo(0, 0);
            });
            await new Promise((r) => setTimeout(r, 2000));

            const ukur = await page.evaluate(() => {
                const badan = document.querySelector(".article-body") || document.querySelector("article");
                if (!badan) return { ada: false };

                const teks = (badan.innerText || "").trim();
                const gambar = [...badan.querySelectorAll("figure.article-inline-image img, figure img")];
                const termuat = gambar.filter((g) => g.naturalWidth > 40 && g.complete);
                const rusak = gambar.filter((g) => g.complete && g.naturalWidth <= 40);
                const gambarTanpaKredit = gambar.filter((g) => {
                    const f = g.closest("figure");
                    const cap = f ? (f.querySelector("figcaption") || {}).innerText || "" : "";
                    return !/foto\s*:|credit\s*:|sumber\s*:/i.test(cap) && cap.length < 12;
                });

                const judul = (document.querySelector("h1") || {}).innerText || "";
                const penulis = (document.querySelector('[itemprop="author"], .article-author, .byline') || {}).innerText || "";

                // Teks "contoh" yang bocor
                const seluruh = document.body.innerText.toLowerCase();
                const bocor = ["contoh", "dummy", "lorem ipsum", "sample data"].filter((k) => seluruh.includes(k));

                // Gulir mendatar
                const mendatar = document.documentElement.scrollWidth > window.innerWidth + 4;

                return {
                    ada: true,
                    panjangTeks: teks.length,
                    judul,
                    penulis,
                    fotoAda: gambar.length,
                    fotoTermuat: termuat.length,
                    fotoRusak: rusak.length,
                    fotoTanpaKredit: gambarTanpaKredit.length,
                    bocor,
                    mendatar
                };
            });

            if (!ukur.ada) { console.log(`  ❌ [${nama}] isi artikel tidak ditemukan`); await page.close(); continue; }

            console.log(`  ── ${nama.toUpperCase()} (${lebar}x${tinggi}) ──`);
            console.log(`     panjang teks tampil : ${ukur.panjangTeks} karakter`);
            console.log(`     foto ada / termuat  : ${ukur.fotoAda} / ${ukur.fotoTermuat}`);
            console.log(`     foto rusak          : ${ukur.fotoRusak}`);
            console.log(`     foto tanpa kredit   : ${ukur.fotoTanpaKredit}`);
            console.log(`     teks bocor          : ${ukur.bocor.length ? ukur.bocor.join(", ") : "tidak ada"}`);
            console.log(`     gulir mendatar      : ${ukur.mendatar ? "ADA ❌" : "tidak"}`);
            console.log(`     penulis tampil      : ${ukur.penulis.slice(0, 40) || "(kosong)"}`);
            console.log("");

            const nama2 = `tmp/BERITA-${nama}.png`;
            await page.screenshot({ path: nama2, fullPage: false });
            console.log(`     📷 ${nama2}\n`);
        } catch (e) {
            console.log(`  ❌ [${nama}] ${e.message.slice(0, 70)}\n`);
        }

        await page.close();
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
