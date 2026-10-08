/*
  CARI KOTAK YANG TIDAK PERLU -- isinya cuma teks statis
  ═══════════════════════════════════════════════════════════════════════

  KELUHAN: "kebanyakan maksa dimasukin ke card"

  CARA MENEMUKANNYA (diukur, bukan ditebak):

  Sebuah kotak TIDAK PERLU dibungkus kalau SEMUA ini benar:
    1. Isinya cuma teks -- TIDAK ada input, tombol, tautan, gambar
    2. Tidak punya fungsi interaktif apa pun
    3. Ada elemen INDUK yang juga kotak (jadi ini kotak di dalam kotak)

  Kotak seperti ini cuma menambah garis dan bayangan tanpa menambah arti.
  Isinya bisa ditampilkan sebagai teks biasa.

  Skrip ini juga mengukur JARAK TEGAK antar kotak bersaudara untuk
  menemukan jarak yang tidak seragam (keluhan "spacing jelek").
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
    ["view-tiers", "Tingkatan"],
    ["view-api", "Integrasi API"]
];

(async () => {
    const { server } = serve();
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    try {
        console.log(`\n  ════════════════════════════════════════════════════════════════════════`);
        console.log(`  KOTAK YANG TIDAK PERLU (isinya cuma teks, di dalam kotak lain)`);
        console.log(`  ════════════════════════════════════════════════════════════════════════`);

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
                const kotak = [];
                document.querySelectorAll("*").forEach((el) => {
                    const cs = getComputedStyle(el);
                    if (cs.display === "none" || cs.visibility === "hidden") return;
                    const rect = el.getBoundingClientRect();
                    if (rect.width < 100 || rect.height < 40) return;
                    if (rect.top > window.innerHeight * 3) return;

                    const latar = cs.backgroundColor;
                    const adaLatar = latar && latar !== "rgba(0, 0, 0, 0)" && latar !== "transparent";
                    const adaGaris = cs.borderTopWidth !== "0px" || cs.borderLeftWidth !== "0px";
                    const radius = parseFloat(cs.borderTopLeftRadius) || 0;
                    const adaBayangan = cs.boxShadow && cs.boxShadow !== "none";
                    if (!adaLatar || !(adaGaris || radius > 2 || adaBayangan)) return;

                    // Isinya interaktif?
                    const adaInteraktif = el.querySelector("input, textarea, select, button, a[href], img, video, svg[role=img]") !== null;
                    const punyaEventHandler = el.onclick !== null || el.getAttribute("onclick") ||
                        el.getAttribute("role") === "button" || cs.cursor === "pointer";

                    // Ada kotak INDUK?
                    let indukKotak = null;
                    let induk = el.parentElement;
                    while (induk) {
                        const ci = getComputedStyle(induk);
                        const ri = induk.getBoundingClientRect();
                        if (ri.width >= 100 && ri.height >= 40) {
                            const li = ci.backgroundColor;
                            const latarI = li && li !== "rgba(0, 0, 0, 0)" && li !== "transparent";
                            const garisI = ci.borderTopWidth !== "0px" || ci.borderLeftWidth !== "0px";
                            const radiusI = parseFloat(ci.borderTopLeftRadius) || 0;
                            const bayanganI = ci.boxShadow && ci.boxShadow !== "none";
                            if (latarI && (garisI || radiusI > 2 || bayanganI)) {
                                indukKotak = { kelas: (induk.className || "").toString().trim().split(/\s+/)[0].slice(0, 30), lebar: Math.round(ri.width) };
                                break;
                            }
                        }
                        induk = induk.parentElement;
                    }

                    kotak.push({
                        tag: el.tagName.toLowerCase(),
                        id: el.id || "",
                        kelas: (el.className || "").toString().trim().split(/\s+/).slice(0, 2).join(" ").slice(0, 40),
                        lebar: Math.round(rect.width), tinggi: Math.round(rect.height),
                        atas: Math.round(rect.top + window.scrollY),
                        radius: Math.round(radius),
                        adaGaris,
                        adaBayangan: !!adaBayangan,
                        adaInteraktif,
                        punyaEventHandler,
                        indukKotak,
                        teks: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60)
                    });
                });

                // Kotak yang TIDAK PERLU: teks saja + di dalam kotak lain
                const tidakPerlu = kotak.filter((k) => !k.adaInteraktif && !k.punyaEventHandler && k.indukKotak && k.teks.length > 20);

                // Jarak tegak antar kotak bersaudara (yang kiri-atasnya berdekatan)
                const jarakTegak = [];
                for (let i = 0; i < kotak.length; i++) {
                    for (let j = i + 1; j < kotak.length; j++) {
                        const a = kotak[i], b = kotak[j];
                        if (Math.abs(a.atas - b.atas) > 3) continue;
                        if (Math.abs(a.lebar - b.lebar) > 30) continue;
                        // Cari yang tepat di bawah a
                        const celah = b.atas - (a.atas + a.tinggi);
                        if (celah > 0 && celah < 80) jarakTegak.push({ celah, a: a.kelas, b: b.kelas });
                    }
                }
                const nilaiJarak = [...new Set(jarakTegak.map((x) => x.celah))].sort((x, y) => x - y);

                return { kotak, tidakPerlu, nilaiJarak, jumlahKotak: kotak.length };
            });

            console.log(`\n  ────────────────────────────────────────────────────────────────────`);
            console.log(`  ${nama.toUpperCase()}   (${r.jumlahKotak} kotak)`);
            console.log(`  ────────────────────────────────────────────────────────────────────`);
            console.log(`     kotak tanpa fungsi (cuma teks, di dalam kotak lain): ${r.tidakPerlu.length}  ${r.tidakPerlu.length > 0 ? "⚠️ BISA DIHAPUS" : "✅"}`);
            r.tidakPerlu.slice(0, 6).forEach((k) => {
                console.log(`       • ${k.lebar}x${k.tinggi} r${k.radius} <${k.tag}${k.id ? " id=" + k.id : ""} class="${k.kelas}">`);
                console.log(`         di dalam: ${k.indukKotak.kelas}`);
                console.log(`         isi: "${k.teks}"`);
            });
            console.log(`     jarak tegak: ${r.nilaiJarak.slice(0, 10).join(", ") || "(tidak ada)"}  ${r.nilaiJarak.length > 4 ? "⚠️ tidak seragam" : "✅"}`);

            await page.close();
        }
    } finally {
        await browser.close();
        server.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
