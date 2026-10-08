/* Kontrak tata letak & tema portal berita.
 *
 * KENAPA TES INI ADA
 *   Pemeriksaan teks (sim16/sim17/sim90) hanya bisa memastikan string ada di
 *   berkas. Yang paling sering rusak di halaman berita justru hal yang cuma
 *   terlihat saat dirender:
 *     - teks yang saling menabrak,
 *     - kolom daftar yang kosong padahal penghitungnya menyebut ada artikel,
 *     - grafik yang tidak terisi karena gaya diblokir CSP,
 *     - tema yang ikut gelap sehingga teks cyan tidak terbaca,
 *     - rel yang dipasang `position: sticky` tapi tidak pernah menempel.
 *   Tes ini menjalankan portal di Chrome dan mengukur hal-hal itu.
 *
 * CARA KERJA
 *   Menyalakan server statis untuk nexshop-frontend dan backend tiruan yang
 *   menjawab /api/news/articles dengan bentuk respons yang SAMA seperti
 *   newsArticleController. Hanya permintaan BACA. Tidak ada order, tidak ada
 *   notifikasi, tidak ada penulisan ke database.
 *
 * Usage di VPS: node regtest/qa_news_portal_layout.js
 */
const fs = require("fs");
const path = require("path");
const http = require("http");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(fs.existsSync);
const FRONTEND = path.join(__dirname, "..", "nexshop-frontend");
const PORT = 4611;

let passed = 0;
let failed = 0;
function check(condition, label, detail = "") {
    console.log(`${condition ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
    if (condition) passed += 1;
    else failed += 1;
}

/* CSP yang sama dengan produksi. Kalau portal butuh gaya/aksi yang diblokir
   di sini, itu akan terlihat sebagai kegagalan — bukan lolos diam-diam. */
const CSP = [
    "default-src 'self'",
    "script-src 'self' https://cdnjs.cloudflare.com",
    "script-src-attr 'none'",
    "style-src-elem 'self' https://cdnjs.cloudflare.com 'unsafe-inline'",
    "style-src-attr 'none'",
    "font-src 'self' data: https://cdnjs.cloudflare.com",
    "img-src 'self' data:",
    "connect-src 'self' http://localhost:3000",
    "object-src 'none'"
].join("; ");

const CATEGORIES = ["Esports", "Gaming", "Xbox", "PlayStation", "PC", "Mobile", "Teknologi"];

/* Artikel uji sengaja mencakup kasus yang mudah merusak tata letak: judul
   sangat panjang tanpa spasi, tanpa gambar, excerpt panjang, view_count 0,
   dan satu artikel disematkan. */
function makeArticles(count) {
    return Array.from({ length: count }, (_, k) => {
        const i = k + 1;
        return {
            id: `qa-${i}`,
            slug: `artikel-qa-${i}`,
            title: i === 3
                ? "PengumumanTurnamenEsportsInternasionalDenganNamaSangatPanjangTanpaSpasiSamaSekali"
                : `Turnamen Esports Nasional Seri ${i} Resmi Dibuka`,
            excerpt: i === 2
                ? "Penyelenggara menyatakan bahwa babak kualifikasi akan berlangsung selama tiga pekan berturut-turut dengan format gugur ganda, diikuti babak playoff yang mempertemukan enam belas tim terbaik."
                : `Rangkaian pertandingan seri ke-${i} dimulai pekan ini dengan format gugur ganda.`,
            category: CATEGORIES[i % CATEGORIES.length],
            tags: ["esports"],
            author: "Redaksi NexShop",
            published_at: new Date(Date.now() - i * 3600 * 1000).toISOString(),
            updated_at: new Date(Date.now() - i * 3600 * 1000).toISOString(),
            image_url: null,
            image_alt: null,
            is_featured: i === 7,
            is_pinned: i === 1,
            view_count: 0,
            seo_title: null,
            seo_description: null,
            keywords: null,
            word_count: 400 + i * 30
        };
    });
}

const ARTICLES = makeArticles(20);

function startServers() {
    return new Promise((resolve) => {
        const api = http.createServer((req, res) => {
            const url = new URL(req.url, "http://localhost");
            if (!url.pathname.startsWith("/api/news/articles")) return res.writeHead(404).end("{}");

            const page = Math.max(1, parseInt(url.searchParams.get("page")) || 1);
            const limit = Math.min(24, Math.max(1, parseInt(url.searchParams.get("limit")) || 12));
            const category = (url.searchParams.get("category") || "").trim();
            const search = (url.searchParams.get("search") || "").trim().toLowerCase();

            let rows = ARTICLES.slice();
            if (category) rows = rows.filter((a) => a.category === category);
            if (search) {
                rows = rows.filter((a) =>
                    a.title.toLowerCase().includes(search) || (a.excerpt || "").toLowerCase().includes(search));
            }
            const total = rows.length;
            res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
            res.end(JSON.stringify({
                success: true,
                data: rows.slice((page - 1) * limit, (page - 1) * limit + limit),
                meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) }
            }));
        });

        const statics = http.createServer((req, res) => {
            let file = new URL(req.url, "http://localhost").pathname;
            if (file === "/" || file === "/berita") file = "/berita.html";
            if (/^\/berita\/[^/]+$/.test(file)) file = "/berita-artikel.html";
            const full = path.join(FRONTEND, file);
            if (!full.startsWith(FRONTEND) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
                return res.writeHead(404).end("not found");
            }
            const ext = path.extname(full);
            const types = {
                ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
                ".js": "text/javascript; charset=utf-8", ".webp": "image/webp",
                ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json"
            };
            const headers = { "Content-Type": types[ext] || "application/octet-stream" };
            if (ext === ".html") headers["Content-Security-Policy"] = CSP;
            res.writeHead(200, headers);
            res.end(fs.readFileSync(full));
        });

        api.listen(3000, () => statics.listen(PORT, () => resolve({ api, statics })));
    });
}

/* Banner cookie memang position:fixed dan menutupi isi bawah layar sampai
   pengunjung memilih — perilaku yang disengaja, bukan cacat portal. */
async function dismissConsent(page) {
    try {
        const handle = await page.$("[data-cookie-choice='essential']");
        if (!handle) return;
        const box = await handle.boundingBox();
        if (!box || !box.width || !box.height) return;
        await handle.click();
        await new Promise((r) => setTimeout(r, 250));
    } catch { /* tidak muncul / sudah tertutup */ }
}

/* Membaca dua elemen teks yang kotaknya saling menimpa. Ini yang paling
   sering lolos dari pemeriksaan berbasis teks. */
const OVERLAP_PROBE = `(() => {
    const visible = (el) => el && el.offsetParent !== null && el.getBoundingClientRect().height > 0;
    const nodes = [...document.querySelectorAll("h1,h2,h3,h4,.card-title,.hero-title,.nws-section__title,.nws-market__number,.nws-stat__value,.nws-popular__title,.nws-ticker__item")]
        .filter((el) => visible(el) && el.textContent.trim());
    const boxes = nodes.map((el) => {
        const r = el.getBoundingClientRect();
        return { text: el.textContent.trim().slice(0, 30), x: r.x, y: r.y, w: r.width, h: r.height, node: el };
    });
    const out = [];
    for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) {
            const a = boxes[i], b = boxes[j];
            /* Lewati pasangan yang salah satunya leluhur dari yang lain —
               teks di dalam kartu memang "menimpa" kartunya sendiri. */
            if (a.node.contains(b.node) || b.node.contains(a.node)) continue;
            const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
            const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
            if (ox > 6 && oy > 6) out.push(a.text + " x " + b.text + " (" + Math.round(ox) + "x" + Math.round(oy) + ")");
        }
    }
    return out.slice(0, 10);
})()`;

(async () => {
    if (!chrome) throw new Error("Chrome/Chromium tidak ditemukan");
    const servers = await startServers();
    const browser = await puppeteer.launch({
        headless: true,
        executablePath: chrome,
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });

    try {
        /* ── Tata letak & tema, desktop + ponsel ───────────────────────── */
        for (const viewport of [{ name: "desktop", width: 1440, height: 1000 }, { name: "ponsel", width: 390, height: 844 }]) {
            const page = await browser.newPage();
            await page.setViewport({ width: viewport.width, height: viewport.height });

            const consoleErrors = [];
            page.on("console", (m) => {
                const text = m.text();
                if (m.type() !== "error" && !/Content Security Policy/i.test(text)) return;
                if (/cookie/i.test(text)) return;
                consoleErrors.push(text.slice(0, 200));
            });
            page.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message.slice(0, 160)));

            /* Tema gelap tersimpan: portal berita harus TETAP terang. Nilai
               cyan tema gelap hanya 1,8:1 di atas kertas putih. */
            await page.evaluateOnNewDocument(() => {
                try {
                    localStorage.setItem("nexshop-public-theme", "dark");
                    document.cookie = "nexshop_user_theme=dark; Path=/";
                } catch { /* ignore */ }
            });

            await page.goto(`http://localhost:${PORT}/berita`, { waitUntil: "networkidle2", timeout: 60000 });
            await dismissConsent(page);
            await page.waitForFunction(() => document.querySelectorAll(".article-card").length > 0, { timeout: 20000 })
                .catch(() => {});
            await new Promise((r) => setTimeout(r, 500));

            const m = await page.evaluate(`(() => {
                const de = document.documentElement;
                const bars = [...document.querySelectorAll(".nws-chart__fill")];
                return {
                    theme: de.getAttribute("data-theme"),
                    darkClass: de.classList.contains("dark"),
                    bodyBg: getComputedStyle(document.body).backgroundColor,
                    loaderHidden: !document.getElementById("appLoader")?.classList.contains("is-visible"),
                    cards: document.querySelectorAll(".article-card").length,
                    heroTitle: document.querySelector(".hero-title")?.textContent.trim() || "",
                    heroPresent: !!document.querySelector(".nws-lead .hero-article"),
                    tickerItems: document.querySelectorAll(".nws-ticker__item").length,
                    catButtons: document.querySelectorAll("#catFilterWrap .cat-btn").length,
                    popularItems: document.querySelectorAll(".nws-popular__item").length,
                    marketItems: document.querySelectorAll(".nws-market__item").length,
                    marketSampleFlag: !!document.querySelector(".nws-market .nws-sample-flag"),
                    barHeights: bars.map((b) => Math.round(b.getBoundingClientRect().height)),
                    footerVisible: (() => { const f = document.querySelector(".nx-footer"); return !!f && f.getBoundingClientRect().height > 0; })(),
                    overflowX: de.scrollWidth - de.clientWidth
                };
            })()`);

            check(m.theme === "light", `[${viewport.name}] tema terang meski preferensi gelap tersimpan`, String(m.theme));
            check(m.darkClass === false, `[${viewport.name}] kelas .dark tidak dipasang`, String(m.darkClass));
            check(m.loaderHidden, `[${viewport.name}] loader layar penuh sudah hilang`);
            check(m.cards > 0, `[${viewport.name}] daftar artikel terisi`, `${m.cards} kartu`);
            check(m.heroPresent, `[${viewport.name}] paket utama tampil di halaman depan`);
            check(m.tickerItems > 0, `[${viewport.name}] ticker terisi berita nyata`, `${m.tickerItems} item`);
            check(m.catButtons >= 2, `[${viewport.name}] filter kategori terisi dari data`, `${m.catButtons} tombol`);
            check(m.popularItems > 0, `[${viewport.name}] rel terpopuler terisi`, `${m.popularItems} item`);
            check(m.footerVisible, `[${viewport.name}] footer bersama tetap tampil`);
            check(m.overflowX <= 1, `[${viewport.name}] tidak ada geser horizontal`, `${m.overflowX}px`);

            /* Grafik: tinggi batang harus berasal dari data. Kalau CSP
               memblokir gayanya, semua batang akan 0px dan pemeriksaan ini
               gagal — itu tujuannya. */
            const barsPositive = m.barHeights.length > 0 && m.barHeights.every((h) => h > 0);
            const barsVary = new Set(m.barHeights).size > 1;
            check(barsPositive, `[${viewport.name}] batang grafik punya tinggi`, m.barHeights.join(", "));
            check(barsVary, `[${viewport.name}] tinggi batang berbeda mengikuti data`, m.barHeights.join(", "));

            const overlaps = await page.evaluate(OVERLAP_PROBE);
            check(overlaps.length === 0, `[${viewport.name}] tidak ada teks yang bertabrakan`, overlaps.join(" | "));
            check(consoleErrors.length === 0, `[${viewport.name}] tidak ada error konsol/CSP`, consoleErrors.slice(0, 3).join(" | "));

            await page.close();
        }

        /* ── Perilaku: filter, paginasi, pencarian server ──────────────── */
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        const apiRequests = [];
        page.on("request", (req) => {
            if (req.url().includes("/api/news/articles")) apiRequests.push(req.url());
        });

        await page.goto(`http://localhost:${PORT}/berita`, { waitUntil: "networkidle2" });
        await dismissConsent(page);
        await page.waitForFunction(() => document.querySelectorAll(".article-card").length > 0, { timeout: 20000 })
            .catch(() => {});

        const front = await page.evaluate(() => ({
            cards: document.querySelectorAll(".article-card").length,
            hero: document.querySelector(".hero-title")?.textContent.trim() || "",
            firstCard: document.querySelector(".article-card .card-title")?.textContent.trim() || ""
        }));

        /* Berita utama tidak boleh muncul dua kali: sekali sebagai hero dan
           sekali lagi sebagai kartu di daftar. */
        check(front.hero !== "" && front.firstCard !== front.hero,
            "berita utama tidak diulang di daftar", `hero="${front.hero}" kartu pertama="${front.firstCard}"`);

        await page.click(".page-btn[aria-label='Halaman berikutnya']");
        await new Promise((r) => setTimeout(r, 1200));
        const paged = await page.evaluate(() => ({
            active: document.querySelector(".page-btn.active")?.textContent.trim(),
            cards: document.querySelectorAll(".article-card").length,
            heroPresent: !!document.querySelector(".nws-lead .hero-article")
        }));
        check(paged.active === "2", "panah berikutnya pindah ke halaman 2", String(paged.active));
        check(paged.cards > 0, "halaman 2 menampilkan daftar", `${paged.cards} kartu`);
        check(!paged.heroPresent, "paket utama dimatikan di halaman 2 (yang dibaca adalah daftar)");
        check(apiRequests.some((u) => /[?&]page=2(?:&|$)/.test(u)), "klik halaman memanggil API page=2");

        /* Filter kategori: penghitung dan jumlah kartu harus cocok. Sebelum
           diperbaiki, seluruh hasil filter tersedot ke paket utama sehingga
           penghitung menyebut 3 artikel tapi daftarnya kosong. */
        await page.click("#catFilterWrap .cat-btn:nth-child(3)");
        await new Promise((r) => setTimeout(r, 1200));
        const filtered = await page.evaluate(() => {
            const count = document.getElementById("totalCount")?.textContent || "";
            const digits = count.match(/\d+/);
            return {
                label: document.querySelector("#catFilterWrap .cat-btn.active")?.textContent.trim(),
                count: count,
                reported: digits ? Number(digits[0]) : 0,
                cards: document.querySelectorAll(".article-card").length,
                heroPresent: !!document.querySelector(".nws-lead .hero-article")
            };
        });
        check(filtered.cards > 0, "hasil filter tampil sebagai daftar", `${filtered.cards} kartu`);
        check(filtered.cards === filtered.reported,
            "jumlah kartu cocok dengan penghitung", `kartu ${filtered.cards} vs penghitung ${filtered.reported}`);
        check(!filtered.heroPresent, "paket utama dimatikan saat memfilter");

        /* Pencarian harus dijalankan SERVER. Menyaring di peramban hanya akan
           menelusuri satu halaman, sehingga artikel di halaman lain mustahil
           ditemukan. */
        const beforeSearch = apiRequests.length;
        await page.type("#nwsSearchInput", "Turnamen");
        await page.keyboard.press("Enter");
        await new Promise((r) => setTimeout(r, 1200));
        const searched = await page.evaluate(() => ({
            cards: document.querySelectorAll(".article-card").length,
            count: document.getElementById("totalCount")?.textContent || ""
        }));
        const searchRequested = apiRequests.slice(beforeSearch).some((u) => u.includes("search="));
        check(searchRequested, "pencarian dikirim ke server sebagai parameter search");
        check(searched.cards > 0, "hasil pencarian tampil", `${searched.cards} kartu`);
        check(/hasil untuk/i.test(searched.count), "penghitung menyebut hasil pencarian", searched.count);

        await page.close();

        /* ── Rel terpopuler benar-benar menempel ──────────────────────── */
        const stickyPage = await browser.newPage();
        await stickyPage.setViewport({ width: 1440, height: 900 });
        await stickyPage.goto(`http://localhost:${PORT}/berita`, { waitUntil: "networkidle2" });
        await dismissConsent(stickyPage);
        await stickyPage.waitForFunction(() => document.querySelectorAll(".article-card").length > 0, { timeout: 20000 })
            .catch(() => {});

        const beforeScroll = await stickyPage.evaluate(() => {
            const rail = document.querySelector(".nws-spotlight__rail");
            return { top: Math.round(rail.getBoundingClientRect().top), height: Math.round(rail.getBoundingClientRect().height) };
        });
        await stickyPage.evaluate(() => window.scrollTo(0, 1400));
        await new Promise((r) => setTimeout(r, 400));
        const afterScroll = await stickyPage.evaluate(() => {
            const r = document.querySelector(".nws-spotlight__rail").getBoundingClientRect();
            return { top: Math.round(r.top), bottom: Math.round(r.bottom), viewport: window.innerHeight };
        });

        /* Rel yang tingginya sama dengan kolom artikel (karena direntangkan
           grid) tidak punya ruang bergerak, sehingga sticky tampak tidak
           bekerja. Pemeriksaan ini menangkap persis kegagalan itu. */
        check(afterScroll.top < beforeScroll.top, "rel terpopuler bergerak saat digulir",
            `${beforeScroll.top} -> ${afterScroll.top}`);
        check(afterScroll.bottom > 0 && afterScroll.top < afterScroll.viewport,
            "rel terpopuler tetap terlihat setelah digulir", `top ${afterScroll.top}, viewport ${afterScroll.viewport}`);
        check(beforeScroll.height < 900, "tinggi rel tidak direntangkan setinggi kolom artikel", `${beforeScroll.height}px`);

        await stickyPage.close();

        /* ── Halaman artikel juga terang ──────────────────────────────── */
        const articlePage = await browser.newPage();
        await articlePage.setViewport({ width: 1440, height: 1000 });
        await articlePage.evaluateOnNewDocument(() => {
            try {
                localStorage.setItem("nexshop-public-theme", "dark");
                document.cookie = "nexshop_user_theme=dark; Path=/";
            } catch { /* ignore */ }
        });
        await articlePage.goto(`http://localhost:${PORT}/berita/artikel-qa-1`, { waitUntil: "networkidle2" });
        await new Promise((r) => setTimeout(r, 700));
        const article = await articlePage.evaluate(() => {
            const bg = getComputedStyle(document.body).backgroundColor;
            const parts = bg.match(/\d+/g);
            const lum = parts ? 0.2126 * +parts[0] + 0.7152 * +parts[1] + 0.0722 * +parts[2] : null;
            return { theme: document.documentElement.getAttribute("data-theme"), bg, lum: lum === null ? null : Math.round(lum) };
        });
        check(article.theme === "light", "halaman artikel juga terang", String(article.theme));
        check(article.lum !== null && article.lum > 200,
            "permukaan halaman artikel benar-benar terang", `${article.bg} (luminance ${article.lum})`);

        await articlePage.close();
    } finally {
        await browser.close();
        servers.api.close();
        servers.statics.close();
    }

    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
})().catch((error) => {
    console.error(error.stack || error);
    process.exit(1);
});
