/*
  AUDIT SEMUA HALAMAN PORTAL RESELLER -- KOTAK, JARAK, KERAPIAN
  ═══════════════════════════════════════════════════════════════════════

  KELUHAN PEMILIK TOKO:
    "di portal smua masi berantakan banget card card ga jelas spacing jelek
     card ga rapi kebanyakan maksa dimasukin ke card. ga rapi tolong banget
     dirapiin jangan terlalu dipaksa dibkin card smua"

  Jadi yang diukur bukan satu halaman, tapi SEMUA halaman portal:

    1. BERAPA BANYAK KOTAK di tiap halaman
       (kotak = punya latar + garis/radius/bayangan)

    2. KOTAK BERSARANG -- kotak di dalam kotak di dalam kotak.
       Ini yang bikin "kebanyakan maksa dimasukin ke card".

    3. JARAK ANTAR ELEMEN yang jelek:
       - terlalu rapat (< 4px) = menempel, terlihat sesak
       - terlalu jauh (> 48px di dalam satu kelompok) = terputus
       - jarak TIDAK SERAGAM di satu kelompok = terlihat berantakan

  CARA MASUK: memakai server fixture lokal, sama seperti
  regtest/qa_reseller_catalog_checkout_browser.js -- halaman asli dari repo,
  API dilayani fixture, token reseller dipasang di sessionStorage.
*/

const http = require("http");
const fs = require("fs");
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "node_modules", "puppeteer-core"));

const FRONTEND = path.join(__dirname, "..", "nexshop-frontend");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

// ── Data fixture: cukup untuk membuat semua bagian TERISI ──
const OVERVIEW = {
    reseller: { fullname: "Alya Reseller", email: "alya@nexshop.test", tier: "silver", tier_label: "Silver", balance: 1250000, member_code: "M26001TEST" },
    stats: {
        today: { count: 12, amount: 845000 },
        yesterday: { count: 9, amount: 620000 },
        this_month: { count: 218, amount: 15400000 },
        last_month: { count: 195, amount: 13200000 }
    },
    indicators: { ip_whitelist_active: true, webhook_configured: false, two_factor_available: true },
    products: [], orders: [], news: []
};

const PRODUK = Array.from({ length: 8 }, (_, i) => ({
    id: i + 1,
    name: ["Mobile Legends 86 Diamonds", "Free Fire 70 Diamonds", "PUBG Mobile 60 UC", "Genshin 60 Genesis",
        "Valorant 420 Points", "Honkai Star Rail 60", "Roblox 400 Robux", "Steam Wallet 60K"][i],
    category: ["Mobile Legends", "Free Fire", "PUBG Mobile", "Genshin Impact", "Valorant", "Honkai", "Roblox", "Steam"][i],
    price: [22000, 9500, 15000, 16000, 45000, 16000, 58000, 62000][i],
    base_price: [21000, 9000, 14000, 15000, 43000, 15000, 56000, 60000][i],
    stock: 999, active: true, image: null
}));

const TIER = {
    tiers: [
        { code: "silver", label: "Silver", discount_percent: 2, description: "Tingkat awal untuk reseller baru.", requirement: "Belum ada minimum transaksi bulanan.", current: true },
        { code: "gold", label: "Gold", discount_percent: 3.5, description: "Untuk reseller dengan transaksi rutin.", requirement: "Rata-rata transaksi per bulan minimal Rp50.000.000.", current: false },
        { code: "platinum", label: "Platinum", discount_percent: 5, description: "Untuk reseller volume besar / mitra jangka panjang.", requirement: "Rata-rata transaksi per bulan di atas Rp100.000.000.", current: false }
    ]
};

function serve() {
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, "http://127.0.0.1");
        const j = (body, status = 200) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };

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
        if (url.pathname === "/api/reseller/portal/mutations") return j({ mutations: [], total: 0 });
        if (url.pathname === "/api/reseller/portal/orders") return j({ orders: [], total: 0 });
        if (url.pathname === "/api/reseller/portal/deposits") return j({ deposits: [], total: 0 });
        if (url.pathname === "/api/reseller/portal/settings") return j({ settings: {} });
        if (url.pathname === "/api/reseller/portal/api-keys") return j({ keys: [] });
        if (url.pathname.startsWith("/api/")) return j({});

        const clean = url.pathname === "/portal-reseller" ? "/portal-reseller.html" : url.pathname;
        const file = path.resolve(FRONTEND, `.${clean}`);
        if (!file.startsWith(FRONTEND) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
            res.writeHead(404); return res.end("not found");
        }
        const ext = path.extname(file);
        const tipe = ext === ".html" ? "text/html" : ext === ".css" ? "text/css" : ext === ".js" ? "application/javascript" : "application/octet-stream";
        const headers = { "content-type": tipe };
        if (ext === ".html") {
            headers["content-security-policy"] = "default-src 'self' data:; script-src 'self' 'unsafe-inline'; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; style-src-attr 'none'; img-src 'self' data:; connect-src 'self'; font-src 'self' data:; frame-src 'none'; object-src 'none'";
        }
        res.writeHead(200, headers);
        res.end(fs.readFileSync(file));
    });
    return { server };
}

// ── Halaman portal (switchConsoleView memakai id seperti "view-products") ──
const HALAMAN = [
    ["view-dashboard", "Ringkasan"],
    ["view-products", "Produk"],
    ["view-deposit", "Deposit"],
    ["view-mutations", "Mutasi Saldo"],
    ["view-orders", "Transaksi"],
    ["view-tiers", "Tingkatan Reseller"],
    ["view-settings", "Pengaturan"],
    ["view-api", "Integrasi API"]
];

/** Ukur kotak, sarang, dan jarak di halaman yang sedang terbuka */
const UKUR = () => {
    const kotak = [];
    document.querySelectorAll("*").forEach((el) => {
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return;
        const r = el.getBoundingClientRect();
        if (r.width < 80 || r.height < 28) return;

        const latar = cs.backgroundColor;
        const adaLatar = latar && latar !== "rgba(0, 0, 0, 0)" && latar !== "transparent";
        const adaGaris = cs.borderTopWidth !== "0px" || cs.borderLeftWidth !== "0px";
        const radius = parseFloat(cs.borderTopLeftRadius) || 0;
        const adaBayangan = cs.boxShadow && cs.boxShadow !== "none";
        if (!adaLatar || !(adaGaris || radius > 2 || adaBayangan)) return;

        // Hitung kedalaman sarang: berapa kotak lain yang membungkusnya
        let kedalaman = 0;
        let induk = el.parentElement;
        while (induk) {
            const ci = getComputedStyle(induk);
            const ri = induk.getBoundingClientRect();
            if (ri.width >= 80 && ri.height >= 28) {
                const li = ci.backgroundColor;
                const latarI = li && li !== "rgba(0, 0, 0, 0)" && li !== "transparent";
                const garisI = ci.borderTopWidth !== "0px" || ci.borderLeftWidth !== "0px";
                const radiusI = parseFloat(ci.borderTopLeftRadius) || 0;
                const bayanganI = ci.boxShadow && ci.boxShadow !== "none";
                if (latarI && (garisI || radiusI > 2 || bayanganI)) kedalaman++;
            }
            induk = induk.parentElement;
        }

        kotak.push({
            tag: el.tagName.toLowerCase(),
            id: el.id || "",
            kelas: (el.className || "").toString().trim().split(/\s+/).slice(0, 2).join(" ").slice(0, 36),
            lebar: Math.round(r.width), tinggi: Math.round(r.height),
            kiri: Math.round(r.left), atas: Math.round(r.top + window.scrollY),
            kedalaman,
            radius: Math.round(radius),
            teks: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40)
        });
    });

    // Jarak antar kotak yang bersaudara (sesama tingkat & sejajar)
    const jarak = [];
    for (let i = 0; i < kotak.length; i++) {
        for (let k = i + 1; k < kotak.length; k++) {
            const a = kotak[i], b = kotak[k];
            if (a.kedalaman !== b.kedalaman) continue;
            // Bersebelahan mendatar (atas hampir sama, tidak tumpang tindih)
            const atasSama = Math.abs(a.atas - b.atas) < 6;
            if (atasSama) {
                const celah = b.kiri > a.kiri ? b.kiri - (a.kiri + a.lebar) : a.kiri - (b.kiri + b.lebar);
                if (celah >= 0 && celah < 200) jarak.push({ jenis: "mendatar", celah, a: a.kelas, b: b.kelas });
            }
            // Bersebelahan tegak (kiri hampir sama)
            const kiriSama = Math.abs(a.kiri - b.kiri) < 6;
            if (kiriSama) {
                const celah = b.atas > a.atas ? b.atas - (a.atas + a.tinggi) : a.atas - (b.atas + b.tinggi);
                if (celah >= 0 && celah < 200) jarak.push({ jenis: "tegak", celah, a: a.kelas, b: b.kelas });
            }
        }
    }

    return {
        kotak,
        jarak,
        jumlahKotak: kotak.length,
        bersarang: kotak.filter((k) => k.kedalaman >= 3).length,
        tinggiHalaman: document.documentElement.scrollHeight,
        gulirMendatar: document.documentElement.scrollWidth > document.documentElement.clientWidth
    };
};

(async () => {
    if (!CHROME) { console.log("  ❌ Chrome tidak ditemukan"); process.exit(1); }
    const { server } = serve();
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;

    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    try {
        console.log(`\n  ══════════════════════════════════════════════════════════════════════════`);
        console.log(`  AUDIT SEMUA HALAMAN PORTAL RESELLER (1440x900)`);
        console.log(`  ══════════════════════════════════════════════════════════════════════════`);

        const ringkasan = [];

        for (const [view, nama] of HALAMAN) {
            const page = await browser.newPage();
            await page.setViewport({ width: 1440, height: 900 });

            await page.goto(`http://127.0.0.1:${port}/portal-reseller`, { waitUntil: "domcontentloaded", timeout: 30000 });
            await page.evaluate(() => sessionStorage.setItem("nexshop-reseller-token", "fixture-portal-token"));
            await page.reload({ waitUntil: "networkidle0", timeout: 30000 });
            await new Promise((r) => setTimeout(r, 2500));

            // MASUK DASHBOARD TANPA TOKEN.
            //
            // Token fixture ditolak server (pesan: "Respons sesi reseller
            // tidak valid"), jadi portal tetap di halaman login dan yang
            // terukur selalu halaman login -- itulah sebabnya semua halaman
            // melaporkan angka IDENTIK.
            //
            // portal-reseller.html menyediakan showPortalDashboard() yang
            // melakukan persis apa yang terjadi setelah login berhasil:
            // sembunyikan #sectionAuth, tampilkan #sectionDashboard.
            // Memanggilnya = masuk dashboard tanpa perlu token.
            await page.evaluate(() => {
                if (typeof window.showPortalDashboard === "function") window.showPortalDashboard();
            });
            await new Promise((r) => setTimeout(r, 800));

            // Pindah ke halaman yang dituju
            const berhasil = await page.evaluate((v) => {
                if (typeof window.switchConsoleView !== "function") return false;
                window.switchConsoleView(v);
                return true;
            }, view);
            await new Promise((r) => setTimeout(r, 1500));

            // Pastikan memang sudah di dashboard, bukan di login
            const diDashboard = await page.evaluate(() => {
                const d = document.getElementById("sectionDashboard");
                return d ? getComputedStyle(d).display !== "none" : false;
            });

            if (!berhasil) {
                console.log(`\n  ── ${nama}: switchConsoleView tidak ada`);
                await page.close();
                continue;
            }

            if (!diDashboard) {
                console.log(`
  ── ${nama}: GAGAL masuk dashboard (masih di halaman login)`);
                await page.close();
                continue;
            }

            const m = await page.evaluate(UKUR);

            // Analisis jarak
            const rapat = m.jarak.filter((j) => j.celah < 4);
            const jauh = m.jarak.filter((j) => j.celah > 48);
            const nilaiJarak = m.jarak.map((j) => j.celah);
            const unikJarak = [...new Set(nilaiJarak)].sort((a, b) => a - b);

            console.log(`\n  ──────────────────────────────────────────────────────────────────────`);
            console.log(`  ${nama.toUpperCase()}   (tinggi ${m.tinggiHalaman}px)`);
            console.log(`  ──────────────────────────────────────────────────────────────────────`);
            console.log(`     kotak          : ${m.jumlahKotak}`);
            console.log(`     kotak bersarang: ${m.bersarang}  ${m.bersarang > 0 ? "⚠️" : "✅"}`);
            console.log(`     gulir mendatar : ${m.gulirMendatar ? "❌ YA" : "✅ tidak"}`);
            console.log(`     jarak < 4px    : ${rapat.length}  ${rapat.length > 0 ? "⚠️ terlalu rapat" : "✅"}`);
            console.log(`     jarak > 48px   : ${jauh.length}`);
            console.log(`     nilai jarak    : ${unikJarak.slice(0, 12).join(", ")}${unikJarak.length > 12 ? " ..." : ""}`);
            console.log(`     jumlah jarak beda: ${unikJarak.length}  ${unikJarak.length > 6 ? "⚠️ tidak seragam" : "✅ cukup seragam"}`);

            if (m.bersarang > 0) {
                console.log(`\n     KOTAK BERSARANG ≥3 tingkat:`);
                m.kotak.filter((k) => k.kedalaman >= 3).slice(0, 6).forEach((k) => {
                    console.log(`       ${"  ".repeat(Math.min(k.kedalaman - 2, 3))}[${k.kedalaman}] ${k.lebar}x${k.tinggi} <${k.tag}${k.id ? " id=" + k.id : ""} class="${k.kelas}">`);
                    if (k.teks) console.log(`       ${"  ".repeat(Math.min(k.kedalaman - 2, 3))}     "${k.teks}"`);
                });
            }

            if (rapat.length) {
                console.log(`\n     JARAK TERLALU RAPAT:`);
                rapat.slice(0, 5).forEach((j) => console.log(`       ${j.celah}px  ${j.a}  <->  ${j.b}`));
            }

            ringkasan.push({ nama, kotak: m.jumlahKotak, bersarang: m.bersarang, rapat: rapat.length, jarakBeda: unikJarak.length, gulir: m.gulirMendatar });
            await page.close();
        }

        console.log(`\n  ══════════════════════════════════════════════════════════════════════════`);
        console.log(`  RINGKASAN`);
        console.log(`  ══════════════════════════════════════════════════════════════════════════`);
        console.log(`  ${"halaman".padEnd(20)} ${"kotak".padStart(6)} ${"sarang".padStart(7)} ${"rapat".padStart(6)} ${"jarakBeda".padStart(10)}`);
        ringkasan.forEach((r) => {
            console.log(`  ${r.nama.padEnd(20)} ${String(r.kotak).padStart(6)} ${String(r.bersarang).padStart(7)} ${String(r.rapat).padStart(6)} ${String(r.jarakBeda).padStart(10)}`);
        });
        console.log("");
    } finally {
        await browser.close();
        server.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
