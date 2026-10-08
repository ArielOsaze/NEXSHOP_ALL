/* Launcher flow contract.
 * The home page must be a service launcher; choosing a service must open its
 * own shareable page, and searching must still show providers.
 * Usage on VPS: node regtest/qa_marketplace_launcher_flow.js
 */
const fs = require("fs");
const path = require("path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(fs.existsSync);
const BASE = "https://nexshop.cloud/marketplace";
let passed = 0, failed = 0;
const check = (ok, label, detail = "") => {
    console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
    ok ? passed++ : failed++;
};

(async () => {
    if (!chrome) throw new Error("Chrome/Chromium tidak ditemukan di VPS");
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000 });
    const cspErrors = [];
    page.on("console", m => { if (m.text().includes("Content Security Policy")) cspErrors.push(m.text().slice(0, 120)); });

    try {
        // ---- 1. home page is a launcher ----
        await page.goto(BASE, { waitUntil: "networkidle2", timeout: 90000 });
        await page.waitForSelector(".cat-btn", { timeout: 30000 });
        await new Promise(r => setTimeout(r, 900));

        const home = await page.evaluate(() => {
            const grid = document.querySelector("#marketGrid");
            const section = document.querySelector("#mktServicesSection");
            const gridVisible = grid ? getComputedStyle(grid).display !== "none" && grid.getBoundingClientRect().height > 0 : false;
            const sectionVisible = section ? getComputedStyle(section).display !== "none" : false;
            const visible = el => {
                const s = getComputedStyle(el);
                return s.display !== "none" && s.visibility !== "hidden" && el.getBoundingClientRect().height > 0;
            };
            const chips = [...document.querySelectorAll(".cat-btn")].filter(visible).map(b => ({
                label: b.querySelector(".cat-btn-label")?.textContent.trim() || "",
                value: b.dataset.cat || "",
                height: Math.round(b.getBoundingClientRect().height)
            }));
            return {
                launcherClass: document.documentElement.classList.contains("mkt-launcher"),
                gridVisible,
                sectionVisible,
                providerCards: document.querySelectorAll(".market-card").length,
                chips,
                hasCount: !!document.querySelector(".cat-btn-count"),
                activeChips: [...document.querySelectorAll(".cat-btn.active")].filter(el => {
                    const s = getComputedStyle(el);
                    return s.display !== "none" && s.visibility !== "hidden" && el.getBoundingClientRect().height > 0;
                }).length
            };
        });

        check(home.launcherClass, "beranda: mode launcher aktif");
        check(!home.gridVisible, "beranda: grid provider tidak ditampilkan", `section=${home.sectionVisible}`);
        check(home.providerCards === 0, "beranda: nol kartu provider di DOM tampil", String(home.providerCards));
        check(home.chips.length >= 5, "beranda: ubin layanan tampil", `${home.chips.length} ubin`);

        // Di launcher tidak boleh ada ubin yang terlihat "sudah dipilih".
        check(home.activeChips === 0, "beranda: tidak ada ubin terlihat yang tampak terpilih", String(home.activeChips));
        // "Semua Layanan" tidak berguna di launcher dan disembunyikan.
        check(!home.chips.some(c => c.value === ""), "beranda: ubin 'Semua Layanan' tidak terlihat", home.chips.map(c => c.label).join(", "));

        const smallest = home.chips.reduce((min, c) => Math.min(min, c.height), Infinity);
        check(smallest >= 44, "beranda: ubin layanan >= 44px", `${smallest}px`);

        // ---- 2. choosing a service opens its own page ----
        const target = home.chips.find(c => c.value) || home.chips[1];
        check(!!target && !!target.value, "beranda: ada layanan dengan nilai", target ? target.label : "none");

        const slug = target.value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
            .trim().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
        await page.goto(`${BASE}/${slug}`, { waitUntil: "networkidle2", timeout: 90000 });
        await new Promise(r => setTimeout(r, 1200));

        const detail = await page.evaluate(() => ({
            path: location.pathname,
            launcherClass: document.documentElement.classList.contains("mkt-launcher"),
            gridCards: document.querySelectorAll(".market-card").length,
            activeChip: document.querySelector(".cat-btn.active .cat-btn-label")?.textContent.trim() || "",
            title: document.querySelector("#mktServicesTitle")?.textContent.trim() || "",
            statusHidden: document.getElementById("mktRouteStatus")?.classList.contains("hidden"),
            routeStatus: document.documentElement.dataset.nexshopRoute || ""
        }));

        check(detail.path === `/marketplace/${slug}`, "halaman layanan punya URL sendiri", detail.path);
        check(!detail.launcherClass, "halaman layanan: mode launcher mati");
        check(detail.gridCards > 0, "halaman layanan: provider tampil", String(detail.gridCards));
        check(detail.activeChip === target.label, "halaman layanan: ubin aktif benar", detail.activeChip || "kosong");

        // ---- 3. searching still shows providers on the home page ----
        await page.goto(BASE, { waitUntil: "networkidle2", timeout: 90000 });
        await page.waitForSelector("#mktSearchInput", { timeout: 30000 });
        await page.click("#mktSearchInput");
        await page.keyboard.type("DANA");
        // Tunggu judul provider yang NYATA, bukan kartu skeleton: skeleton
        // juga berupa .market-card tanpa h4, jadi "ada kartu" saja tidak cukup.
        await page.waitForFunction(
            () => document.querySelectorAll(".market-card h4").length > 0,
            { timeout: 30000 }
        );
        const searched = await page.evaluate(() => ({
            launcherClass: document.documentElement.classList.contains("mkt-launcher"),
            cards: document.querySelectorAll(".market-card").length,
            names: [...document.querySelectorAll(".market-card h4")].map(e => e.textContent.trim()).slice(0, 6)
        }));
        check(!searched.launcherClass, "pencarian: keluar dari mode launcher");
        check(searched.cards > 0, "pencarian: provider tampil", String(searched.cards));
        check(searched.names.some(n => /dana/i.test(n)), "pencarian: hasil relevan dari katalog", searched.names.join(", "));

        check(cspErrors.length === 0, "tidak ada error CSP", cspErrors.join(" | "));
    } finally {
        await browser.close();
    }

    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
})().catch(e => { console.error(e.stack || e); process.exit(1); });
