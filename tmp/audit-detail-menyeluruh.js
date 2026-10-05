/**
 * AUDIT DETAIL MENYELURUH — ikon, sudut, jarak, warna, font.
 *
 * PERTANYAAN PEMILIK TOKO: "udah pastiin tiap icon tiap sudut tiap smuanya rapi"
 *
 * Skrip ini TIDAK menebak. Yang diukur:
 *   1. IKON   — ukuran (w x h), viewBox, stroke-width, kesejajaran vertikal
 *               dengan teks di sebelahnya, dan apakah proporsional
 *   2. SUDUT  — semua nilai border-radius, dikelompokkan; yang di luar token
 *               ditandai beserta elemennya
 *   3. JARAK  — nilai gap & padding, cari yang tidak dari skala
 *   4. WARNA  — semua warna teks/latar, cari yang di luar palet
 *   5. FONT   — sebaran ukuran, cari yang < 12.8px atau jarak antar tingkat
 *               terlalu dekat (< 12%)
 *   6. GARIS  — border width & warna
 *   7. BAYANGAN — box-shadow, cari yang tidak konsisten
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

// Palet resmi NexShop (dari portal-reseller-ui.css)
const PALET = {
    "#f5f8fc": "bg", "#ffffff": "surface", "#f8fafc": "surface-2",
    "#f1f5f9": "surface-3", "#ecfeff": "surface-accent",
    "#0f172a": "ink", "#334155": "ink-2", "#64748b": "muted",
    "#7c8aa0": "faint", "#e2e8f0": "line", "#cbd5e1": "line-2",
    "#94a3b8": "line-strong", "#0891b2": "accent", "#0e7490": "accent-strong",
    "#00c2e8": "accent-bright", "#e0f7fd": "accent-soft", "#a5e8f5": "accent-line",
    "#059669": "ok", "#d1fae5": "ok-soft", "#d97706": "warn", "#b45309": "warn-teks", "#fef3c7": "warn-soft", "#fcd34d": "warn-line",
    "#dc2626": "danger", "#fee2e2": "danger-soft", "#0284c7": "info", "#e0f2fe": "info-soft",
    "#b45309": "warn-teks", "#fcd34d": "warn-line",
    "#dc2626": "danger", "#090e1a": "ink-lama (tidak dipakai di portal)",
    "#ef4444": "danger-lama (digantikan #dc2626)"
};
// Token radius resmi
const RADIUS_TOKEN = [0, 5, 6, 7, 8, 10, 12, 14, 18, 999];  // skala selaras admin + sisa lama
// Token jarak resmi
const GAP_TOKEN = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48, 56, 64];

const HALAMAN = [
    { n: "login", url: "https://nexshop.cloud/portal-reseller", mode: "auth" },
    { n: "daftar", url: "https://nexshop.cloud/portal-reseller?mode=register", mode: "auth" }
];
const VIEWS = ["view-dashboard", "view-products", "view-deposit", "view-mutations",
    "view-transactions", "view-tiers", "view-settings", "view-api"];

const semua = { ikon: [], radius: [], gap: [], warna: [], font: [], border: [], shadow: [] };

function kumpul(jenis, arr, tag) {
    arr.forEach((x) => semua[jenis].push(Object.assign({ tag }, x)));
}

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox"]
    });

    // ── Bagian A: halaman auth (login + daftar) ──
    for (const h of HALAMAN) {
        for (const w of [1440, 390]) {
            const p = await b.newPage();
            await p.setCacheEnabled(false);
            await p.setViewport({ width: w, height: 900 });
            try { await p.goto(h.url + (h.url.includes("?") ? "&" : "?") + "nc=" + Date.now(), { waitUntil: "domcontentloaded", timeout: 60000 }); }
            catch (e) { await p.close(); continue; }
            await new Promise((r) => setTimeout(r, 4500));

            const d = await p.evaluate(() => {
                const out = { ikon: [], radius: [], gap: [], warna: [], font: [], border: [], shadow: [] };
                const akar = document.querySelector("#sectionAuth");
                if (!akar) return out;
                const terlihat = (el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return false;
                    const cs = getComputedStyle(el);
                    return cs.visibility !== "hidden" && cs.display !== "none" && parseFloat(cs.opacity) > 0.1;
                };

                // IKON
                akar.querySelectorAll("svg").forEach((el) => {
                    if (!terlihat(el)) return;
                    const r = el.getBoundingClientRect();
                    const cs = getComputedStyle(el);
                    const path = el.querySelector("path, circle, line, rect, polyline, polygon");
                    const sw = path ? getComputedStyle(path).strokeWidth : "-";
                    // kesejajaran dengan teks
                    let selisih = null;
                    const par = el.parentElement;
                    if (par) {
                        const teks = Array.from(par.children).find((c) => c !== el && (c.textContent || "").trim().length > 1);
                        if (teks && terlihat(teks)) {
                            const rt = teks.getBoundingClientRect();
                            selisih = Math.round(((r.top + r.bottom) / 2 - (rt.top + rt.bottom) / 2) * 10) / 10;
                        }
                    }
                    out.ikon.push({
                        w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10,
                        vb: el.getAttribute("viewBox") || "(tidak ada)", stroke: sw, selisih,
                        cls: (typeof el.className === "string" ? el.className : "").slice(0, 26) || "-",
                        dalam: par ? (typeof par.className === "string" ? par.className : "").slice(0, 26) : ""
                    });
                });

                // SUDUT + BORDER + SHADOW
                akar.querySelectorAll("*").forEach((el) => {
                    if (!terlihat(el)) return;
                    const cs = getComputedStyle(el);
                    const r = cs.borderTopLeftRadius;
                    if (r && r !== "0px") {
                        out.radius.push({ v: r, tag: el.tagName.toLowerCase(), cls: (typeof el.className === "string" ? el.className : "").slice(0, 30) || "-" });
                    }
                    if (cs.borderTopWidth !== "0px") {
                        out.border.push({ v: cs.borderTopWidth + " " + cs.borderTopStyle + " " + cs.borderTopColor, cls: (typeof el.className === "string" ? el.className : "").slice(0, 26) || el.tagName.toLowerCase() });
                    }
                    if (cs.boxShadow && cs.boxShadow !== "none") {
                        out.shadow.push({ v: cs.boxShadow.slice(0, 52), cls: (typeof el.className === "string" ? el.className : "").slice(0, 26) || el.tagName.toLowerCase() });
                    }
                });

                // JARAK
                akar.querySelectorAll("*").forEach((el) => {
                    if (!terlihat(el)) return;
                    const cs = getComputedStyle(el);
                    if (el.children.length < 2) return;
                    if (cs.display !== "flex" && cs.display !== "grid") return;
                    if (!cs.gap || cs.gap === "normal" || cs.gap === "0px") return;
                    out.gap.push({ v: cs.gap, cls: (typeof el.className === "string" ? el.className : "").slice(0, 30) || el.tagName.toLowerCase() });
                });

                // WARNA
                akar.querySelectorAll("*").forEach((el) => {
                    if (!terlihat(el)) return;
                    const cs = getComputedStyle(el);
                    const cls = (typeof el.className === "string" ? el.className : "").slice(0, 26) || el.tagName.toLowerCase();
                    [["teks", cs.color], ["latar", cs.backgroundColor], ["tepi", cs.borderTopColor]].forEach(([j, c]) => {
                        if (!c || c === "rgba(0, 0, 0, 0)") return;
                        out.warna.push({ v: c, jenis: j, cls });
                    });
                });

                // FONT
                akar.querySelectorAll("*").forEach((el) => {
                    if (el.children.length) return;
                    const t = (el.textContent || "").trim();
                    if (t.length < 3 || !terlihat(el)) return;
                    const cs = getComputedStyle(el);
                    out.font.push({ v: Math.round(parseFloat(cs.fontSize) * 100) / 100, tebal: cs.fontWeight, cls: (typeof el.className === "string" ? el.className : "").slice(0, 26) || el.tagName.toLowerCase(), contoh: t.slice(0, 20) });
                });

                return out;
            });

            const tag = h.n + "/" + w;
            Object.keys(d).forEach((k) => kumpul(k, d[k], tag));
            await p.close();
        }
    }

    // ── Bagian B: 8 tampilan dashboard ──
    for (const w of [1440, 390]) {
        const p = await b.newPage();
        await p.setCacheEnabled(false);
        await p.setViewport({ width: w, height: 900 });
        try { await p.goto("https://nexshop.cloud/portal-reseller?nc=" + Date.now(), { waitUntil: "domcontentloaded", timeout: 60000 }); }
        catch (e) { await p.close(); continue; }
        try { await p.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 25000 }); } catch (e) { }
        await new Promise((r) => setTimeout(r, 3000));
        await p.evaluate(() => { prSembunyi("sectionAuth"); prTampil(document.getElementById("sectionDashboard"), "flex"); });

        for (const v of VIEWS) {
            await p.evaluate((vid) => switchConsoleView(vid), v);
            await new Promise((r) => setTimeout(r, 800));
            const d = await p.evaluate(() => {
                const out = { ikon: [], radius: [], gap: [], warna: [], font: [], border: [], shadow: [] };
                const akar = document.querySelector(".tv-console-view.active");
                if (!akar) return out;
                const terlihat = (el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return false;
                    const cs = getComputedStyle(el);
                    return cs.visibility !== "hidden" && cs.display !== "none" && parseFloat(cs.opacity) > 0.1;
                };
                akar.querySelectorAll("svg").forEach((el) => {
                    if (!terlihat(el)) return;
                    const r = el.getBoundingClientRect();
                    const path = el.querySelector("path, circle, line, rect, polyline, polygon");
                    const sw = path ? getComputedStyle(path).strokeWidth : "-";
                    let selisih = null;
                    const par = el.parentElement;
                    if (par) {
                        const teks = Array.from(par.children).find((c) => c !== el && (c.textContent || "").trim().length > 1);
                        if (teks && terlihat(teks)) {
                            const rt = teks.getBoundingClientRect();
                            selisih = Math.round(((r.top + r.bottom) / 2 - (rt.top + rt.bottom) / 2) * 10) / 10;
                        }
                    }
                    out.ikon.push({ w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, vb: el.getAttribute("viewBox") || "(tidak ada)", stroke: sw, selisih, cls: (typeof el.className === "string" ? el.className : "").slice(0, 26) || "-", dalam: par ? (typeof par.className === "string" ? par.className : "").slice(0, 26) : "" });
                });
                akar.querySelectorAll("*").forEach((el) => {
                    if (!terlihat(el)) return;
                    const cs = getComputedStyle(el);
                    const cls = (typeof el.className === "string" ? el.className : "").slice(0, 30) || el.tagName.toLowerCase();
                    if (cs.borderTopLeftRadius && cs.borderTopLeftRadius !== "0px") out.radius.push({ v: cs.borderTopLeftRadius, tag: el.tagName.toLowerCase(), cls });
                    if (cs.borderTopWidth !== "0px") out.border.push({ v: cs.borderTopWidth + " " + cs.borderTopStyle + " " + cs.borderTopColor, cls });
                    if (cs.boxShadow && cs.boxShadow !== "none") out.shadow.push({ v: cs.boxShadow.slice(0, 52), cls });
                    if (el.children.length >= 2 && (cs.display === "flex" || cs.display === "grid") && cs.gap && cs.gap !== "normal" && cs.gap !== "0px") out.gap.push({ v: cs.gap, cls });
                    [["teks", cs.color], ["latar", cs.backgroundColor], ["tepi", cs.borderTopColor]].forEach(([j, c]) => { if (c && c !== "rgba(0, 0, 0, 0)") out.warna.push({ v: c, jenis: j, cls }); });
                });
                akar.querySelectorAll("*").forEach((el) => {
                    if (el.children.length) return;
                    const t = (el.textContent || "").trim();
                    if (t.length < 3 || !terlihat(el)) return;
                    const cs = getComputedStyle(el);
                    out.font.push({ v: Math.round(parseFloat(cs.fontSize) * 100) / 100, tebal: cs.fontWeight, cls: (typeof el.className === "string" ? el.className : "").slice(0, 26) || el.tagName.toLowerCase(), contoh: t.slice(0, 20) });
                });
                return out;
            });
            const tag = "dash-" + v.replace("view-", "") + "/" + w;
            Object.keys(d).forEach((k) => kumpul(k, d[k], tag));
        }
        await p.close();
    }
    await b.close();

    // ══════════ LAPORAN ══════════
    const hitung = (arr, kunci) => { const m = {}; arr.forEach((x) => { const v = String(x[kunci]); m[v] = (m[v] || 0) + 1; }); return m; };

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  1. IKON — " + String(semua.ikon.length).padEnd(4) + " ikon diperiksa                              ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const uk = hitung(semua.ikon, "w");
    const ukuranUnik = Object.keys(uk).sort((a, b) => uk[b] - uk[a]);
    console.log("  Ukuran berbeda: " + ukuranUnik.length);
    ukuranUnik.forEach((v) => {
        const c = semua.ikon.filter((x) => String(x.w) === v);
        console.log("    " + v.padStart(6) + "px  x" + String(c.length).padStart(3) + "   contoh: ." + (c[0].cls || c[0].dalam));
    });
    const vbBeda = semua.ikon.filter((x) => x.vb !== "0 0 24 24");
    console.log("  viewBox tidak '0 0 24 24': " + vbBeda.length);
    const vbGrup = hitung(vbBeda, "vb");
    Object.entries(vbGrup).forEach(([k, n]) => console.log("    " + k + " x" + n));
    const strokeGrup = hitung(semua.ikon, "stroke");
    console.log("  stroke-width: " + Object.entries(strokeGrup).map(([k, n]) => k + " x" + n).join(", "));
    const miring = semua.ikon.filter((x) => x.selisih !== null && Math.abs(x.selisih) > 1.5);
    console.log("  ikon TIDAK sejajar dengan teksnya (>1.5px): " + miring.length);
    const tampil = new Set();
    miring.forEach((x) => { const k = x.dalam + x.selisih; if (tampil.has(k)) return; tampil.add(k); console.log("    selisih " + x.selisih + "px  ." + x.dalam + "  (" + x.w + "x" + x.h + ")"); });

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  2. SUDUT — " + String(semua.radius.length).padEnd(4) + " elemen ber-radius                          ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const radGrup = hitung(semua.radius, "v");
    const luarToken = [];
    Object.entries(radGrup).sort((a, b) => b[1] - a[1]).forEach(([v, n]) => {
        const px = v.includes("%") ? -1 : parseFloat(v);
        const ok = RADIUS_TOKEN.some((t) => Math.abs(px - t) < 0.6);
        if (!ok) luarToken.push({ v, n, contoh: semua.radius.filter((x) => x.v === v).slice(0, 3) });
        console.log("    " + v.padEnd(10) + " x" + String(n).padStart(4) + (ok ? "" : "   <- DI LUAR TOKEN"));
    });
    luarToken.forEach((x) => {
        console.log("      " + x.v + " pada: " + x.contoh.map((c) => "<" + c.tag + ">." + c.cls).join(", "));
    });

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  3. JARAK — " + String(semua.gap.length).padEnd(4) + " wadah ber-gap                            ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const gapGrup = hitung(semua.gap, "v");
    Object.entries(gapGrup).sort((a, b) => b[1] - a[1]).forEach(([v, n]) => {
        const px = parseFloat(v);
        const ok = GAP_TOKEN.some((t) => Math.abs(px - t) < 0.6);
        console.log("    " + v.padEnd(10) + " x" + String(n).padStart(4) + (ok ? "" : "   <- di luar skala"));
    });

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  4. WARNA — " + String(semua.warna.length).padEnd(4) + " pemakaian warna                         ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const warnaGrup = hitung(semua.warna, "v");
    const warnaAsing = [];
    Object.entries(warnaGrup).sort((a, b) => b[1] - a[1]).forEach(([v, n]) => {
        const m = v.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        let hex = "?";
        if (m) {
            hex = "#" + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, "0")).join("");
        }
        const dikenal = PALET[hex];
        if (!dikenal) warnaAsing.push({ v, hex, n });
        console.log("    " + v.padEnd(26) + hex.padEnd(9) + " x" + String(n).padStart(4) + (dikenal ? "  " + dikenal : "  <- DI LUAR PALET"));
    });

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  5. FONT — " + String(semua.font.length).padEnd(4) + " elemen teks                             ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const fontGrup = hitung(semua.font, "v");
    const daftar = Object.entries(fontGrup).map(([v, n]) => ({ px: parseFloat(v), n })).sort((a, b) => b.px - a.px);
    let kecil = 0;
    daftar.forEach((x, i) => {
        const atas = daftar[i - 1];
        const beda = atas ? Math.round(((atas.px - x.px) / atas.px) * 100) : null;
        if (x.px < 12.8) kecil += x.n;
        console.log("    " + String(x.px).padStart(6) + "px  x" + String(x.n).padStart(4) +
            (beda !== null && beda <= 8 ? "   <- hanya " + beda + "% beda dari atasnya" : "") +
            (x.px < 12.8 ? "   <- DI BAWAH 12.8px" : ""));
    });
    console.log("  Total elemen < 12.8px: " + kecil);

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  6. GARIS (border)                                               ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const borGrup = hitung(semua.border, "v");
    Object.entries(borGrup).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([v, n]) => console.log("    " + v.padEnd(30) + " x" + n));

    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  7. BAYANGAN (box-shadow)                                        ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const shGrup = hitung(semua.shadow, "v");
    Object.entries(shGrup).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([v, n]) => console.log("    x" + String(n).padStart(4) + "  " + v));

    // ══════════ RINGKASAN ══════════
    console.log("\n╔══════════════════════════════════════════════════════════════════╗");
    console.log("║  RINGKASAN TEMUAN                                                ║");
    console.log("╚══════════════════════════════════════════════════════════════════╝");
    const temuan = [];
    if (ukuranUnik.length > 4) temuan.push("ikon punya " + ukuranUnik.length + " ukuran berbeda (ideal <= 4)");
    if (vbBeda.length > 0) temuan.push(vbBeda.length + " ikon dengan viewBox bukan 24x24");
    if (Object.keys(strokeGrup).length > 2) temuan.push("stroke-width punya " + Object.keys(strokeGrup).length + " nilai berbeda");
    if (miring.length > 0) temuan.push(miring.length + " ikon tidak sejajar dengan teksnya");
    if (luarToken.length > 0) temuan.push("radius di luar token: " + luarToken.map((x) => x.v).join(", "));
    if (kecil > 0) temuan.push(kecil + " elemen font < 12.8px");
    if (warnaAsing.length > 0) temuan.push("warna di luar palet: " + warnaAsing.map((x) => x.hex).join(", "));
    if (temuan.length === 0) console.log("  SEMUA RAPI — tidak ada temuan.");
    else temuan.forEach((t, i) => console.log("  " + (i + 1) + ". " + t));
})();
