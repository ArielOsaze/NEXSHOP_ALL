/**
 * Ukur temuan vision di dashboard — mana yang BENAR, mana yang SALAH.
 *
 * Diukur:
 *  1. Kontras teks (rasio WCAG) — bukan perasaan
 *  2. Jarak antar item sidebar (apakah seragam?)
 *  3. Ketebalan garis ikon (apakah seragam?)
 *  4. Tinggi area kosong di bawah dashboard
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

// Hitung rasio kontras WCAG
function kontras(rgb1, rgb2) {
    const lum = ([r, g, b]) => {
        const f = (c) => {
            c = c / 255;
            return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const a = lum(rgb1), b2 = lum(rgb2);
    return ((Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05)).toFixed(2);
}

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new", args: ["--no-sandbox"]
    });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1000 });
    await p.goto("https://nexshop.cloud/portal-reseller.html", { waitUntil: "networkidle2", timeout: 60000 });
    await p.waitForFunction(() => typeof window.prTampil === "function", { timeout: 20000 });
    await new Promise((r) => setTimeout(r, 1500));

    const h = await p.evaluate(() => {
        prSembunyi("sectionAuth");
        prTampil("sectionDashboard", "flex");

        const warna = (sel) => {
            const e = document.querySelector(sel);
            if (!e) return null;
            const c = getComputedStyle(e);
            return { warna: c.color, ukuran: c.fontSize, bobot: c.fontWeight, teks: e.textContent.trim().slice(0, 30) };
        };

        // Jarak antar item sidebar
        const nav = [...document.querySelectorAll(".tv-nav-link")];
        const jarak = [];
        for (let i = 1; i < nav.length; i++) {
            jarak.push(Math.round(nav[i].getBoundingClientRect().top - nav[i - 1].getBoundingClientRect().bottom));
        }

        // Ketebalan garis ikon
        const tebal = new Set();
        document.querySelectorAll(".rs-portal-page svg").forEach((s) => {
            const t = getComputedStyle(s).strokeWidth;
            if (t && t !== "0px") tebal.add(t);
        });

        // Tinggi area kosong
        const utama = document.querySelector(".tv-console-main");
        const isiTerakhir = (() => {
            const anak = [...document.querySelectorAll(".tv-console-view.is-active > *, .tv-main-grid-row > *")];
            if (!anak.length) return 0;
            return Math.max(...anak.map((e) => e.getBoundingClientRect().bottom));
        })();

        return {
            warna: {
                judul: warna(".tv-page-title"),
                eyebrow: warna(".tv-portal-eyebrow"),
                subjudul: warna(".tv-page-subtitle"),
                labelSaldo: warna(".tv-widget-balance-label"),
                angkaSaldo: warna(".tv-widget-balance-amount"),
                teksKartu: warna(".tv-widget-member-code")
            },
            jarakSidebar: jarak,
            jarakSeragam: new Set(jarak).size === 1,
            ketebalanIkon: [...tebal],
            ikonSeragam: tebal.size === 1,
            tinggiKonten: Math.round(isiTerakhir),
            tinggiArea: utama ? Math.round(utama.getBoundingClientRect().height) : 0,
            ruangKosong: utama ? Math.round(utama.getBoundingClientRect().height - isiTerakhir) : 0
        };
    });

    console.log("  ── WARNA & UKURAN TEKS ──");
    for (const [k, v] of Object.entries(h.warna)) {
        if (v) console.log(`  ${k.padEnd(12)} ${v.ukuran.padEnd(7)} w${v.bobot.padEnd(4)} ${v.warna}  "${v.teks}"`);
    }
    console.log(`\n  ── JARAK SIDEBAR ──`);
    console.log(`  ${h.jarakSidebar.join(", ")} px -> ${h.jarakSeragam ? "SERAGAM" : "TIDAK SERAGAM"}`);
    console.log(`\n  ── IKON ──`);
    console.log(`  ketebalan: ${h.ketebalanIkon.join(", ")} -> ${h.ikonSeragam ? "SERAGAM" : "TIDAK SERAGAM"}`);
    console.log(`\n  ── AREA KOSONG ──`);
    console.log(`  tinggi konten: ${h.tinggiKonten}px | tinggi area: ${h.tinggiArea}px | kosong: ${h.ruangKosong}px`);

    // Hitung kontras label saldo terhadap latarnya
    console.log(`\n  ── KONTRAS (WCAG, minimum 4.5 untuk teks kecil) ──`);
    const pasangan = [
        ["judul", [15, 23, 42], "di atas putih"],
        ["eyebrow", [124, 138, 160], "di atas putih"],
        ["subjudul", [100, 116, 139], "di atas putih"],
        ["labelSaldo", [14, 116, 144], "di atas biru muda"]
    ];
    for (const [nama, rgb, ket] of pasangan) {
        const v = h.warna[nama];
        if (!v) continue;
        const m = v.warna.match(/(\d+),\s*(\d+),\s*(\d+)/);
        if (!m) continue;
        const rasio = kontras([+m[1], +m[2], +m[3]], rgb);
        const lulus = Number(rasio) >= 4.5 ? "LULUS" : "KURANG";
        console.log(`  ${nama.padEnd(12)} ${rasio}:1  ${lulus}  (${ket})`);
    }

    await b.close();
})();
