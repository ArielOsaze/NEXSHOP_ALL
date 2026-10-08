/*
  LIHAT: halaman portal mana yang benar-benar terbuka?
  ═══════════════════════════════════════════════════════════════════════

  Semua halaman melaporkan angka IDENTIK (7 kotak, 5 nilai jarak). Itu
  mencurigakan: kalau berpindah halaman berhasil, isinya harus berbeda.

  Kemungkinan:
    a. switchConsoleView berhasil tapi halamannya memang kosong (API gagal)
    b. switchConsoleView TIDAK berpindah, jadi yang terukur selalu Ringkasan
    c. Portal tidak pernah terbuka sama sekali

  Skrip ini menjawabnya: setelah berpindah, periksa mana bagian yang
  benar-benar TERLIHAT (bukan hidden) dan apa isinya.
*/

const http = require("http");
const fs = require("fs");
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "node_modules", "puppeteer-core"));

const FRONTEND = path.join(__dirname, "..", "nexshop-frontend");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

const OVERVIEW = {
    reseller: { fullname: "Alya Reseller", email: "alya@nexshop.test", tier: "silver", tier_label: "Silver", balance: 1250000, member_code: "M26001TEST" },
    stats: { today: { count: 12, amount: 845000 }, yesterday: { count: 9, amount: 620000 }, this_month: { count: 218, amount: 15400000 }, last_month: { count: 195, amount: 13200000 } },
    indicators: { ip_whitelist_active: true, webhook_configured: false, two_factor_available: true },
    products: [], orders: [], news: []
};

const PRODUK = Array.from({ length: 8 }, (_, i) => ({
    id: i + 1, name: ["Mobile Legends 86 Diamonds", "Free Fire 70 Diamonds", "PUBG Mobile 60 UC", "Genshin 60 Genesis", "Valorant 420 Points", "Honkai Star Rail 60", "Roblox 400 Robux", "Steam Wallet 60K"][i],
    category: ["Mobile Legends", "Free Fire", "PUBG Mobile", "Genshin Impact", "Valorant", "Honkai", "Roblox", "Steam"][i],
    price: [22000, 9500, 15000, 16000, 45000, 16000, 58000, 62000][i],
    base_price: [21000, 9000, 14000, 15000, 43000, 15000, 56000, 60000][i],
    stock: 999, active: true
}));

const TIER = { tiers: [
    { code: "silver", label: "Silver", discount_percent: 2, description: "Tingkat awal untuk reseller baru.", requirement: "Belum ada minimum transaksi bulanan.", current: true },
    { code: "gold", label: "Gold", discount_percent: 3.5, description: "Untuk reseller dengan transaksi rutin.", requirement: "Rata-rata transaksi per bulan minimal Rp50.000.000.", current: false },
    { code: "platinum", label: "Platinum", discount_percent: 5, description: "Untuk reseller volume besar.", requirement: "Rata-rata transaksi per bulan di atas Rp100.000.000.", current: false }
] };

function serve() {
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, "http://127.0.0.1");
        const j = (b, s = 200) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
        if (url.pathname === "/api/reseller/portal/overview") return j(OVERVIEW);
        if (url.pathname === "/api/reseller/portal/products") return j({ products: PRODUK, total_products: PRODUK.length });
                // Balasan HARUS ARRAY LANGSUNG. Kode di portal-reseller.html baris
        // 3760 membaca: const tiers = await res.json();
        //               if (!Array.isArray(tiers)) -> tampilkan "belum dikonfigurasi"
        // Jadi { tiers: [...] } TIDAK dikenali dan halaman selalu kosong.
        if (url.pathname === "/reseller/tiers" || url.pathname === "/api/reseller/tiers") return j([
            { code: "silver", label: "Silver", discount_percent: 2, description: "Tingkat awal untuk reseller baru.", eligibility: { requirement: "Belum ada minimum transaksi bulanan." } },
            { code: "gold", label: "Gold", discount_percent: 3.5, description: "Untuk reseller dengan transaksi rutin.", eligibility: { requirement: "Rata-rata transaksi per bulan minimal Rp50.000.000." } },
            { code: "platinum", label: "Platinum", discount_percent: 5, description: "Untuk reseller volume besar / mitra jangka panjang.", eligibility: { requirement: "Rata-rata transaksi per bulan di atas Rp100.000.000." } }
        ]);
        if (url.pathname === "/api/reseller/portal/tiers") return j(TIER);
        if (url.pathname.startsWith("/api/")) return j({});

        const clean = url.pathname === "/portal-reseller" ? "/portal-reseller.html" : url.pathname;
        const file = path.resolve(FRONTEND, `.${clean}`);
        if (!file.startsWith(FRONTEND) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end("not found"); }
        const ext = path.extname(file);
        const tipe = ext === ".html" ? "text/html" : ext === ".css" ? "text/css" : ext === ".js" ? "application/javascript" : "application/octet-stream";
        const headers = { "content-type": tipe };
        if (ext === ".html") headers["content-security-policy"] = "default-src 'self' data:; script-src 'self' 'unsafe-inline'; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; style-src-attr 'none'; img-src 'self' data:; connect-src 'self'; font-src 'self' data:; frame-src 'none'; object-src 'none'";
        res.writeHead(200, headers);
        res.end(fs.readFileSync(file));
    });
    return { server };
}

(async () => {
    const { server } = serve();
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });
        const error = [];
        page.on("pageerror", (e) => error.push(e.message.slice(0, 90)));
        page.on("console", (m) => { if (m.type() === "error") error.push("console: " + m.text().slice(0, 80)); });

        await page.goto(`http://127.0.0.1:${port}/portal-reseller`, { waitUntil: "domcontentloaded", timeout: 30000 });
        await page.evaluate(() => sessionStorage.setItem("nexshop-reseller-token", "fixture-portal-token"));
        await page.reload({ waitUntil: "networkidle0", timeout: 30000 });
        await new Promise((r) => setTimeout(r, 3000));

        console.log(`\n  ═══ APAKAH PORTAL TERBUKA? ═══`);
        const keadaan = await page.evaluate(() => {
            const ids = ["sectionAuth", "sectionDashboard"];
            const hasil = {};
            ids.forEach((id) => {
                const el = document.getElementById(id);
                if (!el) { hasil[id] = "TIDAK ADA"; return; }
                const cs = getComputedStyle(el);
                hasil[id] = `display=${cs.display} hidden=${el.hidden} terlihat=${cs.display !== "none" && !el.hidden}`;
            });
            return {
                ...hasil,
                adaSwitch: typeof window.switchConsoleView,
                // Semua "view-" yang ada
                views: Array.from(document.querySelectorAll("[id^='view-']")).map((el) => ({
                    id: el.id,
                    display: getComputedStyle(el).display,
                    hidden: el.hidden,
                    terlihat: getComputedStyle(el).display !== "none" && !el.hidden,
                    tinggi: Math.round(el.getBoundingClientRect().height),
                    teksAwal: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 50)
                }))
            };
        });

        console.log(`     sectionAuth    : ${keadaan.sectionAuth}`);
        console.log(`     sectionDashboard: ${keadaan.sectionDashboard}`);
        console.log(`     switchConsoleView: ${keadaan.adaSwitch}`);
        console.log(`\n     ── SEMUA BAGIAN view-* ──`);
        keadaan.views.forEach((v) => {
            console.log(`       ${v.terlihat ? "👁 " : "   "} #${v.id.padEnd(22)} display=${v.display.padEnd(6)} hidden=${String(v.hidden).padEnd(5)} tinggi=${String(v.tinggi).padStart(5)}px`);
            if (v.teksAwal) console.log(`          "${v.teksAwal}"`);
        });

        if (error.length) {
            console.log(`\n     ── ERROR ──`);
            [...new Set(error)].slice(0, 8).forEach((e) => console.log(`       • ${e}`));
        }

        // Coba pindah ke Produk & lihat apa yang berubah
        console.log(`\n  ═══ UJI PINDAH HALAMAN ═══`);
        for (const v of ["view-products", "view-tiers"]) {
            await page.evaluate((x) => { try { window.switchConsoleView(x); } catch (e) { window.__err = e.message; } }, v);
            await new Promise((r) => setTimeout(r, 1200));
            const setelah = await page.evaluate((x) => {
                const el = document.getElementById(x);
                const tampil = Array.from(document.querySelectorAll("[id^='view-']")).filter((e) => getComputedStyle(e).display !== "none" && !e.hidden).map((e) => e.id);
                return {
                    diminta: x,
                    display: el ? getComputedStyle(el).display : "TIDAK ADA",
                    hidden: el ? el.hidden : null,
                    tinggi: el ? Math.round(el.getBoundingClientRect().height) : 0,
                    yangTampil: tampil,
                    err: window.__err || null
                };
            }, v);
            console.log(`     minta ${v}: display=${setelah.display} hidden=${setelah.hidden} tinggi=${setelah.tinggi}px`);
            console.log(`        yang tampil: ${setelah.yangTampil.join(", ") || "(tidak ada)"}`);
            if (setelah.err) console.log(`        ERROR: ${setelah.err}`);
        }

        await page.screenshot({ path: "tmp/PORTAL-keadaan.png", fullPage: false });
        console.log(`\n     📸 tmp/PORTAL-keadaan.png`);
    } finally {
        await browser.close();
        server.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
