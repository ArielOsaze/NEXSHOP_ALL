"use strict";

/*
  sim110 -- KONTRAS PORTAL TEMA GELAP

  DIUBAH dari versi lama yang menuntut POLA CSS tertentu:
    html.dark .rs-portal-page .tv-sidebar-brand { background: var(--portal-surface) !important }
  Pola itu berasal dari desain portal lama yang sudah DIGANTI TOTAL
  (permintaan pemilik toko: "rombak total, hapus design lama"). Jadi regtest
  itu gagal walau tampilannya justru sudah benar.

  Yang diuji sekarang: KENYATAANNYA, bukan pola CSS-nya. Kita buka portal
  sungguhan di browser, hitung warna yang BENAR-BENAR diterapkan pada
  elemen-elemen kunci, lalu pastikan tidak ada yang putih/terang.

  Kenapa lebih baik:
    - tidak bergantung nama token/berkas CSS tertentu
    - menguji hasil akhir (yang dilihat user), bukan cara mencapainya
    - tetap menangkap bug aslinya: elemen putih di portal gelap

  Butuh browser. Kalau Chrome tidak ada, uji dilewati dengan pesan jelas
  (bukan gagal palsu).
*/

const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");

const CHROME = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium"
].find((p) => fs.existsSync(p));

if (!CHROME) {
    console.log("sim110_portal_dark_contrast: DILEWATI (Chrome tidak ditemukan)");
    process.exit(0);
}

const puppeteer = require(path.join(root, "node_modules", "puppeteer-core"));

// Elemen kunci yang TIDAK BOLEH terang di portal gelap.
const TARGET = [
    [".tv-sidebar-brand", "brand header sidebar"],
    [".tv-sidebar", "sidebar"],
    [".tv-portal-topbar", "topbar"],
    [".tv-card-widget", "kartu widget"],
    [".tv-product-card-item", "kartu produk"],
    [".tv-chart-container", "wadah grafik"],
    [".tv-section-card", "kartu bagian"],
    [".tv-auth-card", "kartu auth"]
];

const terang = (rgb) => {
    const m = String(rgb).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m) return false;
    const a = m[4] === undefined ? 1 : Number(m[4]);
    if (a < 0.5) return false; // transparan = bukan "terang"
    const lum = 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
    return lum > 150;
};

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
    });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

        // Masuk portal dengan sesi reseller palsu supaya dashboard tampil.
        await page.setRequestInterception(true);
        page.on("request", (r) => {
            const u = r.url();
            const jawab = (body) => r.respond({
                status: 200,
                contentType: "application/json",
                headers: { "Access-Control-Allow-Origin": "*" },
                body: JSON.stringify(body)
            });
            if (u.includes("/reseller/portal/overview")) {
                return jawab({
                    success: true,
                    user: { fullname: "Uji", email: "u@e.test", member_code: "M1", balance: 0, reseller_status: "approved", reseller_tier: { name: "Silver", discount_percent: 2, code: "SILVER" } },
                    metrics: { today: { count: 0, amount: 0 }, yesterday: { count: 0, amount: 0 }, this_month: { count: 0, amount: 0 }, last_month: { count: 0, amount: 0 }, daily_chart: [] },
                    security_indicator: { ip_whitelist_active: false, webhook_configured: false, two_factor_active: false },
                    news: []
                });
            }
            if (/\/reseller\/portal\//.test(u)) return jawab({ success: true, data: [] });
            r.continue();
        });

        await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "domcontentloaded", timeout: 60000 });
        await page.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 25000 });
        await new Promise((r) => setTimeout(r, 2500));
        await page.evaluate(() => {
            sessionStorage.setItem("nexshop-reseller-token", "uji");
            sessionStorage.setItem("nexshop-reseller-user", JSON.stringify({ fullname: "Uji" }));
            window.prSembunyi(document.getElementById("sectionAuth"));
            window.prTampil(document.getElementById("sectionDashboard"), "flex");
        });
        await new Promise((r) => setTimeout(r, 3000));

        const hasil = await page.evaluate((daftar) => {
            const keluar = [];
            daftar.forEach(([sel, label]) => {
                document.querySelectorAll(sel).forEach((el, i) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 20 || r.height < 12) return;
                    const c = getComputedStyle(el);
                    if (c.display === "none" || c.visibility === "hidden") return;
                    keluar.push({ sel, label: label + (i ? " #" + (i + 1) : ""), bg: c.backgroundColor, w: Math.round(r.width), h: Math.round(r.height) });
                });
            });
            return {
                elemen: keluar,
                tema: document.documentElement.getAttribute("data-theme"),
                adaDark: document.documentElement.classList.contains("dark")
            };
        }, TARGET);

        const bermasalah = hasil.elemen.filter((e) => terang(e.bg));
        const diperiksa = hasil.elemen.length;

        if (bermasalah.length) {
            console.log("sim110_portal_dark_contrast: GAGAL");
            console.log("  tema=" + hasil.tema + " adaDark=" + hasil.adaDark + " diperiksa=" + diperiksa);
            bermasalah.forEach((e) => console.log(`  TERANG: ${e.label} (${e.sel}) ${e.w}x${e.h} bg=${e.bg}`));
            process.exit(1);
        }

        if (!diperiksa) {
            console.log("sim110_portal_dark_contrast: GAGAL -- tidak ada elemen yang bisa diperiksa (halaman mungkin tidak termuat)");
            process.exit(1);
        }

        console.log(`sim110_portal_dark_contrast: passed (${diperiksa} elemen diperiksa, 0 terang, tema=${hasil.tema})`);
    } finally {
        await browser.close();
    }
})();
