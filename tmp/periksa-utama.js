/*
  PERIKSA HALAMAN UTAMA / — KENAPA FOTO MASIH KOSONG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "ini masih ga muncul"  (dengan gambar halaman utama)

  Yang diperiksa di halaman utama (bukan /berita):
    1. Berapa <img> dan berapa yang BENAR termuat
    2. Elemen berita mana yang TANPA gambar
    3. Dari mana halaman itu mengambil data berita (API mana)
    4. Apakah ada gambar yang gagal dimuat (permintaan gagal)
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-http-cache"]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1400 });
    await page.setCacheEnabled(false);

    const gagal = [];
    page.on("requestfailed", (r) => {
        if (/\.(webp|jpg|jpeg|png)/i.test(r.url())) {
            gagal.push({ u: r.url().split("/").pop().slice(0, 50), s: r.failure()?.errorText || "?" });
        }
    });

    // Catat panggilan API
    const api = [];
    page.on("response", (r) => {
        const u = r.url();
        if (/\/api\//.test(u)) api.push({ url: u.replace("https://nexshop.cloud", "").slice(0, 70), status: r.status() });
    });

    await page.goto("https://nexshop.cloud/", { waitUntil: "networkidle2", timeout: 45000 });
    await new Promise((r) => setTimeout(r, 4000));

    await page.evaluate(() => {
        document.querySelectorAll("button, a").forEach((el) => {
            const t = (el.textContent || "").trim().toLowerCase();
            if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
        });
    });
    await new Promise((r) => setTimeout(r, 1000));

    await page.evaluate(async () => {
        for (let i = 0; i < 10; i++) { window.scrollBy(0, window.innerHeight); await new Promise((r) => setTimeout(r, 450)); }
    });
    await new Promise((r) => setTimeout(r, 3000));

    const h = await page.evaluate(() => {
        const img = [...document.querySelectorAll("img")];

        const rusak = img.filter((i) => i.naturalWidth === 0).map((i) => ({
            src: (i.getAttribute("src") || i.getAttribute("data-src") || "").slice(0, 80),
            alt: (i.getAttribute("alt") || "").slice(0, 44),
            kelas: String(i.className || "").slice(0, 40),
            loading: i.getAttribute("loading") || "",
            induk: String((i.parentElement && i.parentElement.className) || "").slice(0, 44)
        }));

        // Elemen berita tanpa gambar
        const kosong = [];
        for (const el of document.querySelectorAll("article, [class*='news'], [class*='berita'], [class*='card'], [class*='item']")) {
            const jEl = el.querySelector("h1,h2,h3,h4");
            const j = jEl ? (jEl.innerText || "") : "";
            if (!j.trim() || j.length > 130) continue;
            const im = el.querySelector("img");
            if (!im || im.naturalWidth === 0) {
                kosong.push({
                    judul: j.trim().slice(0, 52),
                    kelas: String(el.className || "").slice(0, 44),
                    adaImg: !!im,
                    src: im ? (im.getAttribute("src") || "").slice(0, 66) : "(tidak ada img)"
                });
            }
        }

        return {
            totalImg: img.length,
            termuat: img.filter((i) => i.naturalWidth > 0).length,
            rusak,
            kosong: kosong.slice(0, 14),
            judulHalaman: document.title
        };
    });

    console.log(`\n  ═══ HALAMAN UTAMA / ═══\n`);
    console.log(`  judul   : ${h.judulHalaman}`);
    console.log(`  <img>   : ${h.totalImg} total, ${h.termuat} termuat, ${h.rusak.length} RUSAK\n`);

    if (h.rusak.length) {
        console.log(`  ── GAMBAR RUSAK ──`);
        h.rusak.slice(0, 12).forEach((x) => {
            console.log(`    ${x.src}`);
            console.log(`       alt="${x.alt}" kelas="${x.kelas}" induk="${x.induk}" loading=${x.loading}`);
        });
        console.log("");
    }

    console.log(`  ── ELEMEN BERITA TANPA GAMBAR (${h.kosong.length}) ──`);
    h.kosong.forEach((x) => {
        console.log(`    [${x.kelas}] ${x.judul}`);
        console.log(`       adaImg=${x.adaImg}  src=${x.src}`);
    });

    console.log(`\n  ── PERMINTAAN GAGAL ──`);
    if (gagal.length) gagal.slice(0, 10).forEach((g) => console.log(`    ${g.s}  ${g.u}`));
    else console.log(`    (tidak ada)`);

    console.log(`\n  ── PANGGILAN API ──`);
    [...new Map(api.map((a) => [a.url, a])).values()].slice(0, 12).forEach((a) => console.log(`    ${a.status}  ${a.url}`));

    await page.screenshot({ path: "tmp/UTAMA-sekarang.png", fullPage: false });
    console.log(`\n  📷 tmp/UTAMA-sekarang.png\n`);

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
