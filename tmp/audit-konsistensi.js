/**
 * AUDIT DETAIL TERKECIL — konsistensi antar elemen.
 *
 * KELUHAN: "kamu harusnya bisa lah koreksi sendiri ke bagian terkecil"
 *
 * Skrip ini memeriksa KONSISTENSI, bukan sekadar "ada/tidak ada":
 *   1. Tombol     — tinggi, padding, font, radius harus seragam per peran
 *   2. Kartu      — padding, radius, border harus seragam
 *   3. Judul      — font-size & weight harus seragam per tingkat
 *   4. Ikon       — ukuran harus seragam
 *   5. Kolom isian— tinggi, padding harus seragam
 *   6. Jarak      — gap antar elemen tidak boleh aneh (mis. 3px, 7px)
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

const TAMPILAN = [
    "view-dashboard", "view-products", "view-deposit", "view-mutations",
    "view-transactions", "view-tiers", "view-settings", "view-api"
];

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox"]
    });

    const kumpulan = {}; // { jenis: { nilai: [lokasi] } }

    for (const u of [{ n: "desktop", w: 1440, h: 900 }, { n: "hp", w: 390, h: 844 }]) {
        const p = await b.newPage();
        await p.setCacheEnabled(false);
        await p.setViewport({ width: u.w, height: u.h });
        await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 60000 });
        await p.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 25000 });
        await new Promise((r) => setTimeout(r, 2000));
        await p.evaluate(() => {
            prSembunyi("sectionAuth");
            prTampil(document.getElementById("sectionDashboard"), "flex");
        });

        for (const vid of TAMPILAN) {
            await p.evaluate((v) => switchConsoleView(v), vid);
            await new Promise((r) => setTimeout(r, 1100));

            const data = await p.evaluate((vid2) => {
                const aktif = document.querySelector(".tv-console-view.active");
                if (!aktif) return null;
                const ambil = (el) => {
                    const r = el.getBoundingClientRect();
                    const cs = getComputedStyle(el);
                    return {
                        tinggi: Math.round(r.height),
                        lebar: Math.round(r.width),
                        padX: Math.round(parseFloat(cs.paddingLeft)),
                        padY: Math.round(parseFloat(cs.paddingTop)),
                        font: Math.round(parseFloat(cs.fontSize) * 100) / 100,
                        weight: cs.fontWeight,
                        radius: cs.borderTopLeftRadius,
                        bg: cs.backgroundColor,
                        warna: cs.color,
                        gap: cs.gap
                    };
                };
                const hasil = { tombol: [], kartu: [], judul: [], ikon: [], input: [], gap: [] };
                const nama = (el) => (typeof el.className === "string" ? el.className : "").split(" ")[0] || el.tagName.toLowerCase();

                // Tombol
                aktif.querySelectorAll(".tv-btn-deposit-action, .tv-btn-primary, .tv-btn-ghost, button.tv-btn").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    hasil.tombol.push(Object.assign({ n: nama(el), teks: (el.textContent || "").trim().slice(0, 18) }, ambil(el)));
                });

                // Kartu
                aktif.querySelectorAll(".tv-section-card, .tv-table-card").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    hasil.kartu.push(Object.assign({ n: nama(el) }, ambil(el)));
                });

                // Judul
                aktif.querySelectorAll(".tv-section-title, .tv-page-title, h2, h3").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    hasil.judul.push(Object.assign({ n: nama(el), teks: (el.textContent || "").trim().slice(0, 22) }, ambil(el)));
                });

                // Ikon SVG
                aktif.querySelectorAll("svg").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    hasil.ikon.push({ n: nama(el), lebar: Math.round(r.width), tinggi: Math.round(r.height) });
                });

                // Kolom isian
                aktif.querySelectorAll("input:not([type=hidden]), select, textarea").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    hasil.input.push(Object.assign({ n: el.id || el.type || "input" }, ambil(el)));
                });

                // Gap pada wadah flex/grid
                aktif.querySelectorAll("div, section, ul").forEach((el) => {
                    const cs = getComputedStyle(el);
                    if (cs.display !== "flex" && cs.display !== "grid") return;
                    if (!cs.gap || cs.gap === "normal" || cs.gap === "0px") return;
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    if (el.children.length < 2) return;
                    hasil.gap.push({ n: nama(el), gap: cs.gap });
                });

                return { vid: vid2, hasil };
            });
            if (!data) continue;

            const kunci = u.n + "/" + vid;
            Object.keys(data.hasil).forEach((jenis) => {
                if (!kumpulan[jenis]) kumpulan[jenis] = [];
                data.hasil[jenis].forEach((x) => kumpulan[jenis].push(Object.assign({ lokasi: kunci }, x)));
            });
        }
        await p.close();
    }
    await b.close();

    // ── Ringkas: cari NILAI YANG TIDAK SERAGAM per jenis ──
    const hitung = (arr, kunci2) => {
        const m = {};
        arr.forEach((x) => {
            const v = String(x[kunci2]);
            if (!m[v]) m[v] = [];
            m[v].push(x);
        });
        return m;
    };

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  KONSISTENSI DETAIL TERKECIL                                     ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");

    // Tombol: tinggi & padding
    const tb = kumpulan.tombol || [];
    if (tb.length) {
        console.log("\n  ── TOMBOL (" + tb.length + " di semua tampilan) ──");
        const mT = hitung(tb, "tinggi");
        const nilai = Object.keys(mT).sort((a, b2) => Number(b2) - Number(a));
        nilai.forEach((v) => {
            const contoh = mT[v].slice(0, 3).map((x) => x.teks || x.n).join(" | ");
            console.log("    tinggi " + v + "px : " + mT[v].length + " tombol   [" + contoh + "]");
        });
        const mP = hitung(tb, "padX");
        const nilaiP = Object.keys(mP).sort((a, b2) => Number(b2) - Number(a));
        console.log("    padding-x: " + nilaiP.map((v) => v + "px(" + mP[v].length + ")").join(", "));
        const mF = hitung(tb, "font");
        console.log("    font     : " + Object.keys(mF).map((v) => v + "px(" + mF[v].length + ")").join(", "));
    }

    // Kartu: padding & radius
    const kt = kumpulan.kartu || [];
    if (kt.length) {
        console.log("\n  ── KARTU (" + kt.length + ") ──");
        const mP = hitung(kt, "padX");
        Object.keys(mP).sort((a, b2) => Number(b2) - Number(a)).forEach((v) => console.log("    padding-x " + v + "px : " + mP[v].length + " kartu"));
        const mR = hitung(kt, "radius");
        console.log("    radius   : " + Object.keys(mR).map((v) => v + "(" + mR[v].length + ")").join(", "));
    }

    // Judul: font & weight
    const jd = kumpulan.judul || [];
    if (jd.length) {
        console.log("\n  ── JUDUL (" + jd.length + ") ──");
        const mF = hitung(jd, "font");
        Object.keys(mF).sort((a, b2) => Number(b2) - Number(a)).forEach((v) => {
            const contoh = mF[v].slice(0, 2).map((x) => x.teks).join(" | ");
            console.log("    " + v + "px weight " + mF[v][0].weight + " : " + mF[v].length + "   [" + contoh + "]");
        });
    }

    // Ikon: ukuran
    const ik = kumpulan.ikon || [];
    if (ik.length) {
        console.log("\n  ── IKON SVG (" + ik.length + ") ──");
        const mU = {};
        ik.forEach((x) => {
            const k = x.lebar + "x" + x.tinggi;
            mU[k] = (mU[k] || 0) + 1;
        });
        Object.keys(mU).sort((a, b2) => mU[b2] - mU[a]).slice(0, 8).forEach((v) => console.log("    " + v + " : " + mU[v] + " ikon"));
    }

    // Kolom isian: tinggi
    const in2 = kumpulan.input || [];
    if (in2.length) {
        console.log("\n  ── KOLOM ISIAN (" + in2.length + ") ──");
        const mT = hitung(in2, "tinggi");
        Object.keys(mT).sort((a, b2) => Number(b2) - Number(a)).forEach((v) => {
            console.log("    tinggi " + v + "px : " + mT[v].length + "   [" + mT[v].slice(0, 2).map((x) => x.n).join(", ") + "]");
        });
    }

    // Gap: nilai aneh
    const gp = kumpulan.gap || [];
    if (gp.length) {
        console.log("\n  ── JARAK (gap) ──");
        const mG = {};
        gp.forEach((x) => {
            mG[x.gap] = (mG[x.gap] || 0) + 1;
        });
        Object.keys(mG).sort((a, b2) => mG[b2] - mG[a]).slice(0, 12).forEach((v) => console.log("    " + v + " : " + mG[v] + " wadah"));
    }
})();
