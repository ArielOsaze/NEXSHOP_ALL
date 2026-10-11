/*
  PERIKSA FOTO MANA YANG BENAR-BENAR GAGAL TAMPIL DI HALAMAN
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak foto yg ga tampil dan thumbnail foto berita gada"

  YANG DIPERIKSA (di browser sungguhan, bukan perkiraan):
    1. Halaman daftar /berita:
         - berapa kartu berita yang punya thumbnail
         - berapa yang gambarnya BENAR-BENAR termuat (naturalWidth > 0)
         - berapa yang gagal (gambar rusak / kosong / placeholder)
    2. Halaman artikel (5 contoh):
         - foto utama termuat?
         - foto sisipan termuat?

  Untuk setiap gambar yang gagal, dicatat:
    - URL-nya
    - sebabnya (HTTP error, domain diblokir CSP, gambar 0 byte, dll)
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    // ══ 1. HALAMAN DAFTAR ══
    console.log(`\n  ═══ 1. HALAMAN DAFTAR /berita ═══\n`);

    {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });

        const gagalMuat = [];
        page.on("requestfailed", (req) => {
            if (/\.(jpg|jpeg|png|webp|gif|svg)/i.test(req.url())) {
                gagalMuat.push({ url: req.url().slice(0, 90), sebab: req.failure()?.errorText || "?" });
            }
        });

        await page.goto(`${BASE}/berita`, { waitUntil: "networkidle2", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 3000));

        await page.evaluate(() => {
            document.querySelectorAll("button, a").forEach((el) => {
                const t = (el.textContent || "").trim().toLowerCase();
                if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
            });
        });
        await new Promise((r) => setTimeout(r, 800));

        // Gulir supaya lazy-load terpicu
        await page.evaluate(async () => {
            for (let i = 0; i < 8; i++) {
                window.scrollBy(0, window.innerHeight);
                await new Promise((r) => setTimeout(r, 400));
            }
            window.scrollTo(0, 0);
        });
        await new Promise((r) => setTimeout(r, 2000));

        const h = await page.evaluate(() => {
            const kartu = [...document.querySelectorAll("article, .news-card, [class*='card'], [class*='item']")]
                .filter((el) => el.querySelector("h1,h2,h3,h4,a[href*='/berita/']"));

            const hasil = [];

            for (const k of kartu) {
                const judul = (k.querySelector("h1,h2,h3,h4") || {}).innerText || "";
                if (!judul.trim()) continue;

                const img = k.querySelector("img");
                const adaWadah = !!k.querySelector("[class*='thumb'], [class*='img'], [class*='media'], picture");

                hasil.push({
                    judul: judul.trim().slice(0, 52),
                    adaImg: !!img,
                    src: img ? (img.getAttribute("src") || "").slice(0, 80) : "",
                    termuat: img ? (img.naturalWidth > 0 && img.naturalHeight > 0) : false,
                    lebar: img ? img.naturalWidth : 0,
                    lazy: img ? (img.getAttribute("loading") || "") : "",
                    adaWadah
                });
            }

            // Hitung img di seluruh halaman
            const semuaImg = [...document.querySelectorAll("img")];
            const rusak = semuaImg.filter((i) => i.naturalWidth === 0).map((i) => ({
                src: (i.getAttribute("src") || i.getAttribute("data-src") || "").slice(0, 90),
                alt: (i.getAttribute("alt") || "").slice(0, 40),
                loading: i.getAttribute("loading") || ""
            }));

            return {
                jumlahKartu: hasil.length,
                punyaImg: hasil.filter((x) => x.adaImg).length,
                termuat: hasil.filter((x) => x.termuat).length,
                tanpaImg: hasil.filter((x) => !x.adaImg).slice(0, 8),
                imgRusak: rusak.slice(0, 12),
                jumlahImgRusak: rusak.length,
                totalImg: semuaImg.length,
                contoh: hasil.slice(0, 6)
            };
        });

        console.log(`  kartu berita ditemukan : ${h.jumlahKartu}`);
        console.log(`  punya tag <img>        : ${h.punyaImg}`);
        console.log(`  gambar BENAR termuat   : ${h.termuat}  ${h.termuat === h.punyaImg ? "✅" : "❌"}`);
        console.log(`  total <img> di halaman : ${h.totalImg}, RUSAK: ${h.jumlahImgRusak}`);

        if (h.tanpaImg.length) {
            console.log(`\n  ── Kartu TANPA gambar ──`);
            h.tanpaImg.forEach((x) => console.log(`      "${x.judul}"  (wadah: ${x.adaWadah ? "ada" : "tidak"})`));
        }

        if (h.imgRusak.length) {
            console.log(`\n  ── Gambar RUSAK ──`);
            h.imgRusak.forEach((x) => console.log(`      ${x.src}\n         alt="${x.alt}" loading=${x.loading}`));
        }

        if (gagalMuat.length) {
            console.log(`\n  ── Permintaan gambar GAGAL ──`);
            [...new Map(gagalMuat.map((g) => [g.url, g])).values()].slice(0, 10)
                .forEach((g) => console.log(`      ${g.sebab}  ${g.url}`));
        }

        await page.close();
    }

    // ══ 2. HALAMAN ARTIKEL ══
    console.log(`\n\n  ═══ 2. HALAMAN ARTIKEL ═══\n`);

    const SLUG = [
        "ihsg-ditutup-naik-104-ada-crossing-jumbo-di-saham-vici-dooh-hingga-smma",
        "hari-pertama-kerja-wanita-di-cengkareng-gasak-uang-dan-iphone-11-milik-bos-apotek",
        "serbu-pre-order-iphone-18-pro-dan-iphone-18-pro-max-sudah-dibuka"
    ];

    for (const s of SLUG) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });

        const gagal = [];
        page.on("requestfailed", (req) => {
            if (/\.(jpg|jpeg|png|webp|gif|svg)/i.test(req.url())) {
                gagal.push({ url: req.url().slice(0, 80), sebab: req.failure()?.errorText || "?" });
            }
        });

        try {
            await page.goto(`${BASE}/berita/${s}`, { waitUntil: "networkidle2", timeout: 45000 });
            await new Promise((r) => setTimeout(r, 2500));

            await page.evaluate(async () => {
                for (let i = 0; i < 6; i++) {
                    window.scrollBy(0, window.innerHeight);
                    await new Promise((r) => setTimeout(r, 400));
                }
            });
            await new Promise((r) => setTimeout(r, 1500));

            const h = await page.evaluate(() => {
                const img = [...document.querySelectorAll("img")];
                return {
                    total: img.length,
                    termuat: img.filter((i) => i.naturalWidth > 0).length,
                    rusak: img.filter((i) => i.naturalWidth === 0).map((i) => ({
                        src: (i.getAttribute("src") || "").slice(0, 80),
                        alt: (i.getAttribute("alt") || "").slice(0, 40)
                    })).slice(0, 6)
                };
            });

            const tanda = h.rusak.length === 0 ? "✅" : "❌";
            console.log(`  ${tanda} ${s.slice(0, 46)}`);
            console.log(`      ${h.termuat}/${h.total} gambar termuat`);
            h.rusak.forEach((x) => console.log(`      RUSAK: ${x.src}`));
            gagal.slice(0, 4).forEach((g) => console.log(`      GAGAL: ${g.sebab}  ${g.url}`));
        } catch (e) {
            console.log(`  ❌ ${s.slice(0, 40)} -- ${e.message.slice(0, 50)}`);
        }

        await page.close();
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
