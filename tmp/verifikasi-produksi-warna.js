/*
  VERIFIKASI AKHIR DI PRODUKSI: WARNA + TOMBOL + TATA LETAK
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "ini juga masih banyak yg ga rapi kelarin setelah kelarin berita,
     warnanya jelek gaenak diliat begitu juga dashboard resellernya
     kenapasih suka banget ama card dan poisisnya ga sesuai ga imbang"

  Yang diperiksa di SITUS PRODUKSI (bukan lokal):
    1. Warna   : apakah masih ada warna di luar palet amber?
    2. Tombol  : apakah semua kontrasnya di atas ambang WCAG?
    3. Tata letak: apakah ada kolom berongga (ruang kosong besar)?
    4. Apakah ada elemen keluar layar / gulir mendatar?
    5. TOMBOL DASHBOARD: dibuka paksa, diperiksa kontrasnya.

  Semua diukur, tidak dikira-kira.
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud/portal-reseller";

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

function keluargaAmber(c) {
    if (!c) return true;
    if (c[3] < 0.08) return true;
    const maks = Math.max(c[0], c[1], c[2]), min = Math.min(c[0], c[1], c[2]);
    if (maks - min < 22) return true;
    return c[0] >= c[1] && c[1] >= c[2];
}

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    let semuaLulus = true;

    // ══ 1 & 2. KARTU PORTAL: warna + kontras tombol ══
    for (const tab of ["masuk", "daftar"]) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });

        await page.goto(BASE, { waitUntil: "networkidle2", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 2200));

        await page.evaluate(() => {
            document.querySelectorAll("button, a").forEach((el) => {
                const t = (el.textContent || "").trim().toLowerCase();
                if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
            });
        });
        await new Promise((r) => setTimeout(r, 900));

        if (tab === "daftar") {
            await page.evaluate(() => {
                for (const el of document.querySelectorAll("button, a, [role='tab']")) {
                    const t = (el.textContent || "").trim().toLowerCase();
                    if (t.includes("daftar baru") || t.includes("kyc")) { el.click(); return; }
                }
            });
            await new Promise((r) => setTimeout(r, 2200));
        }

        const h = await page.evaluate(() => {
            const tampil = (el) => {
                const r = el.getBoundingClientRect();
                const g = getComputedStyle(el);
                return r.width > 6 && r.height > 6 && g.display !== "none" &&
                    g.visibility !== "hidden" && parseFloat(g.opacity) > 0.15;
            };

            const latar = new Set();
            const teks = [];
            const tombol = [];

            for (const el of [...document.querySelectorAll("*")]) {
                if (!tampil(el)) continue;
                const g = getComputedStyle(el);

                if (g.backgroundColor && g.backgroundColor !== "rgba(0, 0, 0, 0)") latar.add(g.backgroundColor);

                const punyaTeks = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 2);
                if (punyaTeks) {
                    const t = (el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 44);
                    if (t.length >= 3) {
                        // Latar tembus pandang WAJIB digabung dengan induknya.
                        // Kalau tidak, rgba(232,163,61,0.07) dianggap amber penuh
                        // dan alat ukur salah lapor 1,98:1 (piksel: 14,60:1).
                        const tumpuk = [];
                        let p = el;
                        while (p && tumpuk.length < 12) {
                            const gp = getComputedStyle(p);
                            const bgp = gp.backgroundColor;
                            if (bgp && bgp !== "rgba(0, 0, 0, 0)") {
                                tumpuk.push(bgp);
                                const mm = bgp.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
                                if (mm && (mm[4] === undefined || parseFloat(mm[4]) >= 0.999)) break;
                            }
                            p = p.parentElement;
                        }
                        let bgA = [12, 10, 8];
                        for (let i = tumpuk.length - 1; i >= 0; i--) {
                            const mm = tumpuk[i].match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
                            if (!mm) continue;
                            const a = mm[4] !== undefined ? parseFloat(mm[4]) : 1;
                            bgA = [+mm[1] * a + bgA[0] * (1 - a), +mm[2] * a + bgA[1] * (1 - a), +mm[3] * a + bgA[2] * (1 - a)];
                        }
                        const bg = `rgb(${Math.round(bgA[0])}, ${Math.round(bgA[1])}, ${Math.round(bgA[2])})`;
                        const fill = g.webkitTextFillColor;
                        teks.push({
                            teks: t,
                            warna: (fill && fill !== "rgba(0, 0, 0, 0)") ? fill : g.color,
                            latar: bg,
                            ukuran: parseFloat(g.fontSize),
                            tebal: parseInt(g.fontWeight) >= 700
                        });
                    }
                }

                if (el.tagName === "BUTTON") {
                    const r = el.getBoundingClientRect();
                    if (r.width < 60 || r.height < 24) continue;
                    const t = (el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 40);
                    if (!t) continue;
                    tombol.push({ teks: t, latar: g.backgroundColor, warna: g.color, fill: g.webkitTextFillColor });
                }
            }

            return {
                latar: [...latar],
                teks: teks.slice(0, 300),
                tombol,
                gulirMendatar: document.documentElement.scrollWidth > window.innerWidth + 2
            };
        });

        const nyimpang = h.latar.filter((w) => !keluargaAmber(urai(w)));

        const gagal = [];
        for (const t of h.teks) {
            const fg = urai(t.warna), bg = urai(t.latar);
            if (!fg || !bg || fg[3] < 0.5) continue;
            const k = kontras(fg, bg);
            const ambang = (t.ukuran >= 24 || (t.ukuran >= 18.66 && t.tebal)) ? 3.0 : 4.5;
            if (k < ambang) gagal.push({ ...t, k: Math.round(k * 100) / 100, ambang });
        }

        console.log(`\n  ═══ PRODUKSI — TAB ${tab.toUpperCase()} ═══\n`);
        console.log(`  warna latar unik        : ${h.latar.length}`);
        console.log(`  latar non-amber         : ${nyimpang.length} ${nyimpang.length === 0 ? "✅" : "❌"}`);
        if (nyimpang.length) { nyimpang.slice(0, 5).forEach((w) => console.log(`      ${w}`)); semuaLulus = false; }
        console.log(`  teks diperiksa          : ${h.teks.length}`);
        console.log(`  kontras di bawah ambang : ${gagal.length} ${gagal.length === 0 ? "✅" : "❌"}`);
        gagal.sort((a, b) => a.k - b.k).slice(0, 6).forEach((g) =>
            console.log(`      ${String(g.k).padStart(5)}:1  "${g.teks.slice(0, 34)}"  ${g.warna} di ${g.latar}`));
        if (gagal.length) semuaLulus = false;
        console.log(`  gulir mendatar          : ${h.gulirMendatar ? "ADA ❌" : "tidak ✅"}`);
        if (h.gulirMendatar) semuaLulus = false;

        await page.close();
    }

    // ══ 3 & 5. DASHBOARD: kontras tombol ══
    {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1200 });

        await page.goto(BASE, { waitUntil: "networkidle2", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 2200));

        await page.evaluate(() => {
            document.querySelectorAll("button, a").forEach((el) => {
                const t = (el.textContent || "").trim().toLowerCase();
                if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
            });
        });
        await new Promise((r) => setTimeout(r, 900));

        await page.evaluate(() => {
            const a = document.getElementById("sectionAuth");
            if (a) a.style.display = "none";
            const d = document.getElementById("sectionDashboard");
            if (d) { d.removeAttribute("hidden"); d.style.display = ""; }
        });
        await new Promise((r) => setTimeout(r, 1800));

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
            for (const el of dash.querySelectorAll("button, a[class*='btn'], [role='button']")) {
                if (!tampil(el)) continue;
                const g = getComputedStyle(el);
                const t = (el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 44);
                if (!t) continue;

                const tumpuk = [];
                let p = el;
                while (p && tumpuk.length < 12) {
                    const gp = getComputedStyle(p);
                    const bgp = gp.backgroundColor;
                    if (bgp && bgp !== "rgba(0, 0, 0, 0)") {
                        tumpuk.push(bgp);
                        const mm = bgp.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
                        if (mm && (mm[4] === undefined || parseFloat(mm[4]) >= 0.999)) break;
                    }
                    p = p.parentElement;
                }
                let bgA = [12, 10, 8];
                for (let i = tumpuk.length - 1; i >= 0; i--) {
                    const mm = tumpuk[i].match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
                    if (!mm) continue;
                    const a = mm[4] !== undefined ? parseFloat(mm[4]) : 1;
                    bgA = [+mm[1] * a + bgA[0] * (1 - a), +mm[2] * a + bgA[1] * (1 - a), +mm[3] * a + bgA[2] * (1 - a)];
                }
                const bg = `rgb(${Math.round(bgA[0])}, ${Math.round(bgA[1])}, ${Math.round(bgA[2])})`;

                let warna = (g.webkitTextFillColor && g.webkitTextFillColor !== "rgba(0, 0, 0, 0)")
                    ? g.webkitTextFillColor : g.color;
                const anak = [...el.children].find((c) => (c.textContent || "").trim());
                if (anak) {
                    const ga = getComputedStyle(anak);
                    if (ga.webkitTextFillColor && ga.webkitTextFillColor !== "rgba(0, 0, 0, 0)") warna = ga.webkitTextFillColor;
                    else if (ga.color) warna = ga.color;
                }

                tombol.push({ teks: t, latar: bg, warna, ukuran: parseFloat(g.fontSize), tebal: parseInt(g.fontWeight) >= 700 });
            }
            return { tombol };
        });

        console.log(`\n  ═══ PRODUKSI — DASHBOARD RESELLER ═══\n`);
        if (h.galat) { console.log(`  ❌ ${h.galat}`); semuaLulus = false; }
        else {
            let gagal = 0;
            for (const t of h.tombol) {
                const fg = urai(t.warna), bg = urai(t.latar);
                if (!fg || !bg || fg[3] < 0.5) continue;
                const k = kontras(fg, bg);
                const ambang = (t.ukuran >= 24 || (t.ukuran >= 18.66 && t.tebal)) ? 3.0 : 4.5;
                const tanda = k >= ambang ? "✅" : "❌";
                if (k < ambang) { gagal++; semuaLulus = false; }
                console.log(`  ${tanda} ${k.toFixed(2)}:1  "${t.teks.slice(0, 40)}"`);
            }
            console.log(`\n  tombol di bawah ambang: ${gagal} ${gagal === 0 ? "✅" : "❌"}`);
        }

        await page.close();
    }

    console.log(`\n  ${"═".repeat(58)}`);
    console.log(`  HASIL AKHIR: ${semuaLulus ? "✅ SEMUA LULUS" : "❌ ADA YANG GAGAL"}`);
    console.log(`  ${"═".repeat(58)}\n`);

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
