/*
  UKUR: gambar rusak + kredit di halaman berita
  ═══════════════════════════════════════════════════════════════════════

  Dua hal yang diukur:
    1. Berapa gambar yang BENAR-BENAR rusak (naturalWidth = 0)
       dan URL-nya apa -- supaya bisa diperbaiki tepat sasaran.
    2. Apakah KREDIT tampil di halaman. Pemilik toko minta "kasih
       kreditnya smua", jadi kredit harus terlihat pembaca -- bukan cuma
       tersimpan di database.
*/

const puppeteer = require("puppeteer-core");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    await page.goto("https://nexshop.cloud/berita", { waitUntil: "networkidle2", timeout: 60000 });
    await new Promise((r) => setTimeout(r, 7000));

    // ── 1. GAMBAR RUSAK ──
    const gambar = await page.evaluate(() => {
        const semua = Array.from(document.querySelectorAll("img"));
        return {
            total: semua.length,
            rusak: semua.filter((g) => !g.complete || g.naturalWidth === 0).map((g) => ({
                src: g.src.slice(0, 110),
                alt: (g.alt || "").slice(0, 40)
            })),
            oke: semua.filter((g) => g.complete && g.naturalWidth > 0).length
        };
    });
    console.log("\n  ═══ GAMBAR ═══");
    console.log(`    total: ${gambar.total}   oke: ${gambar.oke}   RUSAK: ${gambar.rusak.length}`);
    gambar.rusak.forEach((g) => {
        console.log(`      ❌ ${g.src}`);
        if (g.alt) console.log(`         alt: ${g.alt}`);
    });

    // ── 2. KREDIT DI HALAMAN ──
    const kredit = await page.evaluate(() => {
        const t = document.body.innerText;
        return {
            adaKataSumber: /\bSumber\b/i.test(t),
            adaKataFoto: /\bFoto\b/i.test(t),
            adaCC: /CC BY/i.test(t),
            adaWikimedia: /Wikimedia/i.test(t),
            contoh: (t.match(/[^\n]*(Sumber|Foto|CC BY|Wikimedia)[^\n]*/gi) || []).slice(0, 8)
        };
    });
    console.log("\n  ═══ KREDIT DI HALAMAN (daftar) ═══");
    console.log(`    kata "Sumber"   : ${kredit.adaKataSumber ? "ADA" : "TIDAK ADA"}`);
    console.log(`    kata "Foto"     : ${kredit.adaKataFoto ? "ADA" : "TIDAK ADA"}`);
    console.log(`    "CC BY"         : ${kredit.adaCC ? "ADA" : "TIDAK ADA"}`);
    console.log(`    "Wikimedia"     : ${kredit.adaWikimedia ? "ADA" : "TIDAK ADA"}`);
    kredit.contoh.forEach((k) => console.log(`      • ${k.replace(/\s+/g, " ").slice(0, 84)}`));

    // ── 3. HALAMAN ARTIKEL: kredit di sana? ──
    const slug = await page.evaluate(() => {
        const a = document.querySelector('a[href*="/berita/"]');
        return a ? a.getAttribute("href") : null;
    });
    if (slug) {
        const url = slug.startsWith("http") ? slug : "https://nexshop.cloud" + slug;
        console.log(`\n  ═══ HALAMAN ARTIKEL: ${url.slice(0, 78)} ═══`);
        await page.goto(url, { waitUntil: "networkidle2", timeout: 60000 });
        await new Promise((r) => setTimeout(r, 4000));
        const art = await page.evaluate(() => {
            const t = document.body.innerText;
            const img = document.querySelector("article img, main img, .nws-article img");
            return {
                judul: (document.querySelector("h1") || {}).textContent || "",
                panjangTeks: t.length,
                adaSumber: /Sumber|Source/i.test(t),
                adaFotoCredit: /Foto|Credit|Kredit|CC BY|Wikimedia/i.test(t),
                contoh: (t.match(/[^\n]*(Sumber|Foto|Credit|Kredit|CC BY|Wikimedia)[^\n]*/gi) || []).slice(0, 6),
                gambarAda: img ? (img.complete && img.naturalWidth > 0) : null,
                paragraf: document.querySelectorAll("article p, main p").length
            };
        });
        console.log(`    judul      : ${art.judul.slice(0, 66)}`);
        console.log(`    paragraf   : ${art.paragraf}`);
        console.log(`    panjang    : ${art.panjangTeks} karakter`);
        console.log(`    gambar     : ${art.gambarAda === null ? "tidak ada" : art.gambarAda ? "LOAD ✅" : "RUSAK ❌"}`);
        console.log(`    "Sumber"   : ${art.adaSumber ? "ADA ✅" : "TIDAK ADA ❌"}`);
        console.log(`    kredit foto: ${art.adaFotoCredit ? "ADA ✅" : "TIDAK ADA ❌"}`);
        art.contoh.forEach((k) => console.log(`      • ${k.replace(/\s+/g, " ").slice(0, 82)}`));
    }

    // ── 4. STRIP INDEKS: posisinya ──
    await page.goto("https://nexshop.cloud/berita", { waitUntil: "networkidle2", timeout: 60000 });
    await new Promise((r) => setTimeout(r, 5000));
    const posisi = await page.evaluate(() => {
        const el = document.getElementById("nwsMarket");
        if (!el || el.hidden) return null;
        const r = el.getBoundingClientRect();
        return {
            atas: Math.round(r.top + window.scrollY),
            tinggi: Math.round(r.height),
            lebar: Math.round(r.width),
            teks: el.innerText.replace(/\s+/g, " ").trim().slice(0, 150)
        };
    });
    console.log("\n  ═══ STRIP INDEKS ═══");
    if (!posisi) console.log("    ❌ tidak tampil");
    else {
        console.log(`    posisi Y : ${posisi.atas}px (layar 900px -> ${posisi.atas < 900 ? "TERLIHAT" : "di bawah lipatan"})`);
        console.log(`    ukuran   : ${posisi.lebar}x${posisi.tinggi}px`);
        console.log(`    isi      : ${posisi.teks}`);
    }

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
