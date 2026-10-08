/*
  UKUR: apakah grid tingkatan benar-benar menumpuk 1 kolom di desktop?

  KECURIGAAN: #tvTierGrid tidak punya aturan CSS sama sekali (0 kemunculan
  di seluruh berkas CSS portal). Kalau benar, kartu tingkatan akan selalu
  menumpuk satu per satu -- di desktop pun. Di layar 1440px, 3 kartu
  menumpuk = 3x tinggi yang seharusnya.

  Yang diukur:
    - jumlah kolom nyata (dari posisi X kartu: kalau semua X sama = 1 kolom)
    - lebar & tinggi tiap kartu
    - lebar wadah
  Diukur di 1440px (desktop) dan 390px (mobile).
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
    });
    try {
        const page = await browser.newPage();

        await page.setRequestInterception(true);
        page.on("request", (r) => {
            const u = r.url();
            const jawab = (body) => r.respond({
                status: 200, contentType: "application/json",
                headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(body)
            });
            if (u.includes("/reseller/portal/overview")) {
                return jawab({
                    success: true,
                    user: { fullname: "Uji", email: "u@e.test", member_code: "M1", balance: 0, reseller_status: "approved", reseller_tier: { name: "Silver", discount_percent: 2, code: "silver" } },
                    metrics: { today: { count: 0, amount: 0 }, yesterday: { count: 0, amount: 0 }, this_month: { count: 0, amount: 0 }, last_month: { count: 0, amount: 0 }, daily_chart: [] },
                    security_indicator: { ip_whitelist_active: false, webhook_configured: false, two_factor_active: false }, news: []
                });
            }
            // TIGA tingkatan supaya bisa lihat apakah mereka sebaris atau menumpuk
            if (u.includes("/reseller/tiers")) {
                return jawab([
                    { code: "silver", name: "Silver", discount_percent: 2, description: "Potongan otomatis di seluruh katalog NexShop.", eligibility: { requirement: "Belum ada minimum transaksi bulanan." } },
                    { code: "gold", name: "Gold", discount_percent: 3.5, description: "Potongan otomatis di seluruh katalog NexShop.", eligibility: { requirement: "Rata-rata transaksi per bulan minimal Rp50.000.000." } },
                    { code: "platinum", name: "Platinum", discount_percent: 5, description: "Potongan otomatis di seluruh katalog NexShop.", eligibility: { requirement: "Rata-rata transaksi per bulan di atas Rp100.000.000." } }
                ]);
            }
            if (/\/reseller\/(portal\/)?/.test(u)) return jawab({ success: true, data: [] });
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

        // Buka tampilan tingkatan
        const ada = await page.evaluate(() => {
            if (typeof window.switchConsoleView !== "function") return false;
            window.switchConsoleView("tiers");
            return true;
        });
        if (!ada) { console.log("  GAGAL: switchConsoleView tidak ada"); process.exit(1); }
        await new Promise((r) => setTimeout(r, 3500));

        for (const ukuran of [{ w: 1440, h: 900, nama: "DESKTOP" }, { w: 390, h: 844, nama: "MOBILE" }]) {
            await page.setViewport({ width: ukuran.w, height: ukuran.h });
            await new Promise((r) => setTimeout(r, 1200));

            const hasil = await page.evaluate(() => {
                const grid = document.getElementById("tvTierGrid");
                if (!grid) return { ada: false };
                const gr = grid.getBoundingClientRect();
                const kartu = [...grid.querySelectorAll(".tv-portal-tier-card, .tv-section-card")].map((el) => {
                    const r = el.getBoundingClientRect();
                    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), kelas: el.className.slice(0, 60) };
                });
                const c = getComputedStyle(grid);
                return {
                    ada: true,
                    display: c.display,
                    kolomCss: c.gridTemplateColumns,
                    lebarWadah: Math.round(gr.width),
                    tinggiWadah: Math.round(gr.height),
                    kartu,
                    // Kolom nyata = jumlah nilai X yang berbeda
                    kolomNyata: new Set(kartu.map((k) => k.x)).size
                };
            });

            console.log("  ═══ " + ukuran.nama + " (" + ukuran.w + "px) ═══");
            if (!hasil.ada) { console.log("    #tvTierGrid TIDAK ADA di DOM"); continue; }
            console.log("    display          : " + hasil.display);
            console.log("    grid-template    : " + (hasil.kolomCss || "(tidak ada)"));
            console.log("    wadah            : " + hasil.lebarWadah + "x" + hasil.tinggiWadah + "px");
            console.log("    KOLOM NYATA      : " + hasil.kolomNyata + (hasil.kolomNyata === 1 ? "  ← MENUMPUK" : "  ← sebaris"));
            hasil.kartu.forEach((k, i) => console.log(`      kartu ${i + 1}: x=${k.x} y=${k.y} ${k.w}x${k.h}px  ${k.kelas}`));
            console.log("");
        }
    } finally {
        await browser.close();
    }
})();
