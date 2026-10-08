/* Marketplace task-first layout contract.
 * Success criteria for the redesign, asserted against production:
 *  1. no horizontal overflow at any real viewport
 *  2. marketplace navigation/action targets >= 44px on touch widths
 *  3. category chips are real touch targets, not tiny labels
 *  4. the provider catalogue is reachable early (not buried under decoration)
 *  5. catalogue always precedes the promo block
 *  6. the page is usable while the catalogue is still loading
 * Usage on VPS: node regtest/qa_marketplace_task_first_layout.js
 * Read-only: it performs GET requests and clicks nothing that mutates data. */
const fs = require("fs");
const path = require("path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(fs.existsSync);
const BASE_URL = "https://nexshop.cloud/marketplace";

/* viewport, max offset of the FIRST SERVICE TILE in viewport-heights, touch rules */
const CASES = [
    { name: "desktop-1440", width: 1440, height: 1000, maxScreens: 1.15, touch: false },
    { name: "tablet-768", width: 768, height: 1024, maxScreens: 1.15, touch: true },
    { name: "mobile-414", width: 414, height: 896, maxScreens: 1.6, touch: true },
    { name: "mobile-375", width: 375, height: 844, maxScreens: 1.6, touch: true },
    { name: "mobile-320", width: 320, height: 568, maxScreens: 2.2, touch: true }
];

const TARGETS = [
    ".mkt-nav-back", ".mkt-nav-toggle", ".mkt-search-btn",
    ".mkt-utility-links a", ".mkt-utility-links button",
    ".cat-btn", ".market-card", ".mkt-support-btn", ".mkt-rail-reset",
    // Tombol "Hapus filter" hanya muncul saat ada filter aktif; target
    // sentuhnya sempat 40px di desktop karena hanya dinaikkan di mobile.
    ".mkt-active-filter button"
];

let passed = 0;
let failed = 0;
function check(condition, label, detail = "") {
    console.log(`${condition ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
    if (condition) passed += 1;
    else failed += 1;
}

(async () => {
    if (!chrome) throw new Error("Chrome/Chromium tidak ditemukan di VPS");
    const browser = await puppeteer.launch({
        headless: true,
        executablePath: chrome,
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });

    for (const testCase of CASES) {
        const page = await browser.newPage();
        await page.setViewport({
            width: testCase.width,
            height: testCase.height,
            deviceScaleFactor: 1,
            isMobile: testCase.touch,
            hasTouch: testCase.touch
        });
        await page.goto(BASE_URL, { waitUntil: "networkidle2", timeout: 90000 });
        // Tutup consent lewat UI aplikasi kalau banner memang sedang tampil;
        // di profil yang sudah memilih, tombolnya ada tapi hidden.
        const consent = await page.$("[data-cookie-choice='essential']");
        if (consent) {
            const consentVisible = await consent.evaluate(element => {
                const box = element.getBoundingClientRect();
                const banner = element.closest(".nexshop-cookie-banner");
                return !banner?.hidden && box.width > 0 && box.height > 0;
            });
            if (consentVisible) await consent.click();
        }
        await new Promise(resolve => setTimeout(resolve, 600));

        const metrics = await page.evaluate((selectors) => {
            const rect = element => element.getBoundingClientRect();
            const visible = element => {
                const style = getComputedStyle(element);
                return style.display !== "none" && style.visibility !== "hidden" && rect(element).height > 0;
            };
            const targets = [];
            for (const selector of selectors) {
                for (const element of document.querySelectorAll(selector)) {
                    if (!visible(element)) continue;
                    const box = rect(element);
                    targets.push({
                        selector,
                        label: (element.textContent || element.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 28),
                        height: Math.round(box.height),
                        width: Math.round(box.width)
                    });
                }
            }
            const firstCard = document.querySelector(".market-card");
            const firstTile = document.querySelector(".cat-btn");
            const promo = document.querySelector("#mktPromoSection");
            const hero = document.querySelector(".mkt-hero");
            const rail = document.querySelector("#mktRail");
            const grid = document.querySelector("#marketGrid");
            const canvas = document.createElement("canvas");
            const ctx = canvas.getContext("2d");
            const normalise = value => { ctx.fillStyle = "#000000"; ctx.fillStyle = value; return ctx.fillStyle; };
            const titles = [...document.querySelectorAll(".mkt-section-title, .mkt-grid-header h3")].map(element => {
                const style = getComputedStyle(element);
                return {
                    text: element.textContent.trim().slice(0, 20),
                    colour: normalise(style.color),
                    transform: style.textTransform,
                    size: style.fontSize
                };
            });
            // Teks yang benar-benar dipotong: kontennya lebih tinggi dari kotaknya.
            const clipped = [];
            for (const element of document.querySelectorAll(".mkt-hero p, .market-card h4, .cat-btn-label")) {
                if (element.scrollHeight > element.clientHeight + 1) {
                    clipped.push((element.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24));
                }
            }
            // Placeholder <input> tidak terdeteksi scrollWidth: ukur lebarnya.
            const searchInput = document.querySelector("#mktSearchInput");
            let placeholder = null;
            if (searchInput) {
                const inputStyle = getComputedStyle(searchInput);
                const measure = document.createElement("canvas").getContext("2d");
                measure.font = `${inputStyle.fontWeight} ${inputStyle.fontSize} ${inputStyle.fontFamily}`;
                const inner = searchInput.clientWidth
                    - parseFloat(inputStyle.paddingLeft || 0)
                    - parseFloat(inputStyle.paddingRight || 0);
                const textWidth = measure.measureText(searchInput.placeholder || "").width;
                placeholder = {
                    text: searchInput.placeholder,
                    textWidth: Math.ceil(textWidth),
                    innerWidth: Math.round(inner),
                    fits: textWidth <= inner
                };
            }
            return {
                innerWidth: innerWidth,
                viewportHeight: innerHeight,
                overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                loaderDisplay: getComputedStyle(document.getElementById("appLoader")).display,
                cards: document.querySelectorAll(".market-card").length,
                tiles: document.querySelectorAll(".cat-btn").length,
                firstCardTop: firstCard ? Math.round(rect(firstCard).top) : null,
                firstTileTop: firstTile ? Math.round(rect(firstTile).top) : null,
                isLauncher: document.documentElement.classList.contains("mkt-launcher"),
                gridTop: grid ? Math.round(rect(grid).top) : null,
                promoTop: promo ? Math.round(rect(promo).top) : null,
                heroHeight: hero ? Math.round(rect(hero).height) : null,
                railHeight: rail ? Math.round(rect(rail).height) : null,
                titles,
                clipped,
                placeholder,
                targets
            };
        }, TARGETS);

        check(metrics.innerWidth === testCase.width, `${testCase.name}: viewport nyata`, String(metrics.innerWidth));
        check(metrics.overflow === 0, `${testCase.name}: tanpa overflow horizontal`, String(metrics.overflow));
        check(metrics.loaderDisplay === "none", `${testCase.name}: halaman terpakai saat katalog dimuat`, metrics.loaderDisplay);
        check(
            metrics.isLauncher ? metrics.tiles > 0 : metrics.cards > 0,
            metrics.isLauncher ? `${testCase.name}: ubin layanan nyata tampil` : `${testCase.name}: provider nyata tampil`,
            metrics.isLauncher ? `${metrics.tiles} ubin` : String(metrics.cards)
        );

        // Di launcher yang harus terjangkau adalah UBIN LAYANAN; kartu provider
        // memang tidak ada di halaman ini.
        if (metrics.isLauncher) {
            if (metrics.firstTileTop !== null) {
                const screens = metrics.firstTileTop / testCase.height;
                check(
                    screens <= testCase.maxScreens,
                    `${testCase.name}: ubin layanan terjangkau`,
                    `${screens.toFixed(2)} layar (batas ${testCase.maxScreens})`
                );
            } else {
                check(false, `${testCase.name}: ubin layanan terjangkau`, "tidak ada ubin layanan");
            }
        } else if (metrics.firstCardTop !== null) {
            const screens = metrics.firstCardTop / testCase.height;
            check(
                screens <= testCase.maxScreens,
                `${testCase.name}: katalog provider terjangkau`,
                `${screens.toFixed(2)} layar (batas ${testCase.maxScreens})`
            );
        } else {
            check(false, `${testCase.name}: katalog provider terjangkau`, "tidak ada kartu provider");
        }

        if (!metrics.isLauncher && metrics.promoTop !== null && metrics.gridTop !== null) {
            check(metrics.gridTop < metrics.promoTop, `${testCase.name}: katalog sebelum promo`, `${metrics.gridTop} < ${metrics.promoTop}`);
        }

        if (testCase.touch) {
            const tooSmall = metrics.targets.filter(target => target.height < 44);
            check(
                tooSmall.length === 0,
                `${testCase.name}: target sentuh >= 44px`,
                tooSmall.map(target => `${target.label || target.selector}:${target.height}`).join(", ")
            );
        }

        // Judul seksi harus satu tingkat: satu warna, satu ukuran, satu perlakuan huruf.
        const titleColours = [...new Set(metrics.titles.map(title => title.colour))];
        const titleTransforms = [...new Set(metrics.titles.map(title => title.transform))];
        const titleSizes = [...new Set(metrics.titles.map(title => title.size))];
        check(titleColours.length === 1, `${testCase.name}: judul seksi satu warna`, titleColours.join(" / "));
        check(titleTransforms.length === 1, `${testCase.name}: judul seksi satu perlakuan huruf`, titleTransforms.join(" / "));
        check(titleSizes.length === 1, `${testCase.name}: judul seksi satu ukuran`, titleSizes.join(" / "));

        // Tidak boleh ada teks yang dipotong.
        check(metrics.clipped.length === 0, `${testCase.name}: tidak ada teks terpotong`, metrics.clipped.join(", "));

        // Placeholder pencarian harus terbaca utuh, bukan terpotong di tengah kata.
        if (metrics.placeholder) {
            check(
                metrics.placeholder.fits,
                `${testCase.name}: placeholder pencarian utuh`,
                `"${metrics.placeholder.text}" ${metrics.placeholder.textWidth}px / ruang ${metrics.placeholder.innerWidth}px`
            );
        }

        if (testCase.name === "mobile-375") {
            check(metrics.heroHeight !== null && metrics.heroHeight <= 340, "mobile-375: hero tidak mendominasi", `${metrics.heroHeight}px`);
        }

        console.log(
            `      info ${testCase.name}: hero=${metrics.heroHeight} rail=${metrics.railHeight} grid=${metrics.gridTop} firstCard=${metrics.firstCardTop} promo=${metrics.promoTop}`
        );
        await page.close();
    }

    await browser.close();
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
})().catch(error => {
    console.error(error.stack || error);
    process.exit(1);
});
