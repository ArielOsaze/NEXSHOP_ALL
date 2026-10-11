/*
  AMBIL GAMBAR SEGAR: HALAMAN UTAMA & HALAMAN BERITA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "ini masih ga muncul"

  Yang dilakukan:
    1. Buka / (halaman utama) — lihat bagian "NexShop News" di bawah
    2. Buka /berita — lihat hero + sidebar
    3. Untuk SETIAP gambar berita, catat: URL, apakah termuat, ukuran
    4. Ambil gambar supaya bisa dibandingkan dengan yang dilihat pemilik toko

  PENTING: memakai mode tanpa cache + incognito, supaya yang diukur
  adalah keadaan SITUS SEKARANG, bukan simpanan browser.
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

async function periksa(browser, url, nama, gulir = 12) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1200 });
    await page.setCacheEnabled(false);

    try {
        await page.goto(url, { waitUntil: "networkidle2", timeout: 50000 });
        await new Promise((r) => setTimeout(r, 4000));

        await page.evaluate(() => {
            document.querySelectorAll("button, a").forEach((el) => {
                const t = (el.textContent || "").trim().toLowerCase();
                if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
            });
        });
        await new Promise((r) => setTimeout(r, 1000));

        // Gulir untuk memicu lazy load
        await page.evaluate(async (n) => {
            for (let i = 0; i < n; i++) {
                window.scrollBy(0, window.innerHeight * 0.8);
                await new Promise((r) => setTimeout(r, 500));
            }
        }, gulir);
        await new Promise((r) => setTimeout(r, 3000));

        const h = await page.evaluate(() => {
            const img = [...document.querySelectorAll("img")];

            // Khusus gambar berita
            const berita = [];
            for (const el of document.querySelectorAll("article, .article-card, .nws-side-item, .hero-article, [class*='news-card']")) {
                const jEl = el.querySelector("h1,h2,h3,h4,.nws-side-item__title");
                const j = jEl ? (jEl.innerText || "").trim() : "";
                if (!j || j.length > 140) continue;

                const im = el.querySelector("img");
                const fb = el.querySelector(".article-card__media--empty, .nws-side-item__media--empty, .hero-media__empty");

                berita.push({
                    judul: j.slice(0, 50),
                    kelas: String(el.className || "").slice(0, 34),
                    adaImg: !!im,
                    termuat: im ? im.naturalWidth > 0 : false,
                    lebar: im ? im.naturalWidth : 0,
                    src: im ? (im.getAttribute("src") || "").slice(0, 70) : "(tidak ada)",
                    fallback: !!fb
                });
            }

            return {
                totalImg: img.length,
                termuat: img.filter((i) => i.naturalWidth > 0).length,
                berita,
                judul: document.title
            };
        });

        console.log(`\n  ═══════════════════════════════════════════════════════`);
        console.log(`  ═══ ${nama}  (${h.judul})`);
        console.log(`  ═══════════════════════════════════════════════════════\n`);
        console.log(`  <img> total ${h.totalImg}, termuat ${h.termuat}\n`);
        console.log(`  ── GAMBAR BERITA (${h.berita.length} kartu) ──`);

        let fotoOk = 0, fallbackN = 0, kosong = 0;

        for (const b of h.berita) {
            let tanda;
            if (b.termuat) { tanda = "✅"; fotoOk++; }
            else if (b.fallback) { tanda = "○"; fallbackN++; }
            else { tanda = "❌"; kosong++; }

            console.log(`  ${tanda} [${b.kelas}] ${b.judul}`);
            if (!b.termuat) {
                console.log(`        adaImg=${b.adaImg} lebar=${b.lebar} src=${b.src}`);
            }
        }

        console.log(`\n  RINGKASAN: foto tampil ${fotoOk} · fallback ${fallbackN} · KOSONG ${kosong}`);

        const jalur = `tmp/SEGAR-${nama.replace(/[^a-z0-9]/gi, "-")}.png`;
        await page.screenshot({ path: jalur, fullPage: false });
        console.log(`  📷 ${jalur}\n`);

        return { fotoOk, fallbackN, kosong };
    } catch (e) {
        console.log(`  ❌ ${nama} -- ${e.message.slice(0, 60)}\n`);
        return null;
    } finally {
        await page.close();
    }
}

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars", "--disable-http-cache", "--incognito"]
    });

    await periksa(browser, "https://nexshop.cloud/berita", "halaman-berita", 12);
    await periksa(browser, "https://nexshop.cloud/", "halaman-utama", 14);

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
