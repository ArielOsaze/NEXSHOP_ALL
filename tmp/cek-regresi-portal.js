/*
  CEK REGRESI: apakah perubahan CSS portal merusak halaman lain?
  ═══════════════════════════════════════════════════════════════════════

  MASALAH YANG DIJAWAB: dari 218 regtest, 17 gagal di 40 pertama. Tapi
  penyebabnya bermacam-macam (butuh env var QA_OUTPUT, menuntut pola regex
  nginx, butuh layanan luar). Yang penting BUKAN itu -- yang penting:
  APAKAH PERUBAHAN CSS-KU MERUSAK HALAMAN?

  Yang diubah: portal-reseller-arah-baru.css
    - kotak dihapus dari kartu yang isinya cuma teks
    - wadah deposit jadi satu kolom

  Jadi yang diperiksa di sini: SEMUA halaman portal, pada 3 ukuran layar,
  dengan data TERISI. Yang dicari:
    - error JavaScript
    - pelanggaran CSP
    - teks yang terpotong (isi lebih lebar dari kotak)
    - elemen yang keluar layar
    - halaman yang jadi kosong (tidak ada konten)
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
const MUTASI = { mutations: Array.from({ length: 6 }, (_, i) => ({ id: i + 1, type: i % 2 ? "credit" : "debit", amount: 50000 + i * 25000, description: ["Deposit QRIS", "Pembelian produk", "Bonus reseller", "Pembelian produk", "Refund", "Deposit Bank"][i], created_at: new Date(Date.now() - i * 86400000).toISOString() })), total: 6 };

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
        if (url.pathname === "/api/reseller/portal/mutations") return j(MUTASI);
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

const HALAMAN = [
    ["view-dashboard", "Ringkasan"], ["view-products", "Produk"], ["view-deposit", "Deposit"],
    ["view-mutations", "Mutasi"], ["view-transactions", "Transaksi"], ["view-tiers", "Tingkatan"],
    ["view-settings", "Pengaturan"], ["view-api", "Integrasi API"]
];
const UKURAN = [{ w: 1440, h: 900, n: "desktop" }, { w: 820, h: 900, n: "tablet" }, { w: 390, h: 844, n: "ponsel" }];

(async () => {
    const { server } = serve();
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    try {
        console.log(`\n  ════════════════════════════════════════════════════════════════════════`);
        console.log(`  CEK REGRESI — SEMUA HALAMAN PORTAL × 3 UKURAN LAYAR`);
        console.log(`  ════════════════════════════════════════════════════════════════════════\n`);

        let totalMasalah = 0;

        for (const uk of UKURAN) {
            console.log(`  ── ${uk.n.toUpperCase()} ${uk.w}x${uk.h} ──`);

            for (const [view, nama] of HALAMAN) {
                const page = await browser.newPage();
                await page.setViewport({ width: uk.w, height: uk.h });

                const errorJs = [];
                const errorCsp = [];
                page.on("pageerror", (e) => errorJs.push(e.message.slice(0, 80)));
                page.on("console", (m) => {
                    const t = m.text();
                    // Dikecualikan karena berasal dari FIXTURE, bukan dari kode:
                    //   - "Respons sesi reseller tidak valid": token fixture
                    //     memang ditolak server (tidak ada sesi sungguhan)
                    //   - challenges.cloudflare.com: CSP fixture tidak
                    //     mengizinkan Turnstile, dan itu memang disengaja
                    //     supaya pengujian tidak bergantung internet
                    const dariFixture = /Respons sesi reseller tidak valid|challenges\.cloudflare\.com|turnstile/i.test(t);
                    if (dariFixture) return;
                    if (m.type() === "error" && /Content Security Policy|Refused to/i.test(t)) errorCsp.push(t.slice(0, 90));
                    else if (m.type() === "error" && !/ERR_|Failed to load/i.test(t)) errorJs.push(t.slice(0, 80));
                });

                await page.goto(`http://127.0.0.1:${port}/portal-reseller`, { waitUntil: "domcontentloaded", timeout: 30000 });
                await page.evaluate(() => sessionStorage.setItem("nexshop-reseller-token", "fixture-portal-token"));
                await page.reload({ waitUntil: "networkidle0", timeout: 30000 });
                await new Promise((r) => setTimeout(r, 2000));
                await page.evaluate(() => { if (typeof window.showPortalDashboard === "function") window.showPortalDashboard(); });
                await new Promise((r) => setTimeout(r, 500));
                await page.evaluate((v) => { if (typeof window.switchConsoleView === "function") window.switchConsoleView(v); }, view);
                await new Promise((r) => setTimeout(r, 1200));

                const m = await page.evaluate((viewId) => {
                    // Ambil view YANG DIMINTA, bukan elemen pertama yang cocok.
                    // Sebelumnya `[id^='view-']:not([hidden])` mengambil elemen
                    // pertama saja -- dan hampir semua view tidak punya atribut
                    // `hidden` (disembunyikan lewat display), jadi yang terbaca
                    // selalu view yang salah dan dilaporkan "tidak tampil".
                    const v = document.getElementById(viewId);
                    const terlihat = v ? getComputedStyle(v).display !== "none" : false;

                    // Teks terpotong
                    let terpotong = 0;
                    document.querySelectorAll("*").forEach((el) => {
                        const cs = getComputedStyle(el);
                        if (cs.display === "none" || cs.visibility === "hidden") return;
                        if (el.children.length > 0) return;
                        if (el.scrollWidth > el.clientWidth + 3 && el.clientWidth > 20) terpotong++;
                    });

                    // Elemen keluar layar
                    let keluar = 0;
                    document.querySelectorAll("*").forEach((el) => {
                        const cs = getComputedStyle(el);
                        if (cs.display === "none" || cs.visibility === "hidden" || cs.position === "fixed") return;
                        const r = el.getBoundingClientRect();
                        if (r.width > 30 && r.height > 10 && r.right > window.innerWidth + 2 && r.left < window.innerWidth) keluar++;
                    });

                    return {
                        terlihat,
                        teks: (v ? v.textContent : "").replace(/\s+/g, " ").trim().length,
                        terpotong, keluar,
                        gulirMendatar: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2
                    };
                }, view);

                const masalah = [];
                if (!m.terlihat) masalah.push("halaman tidak tampil");
                if (m.teks < 50) masalah.push(`isi terlalu pendek (${m.teks} kar)`);
                if (m.terpotong > 0) masalah.push(`${m.terpotong} teks terpotong`);
                if (m.keluar > 0) masalah.push(`${m.keluar} elemen keluar layar`);
                if (m.gulirMendatar) masalah.push("gulir mendatar");
                if (errorJs.length) masalah.push(`${errorJs.length} error JS: ${errorJs[0]}`);
                if (errorCsp.length) masalah.push(`${errorCsp.length} CSP: ${errorCsp[0].slice(0, 70)}`);

                totalMasalah += masalah.length;
                const tanda = masalah.length === 0 ? "✅" : "❌";
                console.log(`     ${tanda} ${nama.padEnd(14)} ${masalah.length ? masalah.join(", ") : "bersih"}`);

                await page.close();
            }
            console.log("");
        }

        console.log(`  ═══ HASIL ═══`);
        console.log(`     total masalah: ${totalMasalah}  ${totalMasalah === 0 ? "✅ TIDAK ADA REGRESI" : "❌ ADA YANG PERLU DIPERIKSA"}`);
        console.log("");
    } finally {
        await browser.close();
        server.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
