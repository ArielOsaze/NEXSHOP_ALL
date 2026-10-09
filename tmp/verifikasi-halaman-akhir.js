/*
  VERIFIKASI AKHIR DI HALAMAN SUNGGUHAN
  ═══════════════════════════════════════════════════════════════════════

  Memeriksa halaman berita yang benar-benar dilihat pembaca, dengan
  browser sungguhan. Yang diukur:

    1. Isi artikel tampil panjang (bukan ringkasan)
    2. Foto termuat semua (bukan kotak kosong)
    3. Setiap foto ada keterangan + kredit
    4. Penulis tampil "NexShop Editorial"
    5. Tidak ada teks "contoh" yang bocor
    6. Tidak ada gulir mendatar (rapi di ponsel & desktop)
    7. Tidak ada pelanggaran CSP
    8. Judul tidak memakai icon
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";
const POLA_ICON = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    console.log(`\n  ═══ VERIFIKASI HALAMAN SUNGGUHAN ═══\n`);

    // Ambil daftar berita
    const page0 = await browser.newPage();
    await page0.goto(`${BASE}/api/news/articles?limit=8`, { waitUntil: "domcontentloaded", timeout: 30000 });
    const teksApi = await page0.evaluate(() => document.body.innerText);
    await page0.close();

    let daftar = [];
    try {
        const j = JSON.parse(teksApi);
        daftar = j.data && j.data.articles ? j.data.articles : (Array.isArray(j.data) ? j.data : (j.articles || []));
    } catch (e) { console.log(`  ❌ API: ${teksApi.slice(0, 100)}`); }

    if (daftar.length === 0) { console.log("  ❌ tidak ada berita"); await browser.close(); return; }

    let semuaBaik = true;
    const masalah = [];

    for (const a of daftar) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

        const pelanggaranCSP = [];
        page.on("console", (m) => {
            if (/Refused to load|Content Security Policy/i.test(m.text())) pelanggaranCSP.push(m.text().slice(0, 100));
        });

        try {
            await page.goto(`${BASE}/berita/${a.slug}`, { waitUntil: "networkidle2", timeout: 45000 });

            // Gulir supaya foto malas-muat termuat
            await page.evaluate(async () => {
                for (let y = 0; y < document.body.scrollHeight; y += 600) {
                    window.scrollTo(0, y);
                    await new Promise((r) => setTimeout(r, 130));
                }
                window.scrollTo(0, 0);
            });
            await new Promise((r) => setTimeout(r, 2200));

            const u = await page.evaluate(() => {
                const badan = document.querySelector(".article-body") || document.querySelector("article");
                const teks = badan ? (badan.innerText || "").trim() : "";
                const gambar = badan ? [...badan.querySelectorAll("figure img, .article-inline-image img")] : [];
                const termuat = gambar.filter((g) => g.complete && g.naturalWidth > 40);
                const rusak = gambar.filter((g) => g.complete && g.naturalWidth <= 40);
                const tanpaKredit = gambar.filter((g) => {
                    const f = g.closest("figure");
                    const cap = f ? (f.querySelector("figcaption") || {}).innerText || "" : "";
                    return cap.length < 12;
                });
                const hero = document.querySelectorAll(".article-hero-img-wrap img").length;
                const heroTermuat = [...document.querySelectorAll(".article-hero-img-wrap img")]
                    .filter((g) => g.complete && g.naturalWidth > 40).length;
                const seluruh = document.body.innerText.toLowerCase();

                return {
                    panjang: teks.length,
                    gambarAda: gambar.length,
                    gambarTermuat: termuat.length,
                    gambarRusak: rusak.length,
                    tanpaKredit: tanpaKredit.length,
                    hero, heroTermuat,
                    judul: (document.querySelector("h1") || {}).innerText || "",
                    penulis: (document.querySelector('[itemprop="author"], .article-author, .byline') || {}).innerText || "",
                    bocor: ["lorem ipsum", "data contoh", "dummy data"].filter((k) => seluruh.includes(k)),
                    mendatar: document.documentElement.scrollWidth > window.innerWidth + 4
                };
            });

            const masalahBerita = [];
            if (u.panjang < 1500) masalahBerita.push(`isi hanya ${u.panjang} karakter`);
            if (u.gambarRusak > 0) masalahBerita.push(`${u.gambarRusak} foto rusak`);
            if (u.gambarAda > 0 && u.gambarTermuat === 0) masalahBerita.push("semua foto sisipan tidak termuat");
            if (u.hero > 0 && u.heroTermuat === 0) masalahBerita.push("foto utama tidak termuat");
            if (u.tanpaKredit > 0) masalahBerita.push(`${u.tanpaKredit} foto tanpa keterangan`);
            if (!u.penulis.includes("NexShop")) masalahBerita.push(`penulis: "${u.penulis.slice(0, 24)}"`);
            if (u.bocor.length) masalahBerita.push(`teks bocor: ${u.bocor.join(", ")}`);
            if (u.mendatar) masalahBerita.push("gulir mendatar");
            if (pelanggaranCSP.length) masalahBerita.push(`CSP: ${pelanggaranCSP.length}`);
            if (POLA_ICON.test(u.judul)) masalahBerita.push("judul pakai icon");

            const tanda = masalahBerita.length === 0 ? "✅" : "❌";
            console.log(`  ${tanda} ${a.title.slice(0, 48)}`);
            console.log(`     isi ${u.panjang} kar | foto isi ${u.gambarTermuat}/${u.gambarAda} termuat | utama ${u.heroTermuat}/${u.hero} | tanpa keterangan ${u.tanpaKredit}`);
            console.log(`     penulis: ${u.penulis.slice(0, 30)}`);

            if (masalahBerita.length) {
                semuaBaik = false;
                masalahBerita.forEach((m) => console.log(`     ❌ ${m}`));
                masalah.push({ judul: a.title, masalah: masalahBerita });
            }
        } catch (e) {
            console.log(`  ❌ ${a.title.slice(0, 48)} -- ${e.message.slice(0, 50)}`);
            semuaBaik = false;
        }

        await page.close();
    }

    // ── Uji ponsel ──
    console.log(`\n  ── UJI PONSEL (390x844) ──\n`);

    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844 });
    try {
        await page.goto(`${BASE}/berita/${daftar[0].slug}`, { waitUntil: "networkidle2", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 2000));

        const u = await page.evaluate(() => ({
            mendatar: document.documentElement.scrollWidth > window.innerWidth + 4,
            lebar: document.documentElement.scrollWidth,
            layar: window.innerWidth,
            panjang: ((document.querySelector(".article-body") || {}).innerText || "").length
        }));

        console.log(`     lebar dokumen: ${u.lebar}px | layar: ${u.layar}px`);
        console.log(`     gulir mendatar: ${u.mendatar ? "ADA ❌" : "tidak ✅"}`);
        console.log(`     isi tampil: ${u.panjang} karakter`);

        await page.screenshot({ path: "tmp/BERITA-ponsel-final.png" });
        console.log(`     📷 tmp/BERITA-ponsel-final.png`);
    } catch (e) {
        console.log(`     ❌ ${e.message.slice(0, 60)}`);
    }
    await page.close();

    // ── Screenshot desktop ──
    const page2 = await browser.newPage();
    await page2.setViewport({ width: 1440, height: 900 });
    try {
        await page2.goto(`${BASE}/berita/${daftar[0].slug}`, { waitUntil: "networkidle2", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 2500));
        await page2.screenshot({ path: "tmp/BERITA-desktop-final.png" });
        console.log(`\n     📷 tmp/BERITA-desktop-final.png`);
    } catch (e) {}
    await page2.close();

    await browser.close();

    console.log(`\n  ═══ KESIMPULAN ═══`);
    console.log(`     ${semuaBaik ? "SEMUA BERITA TAMPIL BAIK ✅" : `${masalah.length} berita bermasalah ❌`}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
