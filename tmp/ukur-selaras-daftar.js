/*
  UKUR KESELARASAN KOLOM FORM DAFTAR (desktop)

  Data sebelumnya menunjukkan keanehan:
    y=841: regNik=233px
    y=847: regStoreName=233px     <- 6px BEDA, tidak sejajar
    y=58 : regChannel=587px       <- 587px, padahal field lain 480px

  Yang diukur sekarang:
    - posisi X setiap kolom (kiri/kanan) -- apakah kolom kiri benar-benar rata
    - selisih Y antar kolom yang seharusnya sebaris
    - lebar semua kolom: mana yang tidak seragam
    - label: apakah tinggi label sama (label 2 baris menggeser kolomnya)
    - helper text: apakah ada yang membungkus 2 baris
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
        await page.setViewport({ width: 1440, height: 900 });
        await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "domcontentloaded", timeout: 60000 });
        await page.waitForFunction(() => typeof window.switchAuthTab === "function", { timeout: 25000 });
        await new Promise((r) => setTimeout(r, 2500));
        await page.evaluate(() => window.switchAuthTab("register"));
        await new Promise((r) => setTimeout(r, 3000));

        const h = await page.evaluate(() => {
            const tampil = (el) => {
                if (!el) return false;
                const r = el.getBoundingClientRect();
                const c = getComputedStyle(el);
                return r.width > 4 && r.height > 4 && c.display !== "none" && c.visibility !== "hidden";
            };
            const info = (el) => {
                const r = el.getBoundingClientRect();
                return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bawah: Math.round(r.bottom) };
            };

            // Semua kolom isian
            const kolom = [];
            document.querySelectorAll("#sectionAuth input, #sectionAuth select").forEach((el) => {
                if (!tampil(el)) return;
                const wadah = el.closest(".reg-field, .tv-field, div");
                const label = wadah ? wadah.querySelector("label") : null;
                kolom.push({
                    id: el.id || el.name,
                    ...info(el),
                    lebarWadah: wadah ? Math.round(wadah.getBoundingClientRect().width) : 0,
                    wadahX: wadah ? Math.round(wadah.getBoundingClientRect().x) : 0,
                    wadahY: wadah ? Math.round(wadah.getBoundingClientRect().y) : 0,
                    labelH: label ? Math.round(label.getBoundingClientRect().height) : 0,
                    labelY: label ? Math.round(label.getBoundingClientRect().y) : 0,
                    labelTeks: label ? (label.innerText || "").trim().slice(0, 28) : ""
                });
            });

            // Grid pendaftaran
            const grid = document.querySelector(".tv-register-grid");
            const gridInfo = grid ? {
                ...info(grid),
                kolomCss: getComputedStyle(grid).gridTemplateColumns,
                gap: getComputedStyle(grid).gap
            } : null;

            // Panel auth
            const panel = document.querySelector("#authPaneRegister");
            const panelInfo = panel ? info(panel) : null;

            // Baris yang berisi 2 kolom
            const baris = {};
            kolom.forEach((k) => {
                const key = k.wadahY;
                (baris[key] = baris[key] || []).push(k);
            });

            return { kolom, gridInfo, panelInfo, baris, lebarLayar: window.innerWidth };
        });

        console.log("\n  ═══ PANEL & GRID ═══");
        if (h.panelInfo) console.log(`    #authPaneRegister : ${h.panelInfo.w}px di X=${h.panelInfo.x}`);
        if (h.gridInfo) {
            console.log(`    .tv-register-grid : ${h.gridInfo.w}px di X=${h.gridInfo.x}`);
            console.log(`    kolom CSS         : ${h.gridInfo.kolomCss}`);
            console.log(`    gap               : ${h.gridInfo.gap}`);
        }

        console.log("\n  ═══ KOLOM: posisi & keselarasan ═══");
        console.log("    id                 X     Y   lebar  tinggi  wadahX wadahW  labelH");
        h.kolom.forEach((k) => {
            console.log(`    ${String(k.id).padEnd(18)} ${String(k.x).padStart(4)} ${String(k.y).padStart(5)} ${String(k.w).padStart(6)} ${String(k.h).padStart(7)} ${String(k.wadahX).padStart(6)} ${String(k.lebarWadah).padStart(6)} ${String(k.labelH).padStart(7)}`);
        });

        console.log("\n  ═══ BARIS (wadahY sama) ═══");
        Object.keys(h.baris).sort((a, b) => a - b).forEach((y) => {
            const baris = h.baris[y];
            const xs = baris.map((k) => k.wadahX);
            const ws = baris.map((k) => k.lebarWadah);
            const ys = baris.map((k) => k.y);
            const labelHs = baris.map((k) => k.labelH);
            const catatan = [];
            if (baris.length > 1) {
                if (new Set(ws).size > 1) catatan.push(`⚠ lebar beda: ${ws.join("/")}`);
                if (new Set(ys).size > 1) catatan.push(`⚠ input TIDAK sejajar (y: ${ys.join("/")})`);
                if (new Set(labelHs).size > 1) catatan.push(`⚠ label tinggi beda: ${labelHs.join("/")}`);
            }
            console.log(`    y=${y}: ${baris.map((k) => `${k.id}(${k.lebarWadah}px)`).join("  ")}${catatan.length ? "  " + catatan.join("  ") : ""}`);
        });

        console.log("\n  ═══ LEBAR UNIK (konsistensi) ═══");
        const lebarUnik = {};
        h.kolom.forEach((k) => { lebarUnik[k.lebarWadah] = (lebarUnik[k.lebarWadah] || 0) + 1; });
        Object.keys(lebarUnik).sort((a, b) => a - b).forEach((w) => {
            const contoh = h.kolom.filter((k) => k.lebarWadah === Number(w)).map((k) => k.id);
            console.log(`    ${w}px : ${lebarUnik[w]} kolom  (${contoh.join(", ")})`);
        });

        await page.screenshot({ path: path.join(ROOT, "tmp", "DAFTAR-desktop.png"), fullPage: true });
        console.log("\n  screenshot: tmp/DAFTAR-desktop.png");
        console.log("");
    } finally {
        await browser.close();
    }
})();
