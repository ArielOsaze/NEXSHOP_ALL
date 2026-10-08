/*
  VERIFIKASI VISUAL AKHIR: portal + admin login + /login publik

  Fokus: memastikan TIDAK ada yang terlihat rusak setelah semua perbaikan.
  Diukur dengan DATA KOSONG juga (data berisi menyembunyikan kartu kegedean).

  Yang diperiksa per halaman:
    - jumlah PIL (border-radius 999px) -- target 0
    - elemen TERANG di halaman gelap -- target 0
    - font di bawah 12,8px pada teks isi -- target 0
    - elemen yang meluber keluar wadah -- target 0
    - kontrol tanpa latar eksplisit (bisa putih bawaan browser) -- target 0
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));

const HALAMAN = [
    { nama: "ADMIN LOGIN", url: "https://nexshop.cloud/admin/login" },
    { nama: "/login PUBLIK", url: "https://nexshop.cloud/login" },
    { nama: "PORTAL (login)", url: "https://nexshop.cloud/portal-reseller" }
];

const UKURAN = [{ w: 1440, h: 900, n: "desktop" }, { w: 390, h: 844, n: "mobile" }];

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
    });
    let totalTemuan = 0;
    try {
        for (const hal of HALAMAN) {
            for (const uk of UKURAN) {
                const page = await browser.newPage();
                await page.setViewport({ width: uk.w, height: uk.h });
                await page.goto(hal.url, { waitUntil: "domcontentloaded", timeout: 60000 });
                await new Promise((r) => setTimeout(r, 4000));

                const h = await page.evaluate(() => {
                    const keluar = { pil: [], terang: [], font: [], luber: [], kontrol: [] };
                    const elems = [...document.querySelectorAll("body *")];

                    for (const el of elems) {
                        const r = el.getBoundingClientRect();
                        if (r.width < 8 || r.height < 8) continue;
                        const c = getComputedStyle(el);
                        if (c.display === "none" || c.visibility === "hidden" || c.opacity === "0") continue;

                        // 1. PIL: border-radius 999px (atau >= setengah sisi terpendek)
                        const rad = parseFloat(c.borderTopLeftRadius) || 0;
                        const minSisi = Math.min(r.width, r.height);
                        const isPil = rad >= 900 || (rad > 0 && minSisi > 0 && rad >= minSisi / 2 - 1);
                        // Bulatan kecil (avatar/ikon) itu sah -- hanya laporkan yang bukan bulat sempurna
                        const bulatSempurna = Math.abs(r.width - r.height) < 2 && rad >= minSisi / 2 - 1;
                        if (isPil && !bulatSempurna) {
                            keluar.pil.push({ tag: el.tagName, cls: String(el.className).slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), rad: Math.round(rad) });
                        }

                        // 2. TERANG di halaman gelap
                        const m = String(c.backgroundColor).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
                        if (m) {
                            const a = m[4] === undefined ? 1 : Number(m[4]);
                            if (a > 0.5) {
                                const lum = 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
                                if (lum > 190 && r.width > 60 && r.height > 24) {
                                    keluar.terang.push({ tag: el.tagName, cls: String(el.className).slice(0, 40), bg: c.backgroundColor, w: Math.round(r.width), h: Math.round(r.height) });
                                }
                            }
                        }

                        // 3. FONT terlalu kecil pada teks isi
                        if (el.children.length === 0 && (el.textContent || "").trim().length > 12) {
                            const fs2 = parseFloat(c.fontSize) || 0;
                            if (fs2 > 0 && fs2 < 12.8) {
                                keluar.font.push({ tag: el.tagName, fs: fs2, teks: (el.textContent || "").trim().slice(0, 30) });
                            }
                        }

                        // 4. LUBER keluar wadah
                        if (el.scrollWidth > el.clientWidth + 2 && c.overflowX !== "auto" && c.overflowX !== "scroll") {
                            const t = (el.textContent || "").trim();
                            if (t.length > 4) keluar.luber.push({ tag: el.tagName, cls: String(el.className).slice(0, 40), scroll: el.scrollWidth, client: el.clientWidth });
                        }

                        // 5. KONTROL (input/select/textarea) tanpa latar eksplisit
                        if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
                            const bg = c.backgroundColor;
                            const transparan = bg === "rgba(0, 0, 0, 0)" || bg === "transparent";
                            if (transparan && el.type !== "checkbox" && el.type !== "radio" && el.type !== "hidden") {
                                keluar.kontrol.push({ tag: el.tagName, id: el.id || el.name || "(tanpa id)", bg });
                            }
                        }
                    }
                    return keluar;
                });

                const jml = h.pil.length + h.terang.length + h.font.length + h.luber.length + h.kontrol.length;
                totalTemuan += jml;
                const tanda = jml ? "❌" : "✅";
                console.log(`  ${tanda} ${hal.nama} @ ${uk.n} (${uk.w}px): pil=${h.pil.length} terang=${h.terang.length} font=${h.font.length} luber=${h.luber.length} kontrol=${h.kontrol.length}`);

                if (h.pil.length) h.pil.slice(0, 3).forEach((x) => console.log(`      PIL: <${x.tag}> ${x.w}x${x.h} rad=${x.rad} ${x.cls}`));
                if (h.terang.length) h.terang.slice(0, 3).forEach((x) => console.log(`      TERANG: <${x.tag}> ${x.w}x${x.h} ${x.bg} ${x.cls}`));
                if (h.font.length) h.font.slice(0, 3).forEach((x) => console.log(`      FONT ${x.fs}px: "${x.teks}"`));
                if (h.luber.length) h.luber.slice(0, 3).forEach((x) => console.log(`      LUBER: <${x.tag}> ${x.scroll}>${x.client} ${x.cls}`));
                if (h.kontrol.length) h.kontrol.slice(0, 3).forEach((x) => console.log(`      KONTROL tanpa latar: ${x.tag} #${x.id}`));

                await page.close();
            }
        }
    } finally {
        await browser.close();
    }
    console.log("\n  ═══════════════════════════════════════");
    console.log("  TOTAL TEMUAN: " + totalTemuan + (totalTemuan ? "" : "  ✅ BERSIH"));
    console.log("  ═══════════════════════════════════════\n");
})();
