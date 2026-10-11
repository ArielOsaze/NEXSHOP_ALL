/*
  UKUR TOMBOL DASHBOARD TANPA LOGIN
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "warnanya jelek gaenak diliat begitu juga dashboard resellernya"

  Dashboard normalnya butuh login. Tapi yang diperiksa di sini adalah
  WARNA TOMBOL, dan warnanya ditentukan CSS yang sudah dimuat sejak
  halaman dibuka. Jadi bagian dashboard bisa dibuka paksa (atribut
  hidden dilepas) lalu warnanya diukur.

  Yang diukur: latar & warna teks setiap tombol di dalam #sectionDashboard,
  lalu dihitung kontrasnya. Dicari yang di bawah 4,5:1.
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const LOKAL = "http://localhost:8899/portal-reseller.html";

function terang(c) {
    const f = (x) => {
        x /= 255;
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}

function urai(w) {
    const m = String(w).match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
    if (!m) return null;
    return [+m[1], +m[2], +m[3], m[4] !== undefined ? +m[4] : 1];
}

function kontras(a, b) {
    const x = terang(a), y = terang(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars"]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1200 });
    await page.goto(LOKAL, { waitUntil: "domcontentloaded", timeout: 30000 });
    await new Promise((r) => setTimeout(r, 2200));

    // Buka paksa dashboard
    await page.evaluate(() => {
        for (const id of ["sectionAuth", "sectionDashboard", "sectionVerifikasi", "sectionTier", "sectionDeposit"]) {
            const el = document.getElementById(id);
            if (el) el.removeAttribute("hidden");
        }
        // Sembunyikan yang mengganggu
        const auth = document.getElementById("sectionAuth");
        if (auth) auth.style.display = "none";
        const dash = document.getElementById("sectionDashboard");
        if (dash) { dash.style.display = ""; dash.removeAttribute("hidden"); }
    });
    await new Promise((r) => setTimeout(r, 1500));

    const h = await page.evaluate(() => {
        const dash = document.getElementById("sectionDashboard");
        if (!dash) return { galat: "dashboard tidak ada" };

        const tampil = (el) => {
            const r = el.getBoundingClientRect();
            const g = getComputedStyle(el);
            return r.width > 20 && r.height > 10 && g.display !== "none" &&
                g.visibility !== "hidden" && parseFloat(g.opacity) > 0.15;
        };

        const tombol = [];
        for (const el of dash.querySelectorAll("button, a[class*='btn'], .tv-btn-deposit-action, [role='button']")) {
            if (!tampil(el)) continue;
            const g = getComputedStyle(el);
            const t = (el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 44);
            if (!t) continue;

            // Latar efektif
            let latar = "rgba(0, 0, 0, 0)";
            let p = el;
            while (p && latar === "rgba(0, 0, 0, 0)") {
                const gp = getComputedStyle(p);
                if (gp.backgroundColor && gp.backgroundColor !== "rgba(0, 0, 0, 0)") latar = gp.backgroundColor;
                p = p.parentElement;
            }

            // Warna teks: anak langsung yang memuat teks, kalau ada
            let warnaTeks = g.webkitTextFillColor && g.webkitTextFillColor !== "rgba(0, 0, 0, 0)"
                ? g.webkitTextFillColor : g.color;

            const anakTeks = [...el.children].find((c) => (c.textContent || "").trim());
            if (anakTeks) {
                const ga = getComputedStyle(anakTeks);
                if (ga.webkitTextFillColor && ga.webkitTextFillColor !== "rgba(0, 0, 0, 0)") warnaTeks = ga.webkitTextFillColor;
                else if (ga.color) warnaTeks = ga.color;
            }

            tombol.push({
                teks: t,
                kelas: String(el.className || "").slice(0, 44),
                id: el.id || "",
                latar,
                warnaTeks,
                ukuran: parseFloat(g.fontSize),
                tebal: parseInt(g.fontWeight) >= 700
            });
        }

        return { tombol, jumlah: tombol.length };
    });

    console.log(`\n  ═══ TOMBOL DASHBOARD PORTAL RESELLER ═══\n`);
    if (h.galat) { console.log(`  ❌ ${h.galat}`); await browser.close(); return; }

    console.log(`  tombol ditemukan: ${h.jumlah}\n`);

    let gagal = 0;
    for (const t of h.tombol) {
        const fg = urai(t.warnaTeks), bg = urai(t.latar);
        if (!fg || !bg) continue;
        if (fg[3] < 0.5) continue;

        const k = kontras(fg, bg);
        const ambang = (t.ukuran >= 24 || (t.ukuran >= 18.66 && t.tebal)) ? 3.0 : 4.5;
        const tanda = k >= ambang ? "✅" : "❌";
        if (k < ambang) gagal++;

        console.log(`  ${tanda} ${k.toFixed(2)}:1  "${t.teks}"`);
        console.log(`        latar ${t.latar}  teks ${t.warnaTeks}`);
        if (t.id) console.log(`        #${t.id}`);
    }

    console.log(`\n  ══ HASIL ══`);
    console.log(`  tombol di bawah ambang kontras: ${gagal} ${gagal === 0 ? "✅ SEMUA BAIK" : "❌"}\n`);

    await page.screenshot({ path: "tmp/DASHBOARD-tombol.png" });
    console.log(`  📷 tmp/DASHBOARD-tombol.png\n`);

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
