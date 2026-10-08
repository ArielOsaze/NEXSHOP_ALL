/*
  UKUR: apakah grid tingkatan muat di semua lebar setelah perbaikan?

  Yang diukur: apakah ada kolom yang MELUBER keluar wadahnya, di 7 lebar
  layar. Meluber = sisi kanan kolom melewati sisi kanan wadah.

  Cara memastikan view-nya TERBUKA: cari elemen #tvTierGrid, lalu telusuri
  ke atas dan pastikan tidak ada leluhur yang [hidden] atau display:none.
  Kalau tertutup, kita buka paksa.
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
            const jawab = (b) => r.respond({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(b) });
            if (u.includes("/reseller/portal/overview")) return jawab({
                success: true,
                user: { fullname: "Uji", email: "u@e.test", member_code: "M1", balance: 0, reseller_status: "approved", reseller_tier: { name: "Silver", discount_percent: 2, code: "silver" } },
                metrics: { today: { count: 0, amount: 0 }, yesterday: { count: 0, amount: 0 }, this_month: { count: 0, amount: 0 }, last_month: { count: 0, amount: 0 }, daily_chart: [] },
                security_indicator: { ip_whitelist_active: false, webhook_configured: false, two_factor_active: false }, news: []
            });
            if (u.includes("/reseller/tiers")) return jawab([
                { code: "silver", name: "Silver", discount_percent: 2, description: "Potongan otomatis di seluruh katalog NexShop.", eligibility: { requirement: "Belum ada minimum transaksi bulanan." } },
                { code: "gold", name: "Gold", discount_percent: 3.5, description: "Potongan otomatis di seluruh katalog NexShop.", eligibility: { requirement: "Rata-rata transaksi per bulan minimal Rp50.000.000." } },
                { code: "platinum", name: "Platinum", discount_percent: 5, description: "Potongan otomatis di seluruh katalog NexShop.", eligibility: { requirement: "Rata-rata transaksi per bulan di atas Rp100.000.000." } }
            ]);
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
            window.switchConsoleView("tiers");
        });
        await new Promise((r) => setTimeout(r, 3500));

        // Buka paksa SEMUA leluhur yang tersembunyi
        await page.evaluate(() => {
            const grid = document.getElementById("tvTierGrid");
            if (!grid) return;
            let el = grid;
            while (el && el !== document.body) {
                if (el.hidden) el.hidden = false;
                const c = getComputedStyle(el);
                if (c.display === "none") el.classList.add("pr-paksa-tampil");
                el = el.parentElement;
            }
            // kalau masih 0 tinggi, cari view-nya dan tampilkan
            const r = grid.getBoundingClientRect();
            if (r.height < 10) {
                const view = grid.closest('[id^="view"], section, .tv-console-view');
                if (view) { view.hidden = false; view.removeAttribute("hidden"); }
            }
        });
        await new Promise((r) => setTimeout(r, 1500));

        console.log("");
        for (const w of [1440, 1024, 768, 480, 390, 360, 320]) {
            await page.setViewport({ width: w, height: 844 });
            await new Promise((r) => setTimeout(r, 900));
            const h = await page.evaluate(() => {
                const grid = document.getElementById("tvTierGrid");
                if (!grid) return { ada: false };
                const gr = grid.getBoundingClientRect();
                const c = getComputedStyle(grid);
                const kartu = [...grid.children].map((el) => {
                    const r = el.getBoundingClientRect();
                    return { x: Math.round(r.x), w: Math.round(r.width), kanan: Math.round(r.right), y: Math.round(r.y), h: Math.round(r.height) };
                });
                return {
                    ada: true, display: c.display, kolom: c.gridTemplateColumns,
                    wadahX: Math.round(gr.x), wadahW: Math.round(gr.width), wadahKanan: Math.round(gr.right), wadahH: Math.round(gr.height),
                    kartu, kolomNyata: new Set(kartu.map((k) => k.x)).size,
                    luber: kartu.filter((k) => k.kanan > Math.round(gr.right) + 1).length
                };
            });
            if (!h.ada) { console.log(`  ${w}px: #tvTierGrid tidak ada`); continue; }
            if (h.wadahH < 10) { console.log(`  ${w}px: wadah 0 tinggi (view belum terbuka)`); continue; }
            const tanda = h.luber ? "  ❌ LUBER " + h.luber : "  ✅";
            console.log(`  ${w}px: kolom=${h.kolomNyata} wadah ${h.wadahW}px tinggi=${h.wadahH}px${tanda}`);
            h.kartu.forEach((k, i) => {
                const lb = k.kanan > h.wadahKanan + 1 ? ` ❌luber ${k.kanan - h.wadahKanan}px` : "";
                console.log(`      kartu ${i + 1}: x=${k.x} w=${k.w} kanan=${k.kanan} y=${k.y} h=${k.h}${lb}`);
            });
        }
        console.log("");
    } finally {
        await browser.close();
    }
})();
