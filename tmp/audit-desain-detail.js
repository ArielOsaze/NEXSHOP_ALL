/**
 * AUDIT DESAIN: card berlebihan, teks tidak proporsional, ikon tidak presisi.
 *
 * KELUHAN PEMILIK TOKO:
 *   "masih jelek apasi suka banget menggunakan card card padahal isinya kecil
 *    teks ga pas icon ga presisii masa aku koreksi terus"
 *
 * Yang diukur (BUKAN opini):
 *   1. CARD BERLEBIHAN — kartu yang tingginya besar tapi isinya sedikit.
 *      Ukur: tinggi kartu vs tinggi teks di dalamnya (rasio "kekosongan").
 *   2. TEKS TIDAK PROPORSIONAL — sebaran font-size, jarak antar tingkat
 *      (mis. 12.48px vs 13.44px = hanya 7% beda, tidak terlihat berbeda).
 *   3. IKON TIDAK PRESISI — ukuran viewBox vs ukuran tampil, stroke-width,
 *      dan apakah ikon sejajar vertikal dengan teksnya.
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

    const semua = { card: [], teks: [], ikon: [], radius: [], shadow: [] };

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

        for (const v of TAMPILAN) {
            await p.evaluate((vid) => switchConsoleView(vid), v);
            await new Promise((r) => setTimeout(r, 900));

            const h = await p.evaluate((ukuran) => {
                const aktif = document.querySelector(".tv-console-view.active");
                if (!aktif) return null;
                const hasil = { card: [], teks: [], ikon: [], radius: [], shadow: [] };

                // ── 1. CARD: tinggi vs isi ──
                aktif.querySelectorAll(".tv-section-card, .tv-table-card, [class*='card']").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    if (el.children.length === 0) return;

                    // jumlah baris teks di dalamnya
                    let barisTeks = 0;
                    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                    let node;
                    while ((node = walker.nextNode())) {
                        const t = (node.textContent || "").trim();
                        if (!t) continue;
                        const rentang = document.createRange();
                        rentang.selectNodeContents(node);
                        barisTeks += rentang.getClientRects().length;
                    }
                    // tinggi teks = jumlah baris x line-height rata-rata
                    const cs = getComputedStyle(el);
                    const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
                    const isiTinggi = r.height - padY;

                    hasil.card.push({
                        cls: (typeof el.className === "string" ? el.className : "").slice(0, 34),
                        tinggi: Math.round(r.height),
                        padY: Math.round(padY),
                        isiTinggi: Math.round(isiTinggi),
                        barisTeks,
                        tinggiPerBaris: barisTeks ? Math.round(isiTinggi / barisTeks) : 999,
                        anak: el.children.length
                    });
                });

                // ── 2. TEKS: sebaran ukuran ──
                const setUkuran = {};
                aktif.querySelectorAll("*").forEach((el) => {
                    if (el.children.length) return;
                    const t = (el.textContent || "").trim();
                    if (t.length < 3) return;
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    const cs = getComputedStyle(el);
                    const fs = Math.round(parseFloat(cs.fontSize) * 100) / 100;
                    if (!setUkuran[fs]) setUkuran[fs] = { jumlah: 0, contoh: t.slice(0, 22), warna: cs.color, tebal: cs.fontWeight };
                    setUkuran[fs].jumlah++;
                });
                hasil.teks = Object.entries(setUkuran).map(([fs, v]) => Object.assign({ ukuran: parseFloat(fs) }, v));

                // ── 3. IKON: presisi ──
                aktif.querySelectorAll("svg").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    const cs = getComputedStyle(el);
                    const vb = el.getAttribute("viewBox") || "(tidak ada)";
                    // stroke-width dari anak path
                    let sw = "-";
                    const path = el.querySelector("path, circle, line, rect, polyline");
                    if (path) sw = getComputedStyle(path).strokeWidth;
                    // apakah ikon sejajar dengan teks di sebelahnya?
                    const par = el.parentElement;
                    let selisihTengah = null;
                    if (par) {
                        const teksAnak = Array.from(par.children).find((c) => c !== el && (c.textContent || "").trim().length > 1);
                        if (teksAnak) {
                            const rt = teksAnak.getBoundingClientRect();
                            selisihTengah = Math.round(((r.top + r.bottom) / 2 - (rt.top + rt.bottom) / 2) * 10) / 10;
                        }
                    }
                    hasil.ikon.push({
                        w: Math.round(r.width * 10) / 10,
                        h: Math.round(r.height * 10) / 10,
                        vb,
                        strokeWidth: sw,
                        selisihTengah,
                        dalam: par ? (typeof par.className === "string" ? par.className : "").slice(0, 26) : ""
                    });
                });

                // ── 4. RADIUS & 5. SHADOW: konsistensi ──
                aktif.querySelectorAll(".tv-section-card, .tv-table-card, [class*='card'], .tv-pending-banner").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    const cs = getComputedStyle(el);
                    hasil.radius.push({ cls: (typeof el.className === "string" ? el.className : "").slice(0, 28), radius: cs.borderTopLeftRadius, border: cs.borderTopWidth + " " + cs.borderTopColor });
                    hasil.shadow.push({ cls: (typeof el.className === "string" ? el.className : "").slice(0, 28), shadow: cs.boxShadow.slice(0, 60) });
                });

                return hasil;
            }, u.n);

            if (!h) continue;
            Object.keys(h).forEach((k) => h[k].forEach((x) => semua[k].push(Object.assign({ u: u.n, v }, x))));
        }
        await p.close();
    }
    await b.close();

    // ══════════ LAPORAN ══════════

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  1. CARD BERLEBIHAN — kartu besar berisi sedikit teks           ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const boros = semua.card.filter((c) => c.barisTeks > 0 && c.barisTeks <= 3 && c.tinggi >= 90)
        .sort((a, b) => b.tinggiPerBaris - a.tinggiPerBaris);
    console.log(`  ${semua.card.length} kartu diperiksa | ${boros.length} kartu tinggi-tapi-kosong\n`);
    const dilihat = new Set();
    boros.forEach((c) => {
        const kunci = c.cls + c.tinggi;
        if (dilihat.has(kunci)) return;
        dilihat.add(kunci);
        console.log(`    ${c.tinggi}px tinggi, ${c.barisTeks} baris teks -> ${c.tinggiPerBaris}px per baris  .${c.cls}`);
    });

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  2. SEBARAN UKURAN TEKS — terlalu banyak tingkat?                ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const ukuran = {};
    semua.teks.forEach((t) => {
        if (!ukuran[t.ukuran]) ukuran[t.ukuran] = { jumlah: 0, contoh: t.contoh };
        ukuran[t.ukuran].jumlah += t.jumlah;
    });
    const daftar = Object.entries(ukuran).map(([k, v]) => ({ px: parseFloat(k), n: v.jumlah, contoh: v.contoh })).sort((a, b) => b.px - a.px);
    console.log(`  ${daftar.length} ukuran font berbeda:`);
    daftar.forEach((x, i) => {
        const sebelum = daftar[i - 1];
        const beda = sebelum ? Math.round((sebelum.px - x.px) / sebelum.px * 100) : null;
        console.log(`    ${String(x.px).padStart(6)}px  x${String(x.n).padStart(4)}  ${beda !== null && beda <= 10 ? `<- hanya ${beda}% beda dari atasnya` : ""}  "${x.contoh}"`);
    });

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  3. IKON — ukuran, stroke, dan kesejajaran                       ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const ikonUkuran = {};
    semua.ikon.forEach((i) => {
        const k = i.w + "x" + i.h;
        ikonUkuran[k] = (ikonUkuran[k] || 0) + 1;
    });
    console.log(`  ${semua.ikon.length} ikon | ${Object.keys(ikonUkuran).length} ukuran berbeda:`);
    Object.entries(ikonUkuran).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(`    ${k.padEnd(14)} x${n}`));
    const vbBeda = semua.ikon.filter((i) => i.vb !== "0 0 24 24");
    if (vbBeda.length) {
        const vb = {};
        vbBeda.forEach((i) => { vb[i.vb] = (vb[i.vb] || 0) + 1; });
        console.log(`  viewBox tidak seragam (${vbBeda.length} ikon):`);
        Object.entries(vb).forEach(([k, n]) => console.log(`    ${k} x${n}`));
    }
    const sw = {};
    semua.ikon.forEach((i) => { sw[i.strokeWidth] = (sw[i.strokeWidth] || 0) + 1; });
    console.log(`  stroke-width: ${Object.entries(sw).map(([k, n]) => k + " x" + n).join(", ")}`);
    const tidakSejajar = semua.ikon.filter((i) => i.selisihTengah !== null && Math.abs(i.selisihTengah) > 1.5);
    console.log(`  ikon TIDAK sejajar dengan teksnya (selisih > 1.5px): ${tidakSejajar.length}`);
    const tampil = new Set();
    tidakSejajar.forEach((i) => {
        const k = i.dalam + i.selisihTengah;
        if (tampil.has(k)) return;
        tampil.add(k);
        console.log(`    selisih ${i.selisihTengah}px  .${i.dalam}  (${i.w}x${i.h})`);
    });

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  4. RADIUS & BORDER — konsistensi                                ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const rad = {};
    semua.radius.forEach((r) => { rad[r.radius] = (rad[r.radius] || 0) + 1; });
    Object.entries(rad).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(`    radius ${k.padEnd(10)} x${n}`));
    const bor = {};
    semua.radius.forEach((r) => { bor[r.border] = (bor[r.border] || 0) + 1; });
    console.log("  border:");
    Object.entries(bor).sort((a, b) => b[1] - a[1]).slice(0, 6).forEach(([k, n]) => console.log(`    ${k.padEnd(28)} x${n}`));

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  5. SHADOW — konsistensi                                         ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const sh = {};
    semua.shadow.forEach((s) => { sh[s.shadow] = (sh[s.shadow] || 0) + 1; });
    Object.entries(sh).sort((a, b) => b[1] - a[1]).slice(0, 6).forEach(([k, n]) => console.log(`    x${String(n).padStart(3)}  ${k}`));
})();
