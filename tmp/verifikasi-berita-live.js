/*
  VERIFIKASI PORTAL BERITA DI BROWSER SUNGGUHAN
  ═══════════════════════════════════════════════════════════════════════

  Menguji HALAMAN, bukan API: apakah pembaca benar-benar melihat
    1. Berita dengan foto ASLI (bukan kartu grafis)
    2. Kredit sumber tertulis
    3. Strip indeks dengan angka NYATA (bukan "contoh")
    4. Tidak ada tanda "contoh" di mana pun
    5. Tidak ada gambar rusak
    6. Tidak ada error JavaScript / pelanggaran CSP
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL = "https://nexshop.cloud/berita";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--window-size=1440,900"]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    const errorJs = [];
    const errorCsp = [];
    page.on("pageerror", (e) => errorJs.push(e.message.slice(0, 110)));
    page.on("console", (m) => {
        const t = m.text();
        if (m.type() === "error" && /Content Security Policy|Refused to/i.test(t)) errorCsp.push(t.slice(0, 130));
        else if (m.type() === "error") errorJs.push(t.slice(0, 110));
    });

    console.log("\n  ═══ BUKA " + URL + " ═══\n");
    await page.goto(URL, { waitUntil: "networkidle2", timeout: 60000 });
    await new Promise((r) => setTimeout(r, 6000));

    // ── 1. KARTU BERITA & FOTO ──
    const kartu = await page.evaluate(() => {
        const grid = document.getElementById("articlesGrid");
        if (!grid) return { ada: false };
        const item = grid.querySelectorAll("article, .article-card, .nws-card, [class*=card]");
        const gambar = Array.from(grid.querySelectorAll("img"));
        return {
            ada: true,
            jumlahKartu: item.length,
            jumlahGambar: gambar.length,
            gambarRusak: gambar.filter((g) => !g.complete || g.naturalWidth === 0).length,
            contohGambar: gambar.slice(0, 4).map((g) => ({
                src: (g.src || "").slice(0, 74),
                lebar: g.naturalWidth,
                tinggi: g.naturalHeight
            }))
        };
    });

    console.log("  1. KARTU BERITA & FOTO");
    console.log("     kartu  : " + kartu.jumlahKartu);
    console.log("     gambar : " + kartu.jumlahGambar + "   rusak: " + kartu.gambarRusak + (kartu.gambarRusak === 0 ? "  ✅" : "  ❌"));
    (kartu.contohGambar || []).forEach((g) => console.log("       " + g.lebar + "x" + g.tinggi + "  " + g.src));

    // ── 2. KREDIT SUMBER ──
    const kredit = await page.evaluate(() => {
        const teks = document.body.innerText;
        const cocok = teks.match(/(Sumber|Foto|Credit|Kredit)[:\s][^\n]{4,90}/gi) || [];
        return { jumlah: cocok.length, contoh: cocok.slice(0, 5) };
    });
    console.log("\n  2. KREDIT DI HALAMAN");
    console.log("     ditemukan: " + kredit.jumlah + (kredit.jumlah > 0 ? "  ✅" : "  ⚠️"));
    kredit.contoh.forEach((k) => console.log("       • " + k.replace(/\s+/g, " ").slice(0, 78)));

    // ── 3. STRIP INDEKS ──
    const indeks = await page.evaluate(() => {
        const el = document.getElementById("nwsMarket");
        if (!el) return { ada: false };
        const item = Array.from(el.querySelectorAll(".nws-market__item"));
        return {
            ada: true,
            tersembunyi: el.hidden,
            label: (document.getElementById("nwsMarketLabel") || {}).textContent || "",
            jumlah: item.length,
            isi: item.map((i) => i.innerText.replace(/\s+/g, " ").trim().slice(0, 60)),
            judul: item.map((i) => (i.title || "").slice(0, 62))
        };
    });
    console.log("\n  3. STRIP INDEKS PASAR");
    if (!indeks.ada) console.log("     ❌ elemen tidak ada");
    else if (indeks.tersembunyi) console.log("     ⚠️  tersembunyi (mungkin gagal ambil data)");
    else {
        console.log("     label : " + indeks.label + "   jumlah: " + indeks.jumlah + (indeks.jumlah > 0 ? "  ✅" : "  ❌"));
        indeks.isi.forEach((i, n) => console.log("       • " + i + (indeks.judul[n] ? "   [" + indeks.judul[n] + "]" : "")));
    }

    // ── 4. TANDA "CONTOH" ──
    const contoh = await page.evaluate(() => {
        const t = document.body.innerText.toLowerCase();
        return {
            ada: /contoh|dummy|sample|data contoh/i.test(t),
            kecocokan: (document.body.innerText.match(/[^\n]{0,50}contoh[^\n]{0,50}/gi) || []).slice(0, 5)
        };
    });
    console.log("\n  4. TANDA \"CONTOH\" DI HALAMAN");
    console.log("     " + (contoh.ada ? "⚠️  MASIH ADA: " + contoh.kecocokan.length + " tempat" : "✅ tidak ada"));
    contoh.kecocokan.forEach((k) => console.log("       • " + k.replace(/\s+/g, " ").slice(0, 76)));

    // ── 5. JUMLAH BERITA DI HALAMAN ──
    const total = await page.evaluate(() => {
        const el = document.getElementById("totalCount");
        return el ? el.textContent.trim() : "?";
    });
    console.log("\n  5. JUMLAH DI HALAMAN");
    console.log("     totalCount: " + total);

    // ── 6. ERROR ──
    console.log("\n  6. ERROR");
    console.log("     JavaScript : " + errorJs.length + (errorJs.length === 0 ? "  ✅" : "  ❌"));
    errorJs.slice(0, 5).forEach((e) => console.log("       • " + e));
    console.log("     CSP        : " + errorCsp.length + (errorCsp.length === 0 ? "  ✅" : "  ❌"));
    errorCsp.slice(0, 3).forEach((e) => console.log("       • " + e));

    // ── 7. TINGGI HALAMAN & KEPADATAN ──
    const tinggi = await page.evaluate(() => ({
        dokumen: document.documentElement.scrollHeight,
        kartuTinggi: (() => {
            const g = document.getElementById("articlesGrid");
            const c = g && g.querySelector("article, .article-card, [class*=card]");
            return c ? Math.round(c.getBoundingClientRect().height) : 0;
        })()
    }));
    console.log("\n  7. UKURAN");
    console.log("     tinggi dokumen : " + tinggi.dokumen + "px");
    console.log("     tinggi kartu   : " + tinggi.kartuTinggi + "px");

    await page.screenshot({ path: "tmp/BERITA-live.png", fullPage: false });
    console.log("\n     📸 tmp/BERITA-live.png\n");

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
