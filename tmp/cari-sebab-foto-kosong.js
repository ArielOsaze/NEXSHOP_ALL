/*
  CARI SEBAB FOTO TIDAK MUNCUL DI HALAMAN SUNGGUHAN
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "dan ini aku nemuoin banyak yg ga muncul fotonya benerin"

  Audit URL cuma bilang 4 dari 93 gagal (HTTP 429 sementara). Tapi pemilik
  toko melihat BANYAK yang tidak muncul. Berarti sebabnya bukan URL-nya,
  melainkan cara halaman MENAMPILKANNYA.

  Yang diperiksa di browser sungguhan:
    1. Berapa <img> yang benar-benar termuat (naturalWidth > 0)
    2. Apakah ada gambar yang tersembunyi karena CSS
    3. Apakah ada gambar yang gagal karena CSP diblokir
    4. Apakah `onerror` mengganti gambar dengan placeholder
    5. Apakah foto sisipan (<figure>) benar-benar dirender

  Diuji pada BEBERAPA berita sekaligus, karena masalahnya mungkin hanya
  pada berita tertentu.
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

    console.log(`\n  ═══ CARI SEBAB FOTO TIDAK MUNCUL ═══\n`);

    // ── Ambil daftar berita dari API ──
    const page0 = await browser.newPage();
    const pelanggaranCSP = [];
    page0.on("console", (m) => {
        const t = m.text();
        if (/Content Security Policy|CSP|Refused to load/i.test(t)) pelanggaranCSP.push(t.slice(0, 150));
    });

    await page0.goto(`${BASE}/api/news/articles?limit=12`, { waitUntil: "domcontentloaded", timeout: 30000 });
    const teks = await page0.evaluate(() => document.body.innerText);
    await page0.close();

    let daftar = [];
    try {
        const j = JSON.parse(teks);
        daftar = j.data && j.data.articles ? j.data.articles : (Array.isArray(j.data) ? j.data : (j.articles || []));
    } catch (e) { console.log(`  ❌ API: ${teks.slice(0, 100)}`); }

    if (daftar.length === 0) { console.log("  ❌ tidak ada berita"); await browser.close(); return; }

    console.log(`  menguji ${daftar.length} berita...\n`);

    let totalGambar = 0, totalTermuat = 0, totalGagal = 0, beritaTanpaGambar = 0;
    const contohGagal = [];

    for (const a of daftar) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

        const gagalMuat = [];
        const diblokir = [];

        page.on("requestfailed", (r) => {
            if (r.resourceType() === "image") {
                gagalMuat.push({ url: r.url().slice(0, 80), sebab: r.failure() ? r.failure().errorText : "?" });
            }
        });
        page.on("console", (m) => {
            const t = m.text();
            if (/Refused to load|Content Security Policy/i.test(t)) diblokir.push(t.slice(0, 120));
        });

        try {
            await page.goto(`${BASE}/berita/${a.slug}`, { waitUntil: "networkidle2", timeout: 45000 });

            // Gulir supaya foto malas-muat ikut termuat
            await page.evaluate(async () => {
                for (let y = 0; y < document.body.scrollHeight; y += 600) {
                    window.scrollTo(0, y);
                    await new Promise((r) => setTimeout(r, 130));
                }
                window.scrollTo(0, 0);
            });
            await new Promise((r) => setTimeout(r, 2200));

            const hasil = await page.evaluate(() => {
                const semuaImg = [...document.querySelectorAll("img")];
                const badan = document.querySelector(".article-body");
                const imgBadan = badan ? [...badan.querySelectorAll("img")] : [];

                return {
                    total: semuaImg.length,
                    termuat: semuaImg.filter((g) => g.complete && g.naturalWidth > 40).length,
                    gagal: semuaImg.filter((g) => g.complete && g.naturalWidth <= 40).length,
                    imgBadan: imgBadan.length,
                    imgBadanTermuat: imgBadan.filter((g) => g.complete && g.naturalWidth > 40).length,
                    adaFigure: badan ? badan.querySelectorAll("figure").length : 0,
                    adaHero: document.querySelectorAll(".article-hero-img-wrap img").length
                };
            });

            totalGambar += hasil.total;
            totalTermuat += hasil.termuat;
            totalGagal += hasil.gagal;
            if (hasil.imgBadan === 0 && hasil.adaHero === 0) beritaTanpaGambar++;

            const tanda = (hasil.gagal > 0 || (hasil.imgBadan > 0 && hasil.imgBadanTermuat === 0)) ? "❌" : "✅";
            console.log(`  ${tanda} ${a.title.slice(0, 46)}`);
            console.log(`     img total ${hasil.total} | termuat ${hasil.termuat} | gagal ${hasil.gagal} | di isi ${hasil.imgBadan} (termuat ${hasil.imgBadanTermuat}) | figure ${hasil.adaFigure} | hero ${hasil.adaHero}`);

            if (gagalMuat.length) {
                gagalMuat.slice(0, 2).forEach((g) => console.log(`     ⚠️  gagal muat: ${g.sebab} -- ${g.url}`));
            }
            if (diblokir.length) {
                diblokir.slice(0, 2).forEach((d) => console.log(`     ⛔ CSP: ${d}`));
            }
            if (hasil.gagal > 0) contohGagal.push({ judul: a.title, ...hasil });
        } catch (e) {
            console.log(`  ❌ ${a.title.slice(0, 46)} -- ${e.message.slice(0, 50)}`);
        }

        await page.close();
    }

    console.log(`\n  ═══ RINGKASAN ═══`);
    console.log(`     berita diuji         : ${daftar.length}`);
    console.log(`     gambar total         : ${totalGambar}`);
    console.log(`     gambar termuat       : ${totalTermuat}`);
    console.log(`     gambar gagal         : ${totalGagal}`);
    console.log(`     berita tanpa gambar  : ${beritaTanpaGambar}`);
    console.log(`     pelanggaran CSP      : ${pelanggaranCSP.length}`);
    if (pelanggaranCSP.length) pelanggaranCSP.slice(0, 5).forEach((p) => console.log(`       ${p}`));
    console.log("");

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
