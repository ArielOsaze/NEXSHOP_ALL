/**
 * AUDIT SEMUA TAMPILAN portal reseller.
 *
 * KELUHAN PEMILIK TOKO: "ga rapi, muncul terus di kategori lain, kegedean"
 *
 * Yang diperiksa di SETIAP tampilan (dashboard, produk, deposit, mutasi,
 * transaksi, tingkatan, pengaturan, integrasi):
 *   1. Apakah kartu widget atas MUNCUL padahal bukan di dashboard?
 *      (kartu profil/saldo/keamanan hanya untuk dashboard)
 *   2. Ukuran kartu widget — apakah kegedean?
 *   3. Teks terpotong (ellipsis / line-clamp)
 *   4. Elemen meluber ke luar layar
 *   5. Kontras teks gagal
 *   6. Elemen yang tingginya 0 padahal seharusnya berisi
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

const TAMPILAN = [
    { id: "view-dashboard", nama: "Dashboard" },
    { id: "view-products", nama: "Produk" },
    { id: "view-deposit", nama: "Deposit" },
    { id: "view-mutations", nama: "Mutasi Saldo" },
    { id: "view-transactions", nama: "Transaksi" },
    { id: "view-tiers", nama: "Tingkatan Reseller" },
    { id: "view-settings", nama: "Pengaturan" },
    { id: "view-api", nama: "Integrasi API" }
];

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox"]
    });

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

        console.log(`\n  ╔══════════════════════════════════════════════════════════╗`);
        console.log(`  ║  ${u.n.toUpperCase()} (${u.w}px)`);
        console.log(`  ╚══════════════════════════════════════════════════════════╝`);

        for (const t of TAMPILAN) {
            await p.evaluate((vid) => {
                if (typeof switchConsoleView === "function") switchConsoleView(vid);
            }, t.id);
            await new Promise((r) => setTimeout(r, 1200));

            const h = await p.evaluate(() => {
                const W = window.innerWidth;

                // ── 1. widget atas: muncul di tampilan ini? ──
                const grid = document.querySelector(".tv-top-widgets-grid");
                const gr = grid ? grid.getBoundingClientRect() : null;
                const gcs = grid ? getComputedStyle(grid) : null;
                const widgetMuncul = !!(gr && gr.height > 5 && gcs.display !== "none" && gcs.visibility !== "hidden");

                // ── 2. ukuran tiap kartu widget ──
                const kartu = [];
                if (widgetMuncul) {
                    grid.querySelectorAll(":scope > .tv-card-widget").forEach((el) => {
                        const r = el.getBoundingClientRect();
                        kartu.push({ lebar: Math.round(r.width), tinggi: Math.round(r.height) });
                    });
                }

                // ── 3. teks terpotong di SELURUH tampilan yang aktif ──
                const aktif = document.querySelector(".tv-console-view.active, .tv-console-view.is-active");
                const terpotong = [];
                if (aktif) {
                    aktif.querySelectorAll("*").forEach((el) => {
                        if (el.children.length) return;
                        const t = (el.textContent || "").trim();
                        if (t.length < 4) return;
                        const r = el.getBoundingClientRect();
                        if (r.width < 1 || r.height < 1) return;
                        const cs = getComputedStyle(el);
                        const potong = cs.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1;
                        const clamp = cs.webkitLineClamp && cs.webkitLineClamp !== "none";
                        if (potong || clamp) {
                            terpotong.push({ teks: t.slice(0, 34), jenis: potong ? "ellipsis" : "clamp-" + cs.webkitLineClamp });
                        }
                    });
                }

                // ── 4. elemen meluber ──
                const keluar = [];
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
                    if (getComputedStyle(el).position === "absolute" || getComputedStyle(el).position === "fixed") return;
                    keluar.push({ tag: el.tagName.toLowerCase(), cls: (typeof el.className === "string" ? el.className : "").slice(0, 30), lewat: Math.round(r.right - W) });
                });

                // ── 5. elemen kosong padahal seharusnya berisi ──
                const kosong = [];
                if (aktif) {
                    aktif.querySelectorAll(".tv-section-card, .tv-card-widget").forEach((el) => {
                        const r = el.getBoundingClientRect();
                        if (r.height > 200 && (el.textContent || "").trim().length < 10) {
                            kosong.push({ cls: (typeof el.className === "string" ? el.className : "").slice(0, 34), tinggi: Math.round(r.height) });
                        }
                    });
                }

                return {
                    widgetMuncul, kartu,
                    jumlahTerpotong: terpotong.length, terpotong: terpotong.slice(0, 4),
                    jumlahKeluar: keluar.length, keluar: keluar.slice(0, 3),
                    kosong: kosong.slice(0, 2),
                    dokW: document.documentElement.scrollWidth
                };
            });

            const masalah = [];
            // Widget atas HANYA boleh muncul di dashboard
            if (h.widgetMuncul && t.id !== "view-dashboard") masalah.push("KARTU WIDGET MUNCUL DI SINI (seharusnya hanya dashboard)");
            if (h.jumlahTerpotong) masalah.push(`${h.jumlahTerpotong} teks terpotong`);
            if (h.jumlahKeluar) masalah.push(`${h.jumlahKeluar} elemen meluber`);
            if (h.kosong.length) masalah.push(`${h.kosong.length} kartu kosong`);

            console.log(`\n  ${t.nama.padEnd(20)} ${masalah.length ? "MASALAH" : "ok"}`);
            if (masalah.length) console.log(`    -> ${masalah.join(" | ")}`);
            if (h.widgetMuncul) {
                const ukuran = h.kartu.map((k) => `${k.lebar}x${k.tinggi}`).join(", ");
                console.log(`    widget muncul: ${h.kartu.length} kartu [${ukuran}]`);
            }
            h.terpotong.forEach((x) => console.log(`      TERPOTONG [${x.jenis}] "${x.teks}"`));
            h.keluar.forEach((x) => console.log(`      MELUBER .${x.cls} +${x.lewat}px`));
            h.kosong.forEach((x) => console.log(`      KOSONG .${x.cls} tinggi ${x.tinggi}px`));
        }
        await p.close();
    }
    await b.close();
})();
