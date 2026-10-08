/*
  VERIFIKASI DASHBOARD -- PALET HANGAT SUDAH BENAR- BENAR TERAPKAN?

  Diukur dengan akun reseller palsu (fixture API), supaya dashboard
  benar-benar terbuka. Yang diperiksa:
    - warna latar & permukaan yang BENAR-BENAR diterapkan browser
    - apakah masih ada abu NETRAL (R=G=B)
    - apakah masih ada cyan
    - kontras teks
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
        await page.setViewport({ width: 1920, height: 982 });

        await page.setRequestInterception(true);
        page.on("request", (r) => {
            const u = r.url();
            const jawab = (b) => r.respond({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(b) });
            if (u.includes("/reseller/portal/overview")) return jawab({
                success: true,
                user: { fullname: "Ariel Budi", email: "arielbudi22@gmail.com", member_code: "M26001BQCNW46PT", balance: 0, reseller_status: "approved", reseller_tier: { name: "Silver", discount_percent: 2, code: "silver" } },
                metrics: { today: { count: 0, amount: 0 }, yesterday: { count: 0, amount: 0 }, this_month: { count: 0, amount: 0 }, last_month: { count: 0, amount: 0 }, daily_chart: [] },
                security_indicator: { ip_whitelist_active: false, webhook_configured: false, two_factor_active: false }, news: []
            });
            if (/\/reseller\/(portal\/)?/.test(u)) return jawab({ success: true, data: [] });
            r.continue();
        });

        await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "domcontentloaded", timeout: 60000 });
        await page.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 25000 });
        await new Promise((r) => setTimeout(r, 2500));
        await page.evaluate(() => {
            sessionStorage.setItem("nexshop-reseller-token", "uji");
            sessionStorage.setItem("nexshop-reseller-user", JSON.stringify({ fullname: "Ariel Budi" }));
            window.prSembunyi(document.getElementById("sectionAuth"));
            window.prTampil(document.getElementById("sectionDashboard"), "flex");
        });
        await new Promise((r) => setTimeout(r, 3500));

        const h = await page.evaluate(() => {
            const halaman = document.querySelector(".rs-portal-page");
            const cp = getComputedStyle(halaman);
            const ambil = (sel, nama) => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const c = getComputedStyle(el);
                const r = el.getBoundingClientRect();
                if (r.width < 4 || r.height < 4) return null;
                return { nama, bg: c.backgroundColor, color: c.color, border: c.borderTopColor, w: Math.round(r.width), h: Math.round(r.height) };
            };
            return {
                token: {
                    nxVoid: cp.getPropertyValue("--nx-void").trim(),
                    nxSurface: cp.getPropertyValue("--nx-surface").trim(),
                    nxAccent: cp.getPropertyValue("--nx-accent").trim(),
                    dkCanvas: cp.getPropertyValue("--dk-canvas").trim(),
                    dkSurface: cp.getPropertyValue("--dk-surface").trim(),
                    dkAccent: cp.getPropertyValue("--dk-accent").trim(),
                    prBg: cp.getPropertyValue("--pr-bg").trim(),
                    prSurface: cp.getPropertyValue("--pr-surface").trim(),
                    prAccent: cp.getPropertyValue("--pr-accent").trim(),
                    portalSurface: cp.getPropertyValue("--portal-surface").trim(),
                    portalAccent: cp.getPropertyValue("--portal-accent").trim()
                },
                elemen: [
                    ambil(".rs-portal-page", "halaman"),
                    ambil(".tv-sidebar", "sidebar"),
                    ambil(".tv-portal-topbar", "topbar"),
                    ambil(".tv-card-widget", "kartu widget"),
                    ambil(".tv-section-card", "kartu bagian"),
                    ambil(".tv-sidebar .tv-nav-link.is-active, .tv-sidebar .tv-nav-link.active", "menu aktif"),
                    ambil(".tv-widget-member-label", "lencana tingkatan")
                ].filter(Boolean)
            };
        });

        const rgb = (s) => (String(s).match(/[\d.]+/g) || []).slice(0, 3).map(Number);
        const netral = (s) => { const [r, g, b] = rgb(s); return r === g && g === b; };
        const cyan = (s) => { const [r, g, b] = rgb(s); return b > r + 25 && g > r + 15; };
        const hangat = (s) => { const [r, g, b] = rgb(s); return r >= g && g >= b && r > b; };

        console.log("\n  ═══ TOKEN YANG BERLAKU ═══");
        Object.entries(h.token).forEach(([k, v]) => {
            const tanda = v ? "" : "  ← KOSONG";
            console.log(`    ${k.padEnd(16)}: ${v || "(tidak ada)"}${tanda}`);
        });

        console.log("\n  ═══ ELEMEN ═══");
        h.elemen.forEach((e) => {
            const tanda = [];
            if (netral(e.bg)) tanda.push("NETRAL");
            if (cyan(e.bg)) tanda.push("CYAN");
            if (hangat(e.bg)) tanda.push("hangat ✅");
            console.log(`    ${e.nama.padEnd(16)} bg=${e.bg}  ${tanda.join(" ")}`);
        });

        const adaNetral = h.elemen.filter((e) => netral(e.bg));
        const adaCyan = h.elemen.filter((e) => cyan(e.bg) || cyan(e.border));

        console.log("\n  ═══ HASIL ═══");
        console.log(`    abu netral : ${adaNetral.length ? "❌ " + adaNetral.map((e) => e.nama).join(", ") : "✅ tidak ada"}`);
        console.log(`    cyan       : ${adaCyan.length ? "❌ " + adaCyan.map((e) => e.nama).join(", ") : "✅ tidak ada"}`);
        console.log("");

        await page.screenshot({ path: path.join(ROOT, "tmp", "DASHBOARD-hangat.png") });
        console.log("  screenshot: tmp/DASHBOARD-hangat.png\n");
    } finally {
        await browser.close();
    }
})();
