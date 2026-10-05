/* Verifikasi LANGSUNG di produksi: nexshop.cloud.
 *
 * KENAPA TERPISAH DARI HARNESS LOKAL
 *   Harness lokal membuktikan kode di repo benar. Yang belum terbukti adalah
 *   apakah yang DISAJIKAN server sama. Perbedaan itu nyata: CSP live punya
 *   hash sendiri, nginx punya aturan sendiri, dan file bisa saja belum
 *   tersalin. Jadi halaman produksi dibuka apa adanya — tanpa mock, tanpa
 *   penyuntikan — dan diukur.
 *
 * YANG DIUKUR
 *   1. Ikon Bootstrap Icons benar-benar tergambar (glyph, bukan kotak kosong)
 *      di dashboard admin produksi.
 *   2. Font bootstrap-icons selesai dimuat, dan dari origin sendiri.
 *   3. Toggle tema benar-benar mengubah tema.
 *   4. Marketplace: pintasan baru tampil, chip Dana memakai dompet.
 */
const fs = require("fs");
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(fs.existsSync);

(async () => {
    const browser = await puppeteer.launch({
        headless: true, executablePath: chrome, protocolTimeout: 300000,
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });

    /* ── 1. DASHBOARD ADMIN ─────────────────────────────────────────── */
    {
        const page = await browser.newPage();
        const fontNet = [];
        page.on("response", (r) => {
            const u = r.url();
            if (/\.woff2?(\?|$)/i.test(u)) fontNet.push({ url: u.replace("https://nexshop.cloud", "").slice(0, 60), status: r.status() });
        });
        page.on("requestfailed", (r) => {
            const u = r.url();
            if (/\.woff2?(\?|$)/i.test(u)) fontNet.push({ url: u.slice(0, 60), status: "GAGAL " + (r.failure()?.errorText || "") });
        });

        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto("https://nexshop.cloud/admin/dashboard", { waitUntil: "networkidle2", timeout: 120000 });
        await new Promise((r) => setTimeout(r, 4000));

        const out = await page.evaluate(() => {
            /* Kesiapan font. */
            const fonts = {
                bootstrapIcons: document.fonts.check('16px "bootstrap-icons"'),
                fontAwesome: document.fonts.check('900 16px "Font Awesome 6 Free"')
            };

            /* Dari mana font BI dimuat? Harus origin sendiri. */
            const biFace = (() => {
                for (const s of document.styleSheets) {
                    let rules;
                    try { rules = s.cssRules; } catch { continue; }
                    for (const r of rules) {
                        if ((r.constructor.name === "CSSFontFaceRule" || r.type === 5) && /bootstrap-icons/i.test(r.style.fontFamily || "")) {
                            return { href: (s.href || "").slice(0, 70), src: String(r.style.src || "").slice(0, 70) };
                        }
                    }
                }
                return null;
            })();

            /* Apakah halaman ini memang dashboard (bukan dialihkan ke login)? */
            const isDashboard = !!document.querySelector("#sidebarNav") && !!document.querySelector(".admin-topbar");

            /* Tombol yang tadi kosong. */
            const bell = document.getElementById("notifBell");
            const bellBox = bell ? bell.getBoundingClientRect() : null;

            return {
                fonts,
                biFace,
                isDashboard,
                title: document.title.slice(0, 50),
                bell: bellBox ? { w: Math.round(bellBox.width), h: Math.round(bellBox.height) } : null,
                /* Hitung ikon yang punya ukuran nyata. */
                iconsRendered: [...document.querySelectorAll("i")].filter((i) => {
                    const r = i.getBoundingClientRect();
                    return r.width > 4 && r.height > 4;
                }).length,
                topbarContext: document.getElementById("topbarContextLabel")?.textContent || null
            };
        });

        out.fontRequests = fontNet;
        console.log("════════ DASHBOARD ADMIN (produksi) ════════");
        console.log("  judul          :", out.title);
        console.log("  dashboard asli :", out.isDashboard);
        console.log("  font BI siap   :", out.fonts.bootstrapIcons, " FontAwesome:", out.fonts.fontAwesome);
        console.log("  @font-face BI  :", JSON.stringify(out.biFace));
        console.log("  ikon tampil    :", out.iconsRendered);
        console.log("  tombol bell    :", JSON.stringify(out.bell));
        console.log("  konteks topbar :", JSON.stringify(out.topbarContext));
        console.log("  permintaan font:");
        for (const f of out.fontRequests) console.log("      ", JSON.stringify(f));

        /* Glyph: gambar ke canvas, hitung piksel gelap. */
        const glyph = await page.evaluate(() => {
            const draw = (cp, fam) => {
                const c = document.createElement("canvas");
                c.width = 48; c.height = 48;
                const x = c.getContext("2d");
                x.fillStyle = "#fff"; x.fillRect(0, 0, 48, 48);
                x.fillStyle = "#000"; x.font = `32px ${fam}`; x.textBaseline = "middle";
                x.fillText(cp, 6, 26);
                const d = x.getImageData(0, 0, 48, 48).data;
                let dark = 0;
                for (let i = 0; i < d.length; i += 4) if (d[i] < 128) dark++;
                return dark;
            };
            const pick = (cls) => {
                const el = document.createElement("i");
                el.className = cls; document.body.appendChild(el);
                const c = getComputedStyle(el, "::before").content.replace(/^"|"$/g, "");
                el.remove(); return c;
            };
            const bell = pick("bi bi-bell");
            return {
                bellPixels: draw(bell, '"bootstrap-icons"'),
                bellFallback: draw(bell, "sans-serif"),
                codepoint: "U+" + bell.codePointAt(0).toString(16).toUpperCase()
            };
        });
        console.log("  glyph bell     :", glyph.codepoint, "->", glyph.bellPixels, "piksel (fallback:", glyph.bellFallback + ")");

        /* Toggle tema di produksi. */
        const toggle = await page.evaluate(async () => {
            const before = document.documentElement.getAttribute("data-theme");
            document.getElementById("themeToggle")?.click();
            await new Promise((r) => setTimeout(r, 700));
            const after = document.documentElement.getAttribute("data-theme");
            return { before, after, changed: before !== after };
        });
        console.log("  toggle tema    :", toggle.before, "->", toggle.after, toggle.changed ? "BERUBAH" : "TIDAK BERUBAH");

        await page.screenshot({ path: path.join(__dirname, "prod-admin.png"), fullPage: false });
        await page.close();
    }

    /* ── 2. MARKETPLACE ─────────────────────────────────────────────── */
    {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto("https://nexshop.cloud/marketplace", { waitUntil: "networkidle2", timeout: 120000 });
        await new Promise((r) => setTimeout(r, 3500));

        const out = await page.evaluate(() => {
            const nav = document.querySelector(".mkt-banking-actions");
            return {
                pintasan: nav ? [...nav.querySelectorAll("a")].map((a) => ({ text: a.textContent.replace(/\s+/g, " ").trim().slice(0, 20), href: a.getAttribute("href"), h: Math.round(a.getBoundingClientRect().height) })) : [],
                chipDana: document.querySelector('.mkt-hero-chips button')?.querySelector("i")?.className || "(tidak ada)",
                adaPetir: !!document.querySelector('.mkt-hero-chips .fa-bolt'),
                faSiap: document.fonts.check('900 16px "Font Awesome 6 Free"')
            };
        });

        console.log("\n════════ MARKETPLACE (produksi) ════════");
        console.log("  font FA siap   :", out.faSiap);
        console.log("  pintasan       :");
        for (const p of out.pintasan) console.log(`      ${p.text.padEnd(22)} -> ${String(p.href).padEnd(26)} tinggi=${p.h}`);
        console.log("  chip pertama   :", out.chipDana);
        console.log("  masih ada petir:", out.adaPetir);

        await page.screenshot({ path: path.join(__dirname, "prod-marketplace.png"), fullPage: false });
        await page.close();
    }

    await browser.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
