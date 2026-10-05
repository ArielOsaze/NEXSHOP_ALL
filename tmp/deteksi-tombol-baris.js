/**
 * DETEKSI TOMBOL MEMBUNGKUS — pakai JUMLAH BARIS, bukan tinggi absolut.
 *
 * PELAJARAN dari sesi ini:
 *   - Ambang 55px melewatkan tombol 51px yang sebenarnya membungkus
 *   - Tinggi absolut TIDAK BISA membedakan:
 *       (a) tombol 2 baris karena terjepit  <- BUG
 *       (b) tombol 1 baris yang memang besar <- BUKAN BUG
 *
 * Jadi yang diukur: berapa baris teks di dalam tombol.
 *
 *   baris = (tinggi - padding-atas - padding-bawah - border) / line-height
 *
 * Tombol normal = 1 baris. Tombol 2+ baris = BUG (kecuali tombol blok
 * besar yang memang dirancang multi-baris, mis. tombol dengan deskripsi).
 *
 * Skrip ini juga memeriksa:
 *   - teks butuh vs ruang tersedia (canvas measureText)
 *   - elemen meluber
 *   - kolom isian yang placeholder-nya terpotong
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

    console.log("\n  DETEKSI TOMBOL MEMBUNGKAS (berdasarkan jumlah baris teks)");
    console.log("  Tombol 2+ baris = BUG, kecuali tombol blok besar yang memang multi-baris\n");

    for (const w of [320, 360, 390, 414, 768, 1024, 1440]) {
        const p = await b.newPage();
        await p.setCacheEnabled(false);
        await p.setViewport({ width: w, height: 844 });
        await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 60000 });
        await p.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 25000 });
        await new Promise((r) => setTimeout(r, 2000));
        await p.evaluate(() => {
            prSembunyi("sectionAuth");
            prTampil(document.getElementById("sectionDashboard"), "flex");
        });

        const temuan = [];
        let keluar = 0, placeholderPotong = [];

        for (const v of TAMPILAN) {
            await p.evaluate((vid) => switchConsoleView(vid), v);
            await new Promise((r) => setTimeout(r, 800));

            const h = await p.evaluate(() => {
                const aktif = document.querySelector(".tv-console-view.active");
                const hasil = { tombol: [], keluar: 0, placeholder: [] };
                if (!aktif) return hasil;

                // ── Tombol: hitung baris teksnya ──
                aktif.querySelectorAll("button, a[class*=btn], .tv-btn-deposit-action").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    const cs = getComputedStyle(el);
                    const teks = (el.textContent || "").trim().replace(/\s+/g, " ");
                    if (teks.length < 2) return;

                    const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
                    const border = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
                    const lineH = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) * 1.2);
                    const isi = r.height - padY - border;
                    const baris = Math.round((isi / lineH) * 10) / 10;

                    // Tombol blok besar (lebar > 70% wadah DAN tinggi > 90px) = memang multi-baris
                    const induk = el.parentElement;
                    const lebarInduk = induk ? induk.getBoundingClientRect().width : r.width;
                    const blokBesar = (r.width > lebarInduk * 0.7) && r.height > 90;

                    if (baris >= 1.7 && !blokBesar) {
                        // hitung teks butuh berapa ruang
                        const cv = document.createElement("canvas");
                        const cx = cv.getContext("2d");
                        cx.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
                        const butuh = cx.measureText(teks).width;
                        const tersedia = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
                        hasil.tombol.push({
                            teks: teks.slice(0, 34),
                            baris, tinggi: Math.round(r.height), lebar: Math.round(r.width),
                            butuh: Math.round(butuh), tersedia: Math.round(tersedia),
                            kurang: Math.round(butuh - tersedia),
                            font: cs.fontSize, wrap: cs.whiteSpace,
                            kelas: (typeof el.className === "string" ? el.className : "").slice(0, 36)
                        });
                    }
                });

                // ── Elemen meluber ──
                const W = window.innerWidth;
                document.querySelectorAll("body *").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    if (r.right <= W + 1) return;
                    let ind = el.parentElement, sc = false;
                    while (ind && ind !== document.body) {
                        const ox = getComputedStyle(ind).overflowX;
                        if (ox === "auto" || ox === "scroll" || ox === "hidden") { sc = true; break; }
                        ind = ind.parentElement;
                    }
                    if (sc) return;
                    const pos = getComputedStyle(el).position;
                    if (pos === "absolute" || pos === "fixed") return;
                    hasil.keluar++;
                });

                // ── Placeholder terpotong ──
                aktif.querySelectorAll("input[placeholder], textarea[placeholder]").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    // Hanya elemen yang BENAR-BENAR terlihat. Elemen di dalam
                    // tampilan yang tidak aktif punya lebar 0 dan menghasilkan
                    // positif palsu "placeholder terpotong".
                    if (r.width < 40 || r.height < 1) return;
                    const csCek = getComputedStyle(el);
                    if (csCek.visibility === "hidden" || csCek.display === "none") return;
                    const cs = getComputedStyle(el);
                    const cv = document.createElement("canvas");
                    const cx = cv.getContext("2d");
                    cx.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
                    const butuh = cx.measureText(el.placeholder).width;
                    const tersedia = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
                    if (butuh > tersedia) {
                        hasil.placeholder.push({ ph: el.placeholder.slice(0, 30), kurang: Math.round(butuh - tersedia) });
                    }
                });

                return hasil;
            });

            h.tombol.forEach((x) => temuan.push(Object.assign({ v }, x)));
            keluar += h.keluar;
            placeholderPotong = placeholderPotong.concat(h.placeholder);
        }

        const bersih = temuan.length === 0 && keluar === 0 && placeholderPotong.length === 0;
        console.log(`  ${String(w).padStart(4)}px: ${bersih ? "BERSIH" : "MASALAH"}` +
            (temuan.length ? `  tombol-membungkas=${temuan.length}` : "") +
            (keluar ? `  meluber=${keluar}` : "") +
            (placeholderPotong.length ? `  placeholder-terpotong=${placeholderPotong.length}` : ""));
        temuan.slice(0, 4).forEach((x) => {
            console.log(`        [${x.v.replace("view-", "")}] ${x.baris} baris (${x.tinggi}px) "${x.teks}"`);
            console.log(`             teks ${x.butuh}px vs ruang ${x.tersedia}px` + (x.kurang > 0 ? ` -> KURANG ${x.kurang}px` : ""));
            console.log(`             font=${x.font} wrap=${x.wrap} kelas=${x.kelas}`);
        });
        placeholderPotong.slice(0, 2).forEach((x) => console.log(`        placeholder terpotong ${x.kurang}px: "${x.ph}"`));
        await p.close();
    }
    await b.close();
})();
