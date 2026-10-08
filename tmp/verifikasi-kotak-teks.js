/*
  UKUR: apakah kotak teks sudah hilang & spacing jadi seragam?
  ═══════════════════════════════════════════════════════════════════════

  Membandingkan SEBELUM vs SESUDAH untuk kartu yang isinya cuma teks:
    - apakah latar/garis/radius masih ada?
    - apakah jarak antar elemen jadi lebih seragam?

  Diukur di SEMUA halaman portal, bukan cuma Deposit.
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

const HALAMAN = [
    ["view-dashboard", "Ringkasan"],
    ["view-products", "Produk"],
    ["view-deposit", "Deposit"],
    ["view-mutations", "Mutasi"],
    ["view-transactions", "Transaksi"],
    ["view-tiers", "Tingkatan"],
    ["view-settings", "Pengaturan"],
    ["view-api", "Integrasi API"]
];

(async () => {
    const { server } = serve();
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    try {
        console.log(`\n  ════════════════════════════════════════════════════════════════════════`);
        console.log(`  KARTU TEKS: APAKAH KOTAKNYA SUDAH HILANG?`);
        console.log(`  ════════════════════════════════════════════════════════════════════════`);
        console.log(`  ${"halaman".padEnd(14)} ${"kartu teks".padStart(11)} ${"masih kotak".padStart(12)} ${"sudah bersih".padStart(13)}`);
        console.log(`  ${"─".repeat(14)} ${"─".repeat(11)} ${"─".repeat(12)} ${"─".repeat(13)}`);

        let totalKotak = 0, totalBersih = 0;

        for (const [view, nama] of HALAMAN) {
            const page = await browser.newPage();
            await page.setViewport({ width: 1440, height: 900 });

            await page.goto(`http://127.0.0.1:${port}/portal-reseller`, { waitUntil: "domcontentloaded", timeout: 30000 });
            await page.evaluate(() => sessionStorage.setItem("nexshop-reseller-token", "fixture-portal-token"));
            await page.reload({ waitUntil: "networkidle0", timeout: 30000 });
            await new Promise((r) => setTimeout(r, 2500));
            await page.evaluate(() => { if (typeof window.showPortalDashboard === "function") window.showPortalDashboard(); });
            await new Promise((r) => setTimeout(r, 600));
            await page.evaluate((v) => { if (typeof window.switchConsoleView === "function") window.switchConsoleView(v); }, view);
            await new Promise((r) => setTimeout(r, 1500));

            const r = await page.evaluate(() => {
                // Kartu teks = .tv-section-card tanpa elemen interaktif
                const semua = Array.from(document.querySelectorAll(".tv-section-card"));
                const kartuTeks = semua.filter((k) => !k.querySelector("button, input, select, textarea, a[href]"));

                const hasil = kartuTeks.map((k) => {
                    const cs = getComputedStyle(k);
                    const rect = k.getBoundingClientRect();
                    if (rect.width === 0 || rect.height === 0) return null;   // tidak tampil
                    const judul = k.querySelector(".tv-section-title span");
                    const adaLatar = cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent";
                    const adaGaris = cs.borderTopWidth !== "0px";
                    const radius = parseFloat(cs.borderTopLeftRadius) || 0;
                    const masihKotak = adaLatar || adaGaris || radius > 2;
                    return {
                        judul: judul ? judul.textContent.trim() : "(tanpa judul)",
                        lebar: Math.round(rect.width), tinggi: Math.round(rect.height),
                        latar: cs.backgroundColor, garis: cs.borderTopWidth, radius: Math.round(radius),
                        padding: cs.padding, masihKotak
                    };
                }).filter(Boolean);

                return {
                    jumlah: hasil.length,
                    masihKotak: hasil.filter((h) => h.masihKotak).length,
                    detail: hasil
                };
            });

            totalKotak += r.masihKotak;
            totalBersih += r.jumlah - r.masihKotak;

            console.log(`  ${nama.padEnd(14)} ${String(r.jumlah).padStart(11)} ${String(r.masihKotak).padStart(12)} ${String(r.jumlah - r.masihKotak).padStart(13)}`);
            r.detail.forEach((d) => {
                const tanda = d.masihKotak ? "❌" : "✅";
                console.log(`     ${tanda} "${d.judul.slice(0, 34)}"  ${d.lebar}x${d.tinggi}  latar=${d.latar.slice(0, 18)} garis=${d.garis} r=${d.radius} pad=${d.padding}`);
            });

            await page.close();
        }

        console.log(`\n  ═══ HASIL ═══`);
        console.log(`     kartu teks yang MASIH berbentuk kotak : ${totalKotak}  ${totalKotak === 0 ? "✅ bersih" : "❌"}`);
        console.log(`     kartu teks yang kotaknya sudah hilang : ${totalBersih}`);
        console.log("");
    } finally {
        await browser.close();
        server.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
