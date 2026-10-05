/**
 * 1. Ukur teks yang BENAR-BENAR terpotong oleh CSS di ponsel.
 * 2. Uji alur subkategori dengan DATA NYATA: buka Produk -> pilih operator
 *    -> tab varian harus muncul dan bisa diklik.
 *
 * Catatan: teks "Memuat akun mitra..." dan "Memeriksa status keamanan..."
 * memang memuat titik-titik sendiri (keadaan belum masuk), jadi bukan
 * potongan CSS. Skrip ini membedakannya.
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox"]
    });

    // ── Bagian 1: potongan CSS di ponsel ────────────────────────────────
    const p = await b.newPage();
    await p.setCacheEnabled(false);
    await p.setViewport({ width: 390, height: 844 });
    await p.goto("https://nexshop.cloud/portal-reseller.html?nc=" + Date.now(), {
        waitUntil: "networkidle2", timeout: 60000
    });
    await p.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 20000 });
    await new Promise((r) => setTimeout(r, 2000));
    await p.evaluate(() => {
        prSembunyi("sectionAuth");
        prTampil(document.getElementById("sectionDashboard"), "flex");
        switchConsoleView("view-dashboard");
    });
    await new Promise((r) => setTimeout(r, 2500));

    const potong = await p.evaluate(() => {
        const hasil = [];
        document.querySelectorAll("#sectionDashboard *").forEach((el) => {
            if (el.children.length > 0) return;           // hanya daun
            const teks = (el.textContent || "").trim();
            if (!teks) return;
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return;
            const ellipsis = cs.textOverflow === "ellipsis";
            const clamp = cs.webkitLineClamp && cs.webkitLineClamp !== "none";
            const terpotong = (ellipsis && el.scrollWidth > el.clientWidth + 1);
            if (terpotong || clamp) {
                hasil.push({
                    teks: teks.slice(0, 44),
                    kelas: (typeof el.className === "string" ? el.className : "").slice(0, 30),
                    lebar: Math.round(r.width),
                    butuh: el.scrollWidth,
                    jenis: terpotong ? "ellipsis" : "line-clamp-" + cs.webkitLineClamp
                });
            }
        });
        return hasil;
    });

    console.log("\n  ══ TEKS TERPOTONG DI PONSEL ══");
    if (!potong.length) console.log("    (tidak ada)");
    potong.forEach((x) => {
        console.log(`    [${x.jenis}] "${x.teks}"`);
        console.log(`      .${x.kelas} lebar=${x.lebar} butuh=${x.butuh}`);
    });
    await p.close();

    // ── Bagian 2: subkategori dengan data nyata ────────────────────────
    const p2 = await b.newPage();
    await p2.setCacheEnabled(false);
    await p2.setViewport({ width: 1440, height: 900 });
    await p2.goto("https://nexshop.cloud/portal-reseller.html?nc=" + Date.now(), {
        waitUntil: "networkidle2", timeout: 60000
    });
    await p2.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 20000 });
    await new Promise((r) => setTimeout(r, 2000));
    await p2.evaluate(() => {
        prSembunyi("sectionAuth");
        prTampil(document.getElementById("sectionDashboard"), "flex");
        switchConsoleView("view-products");
    });
    await new Promise((r) => setTimeout(r, 6000));   // tunggu katalog dimuat

    const katalog = await p2.evaluate(() => {
        const pills = document.querySelectorAll(".tv-operator-pill");
        return {
            jumlahOperator: pills.length,
            contohOperator: Array.from(pills).slice(0, 5).map((x) => x.textContent.trim().slice(0, 22)),
            jumlahBaris: document.querySelectorAll(".tv-data-table tbody tr").length
        };
    });
    console.log("\n  ══ KATALOG ══");
    console.log(`    operator: ${katalog.jumlahOperator} | contoh: ${JSON.stringify(katalog.contohOperator)}`);
    console.log(`    baris produk tampil: ${katalog.jumlahBaris}`);

    // Klik operator pertama yang punya banyak produk
    const hasilKlik = await p2.evaluate(() => {
        const pills = Array.from(document.querySelectorAll(".tv-operator-pill"));
        if (!pills.length) return { gagal: "tidak ada operator" };
        // pilih yang teksnya mengandung kata umum
        const target = pills.find((x) => /free fire|mobile legend|telkomsel|dana|pln/i.test(x.textContent)) || pills[0];
        const nama = target.textContent.trim();
        target.click();
        return { diklik: nama };
    });

    await new Promise((r) => setTimeout(r, 2500));

    const sub = await p2.evaluate(() => {
        const bar = document.getElementById("tvSubvariantTabsScroll");
        const cs = getComputedStyle(bar);
        const r = bar.getBoundingClientRect();
        const tombol = Array.from(bar.querySelectorAll(".tv-subvariant-btn"));
        const pillAktif = document.querySelector(".tv-operator-pill.active");
        return {
            display: cs.display,
            terlihat: r.height > 0 && cs.display !== "none",
            tinggi: Math.round(r.height),
            lebar: Math.round(r.width),
            isiTeks: bar.textContent.trim().slice(0, 80),
            jumlahTombol: tombol.length,
            labelTombol: tombol.map((t) => t.textContent.trim()),
            // apakah tombol varian punya gaya (bukan tampil polos)?
            gayaTombol: tombol.length ? (() => {
                const c = getComputedStyle(tombol[0]);
                return { bg: c.backgroundColor, warna: c.color, radius: c.borderRadius, tinggi: Math.round(tombol[0].getBoundingClientRect().height) };
            })() : null,
            pillOperatorAktif: pillAktif ? (() => {
                const c = getComputedStyle(pillAktif);
                return { teks: pillAktif.textContent.trim().slice(0, 20), bg: c.backgroundColor, warna: c.color, border: c.borderColor };
            })() : null
        };
    });

    console.log("\n  ══ SUBKATEGORI SETELAH KLIK OPERATOR ══");
    console.log(`    diklik: ${hasilKlik.diklik || hasilKlik.gagal}`);
    console.log(`    display=${sub.display} terlihat=${sub.terlihat} tinggi=${sub.tinggi}px lebar=${sub.lebar}px`);
    console.log(`    isi: "${sub.isiTeks}"`);
    console.log(`    tombol varian: ${sub.jumlahTombol} -> ${JSON.stringify(sub.labelTombol)}`);
    if (sub.gayaTombol) console.log(`    gaya tombol: bg=${sub.gayaTombol.bg} warna=${sub.gayaTombol.warna} radius=${sub.gayaTombol.radius} tinggi=${sub.gayaTombol.tinggi}px`);
    if (sub.pillOperatorAktif) console.log(`    pill operator aktif: "${sub.pillOperatorAktif.teks}" bg=${sub.pillOperatorAktif.bg} warna=${sub.pillOperatorAktif.warna}`);

    // Klik salah satu subkategori dan lihat apakah produk tersaring
    if (sub.jumlahTombol > 1) {
        const sebelum = await p2.evaluate(() => document.querySelectorAll(".tv-data-table tbody tr").length);
        const klikSub = await p2.evaluate(() => {
            const t = document.querySelectorAll(".tv-subvariant-btn");
            const target = t[1];
            const label = target.textContent.trim();
            target.click();
            return label;
        });
        await new Promise((r) => setTimeout(r, 1800));
        const sesudah = await p2.evaluate(() => {
            const aktif = document.querySelector(".tv-subvariant-btn.active");
            const cs = aktif ? getComputedStyle(aktif) : null;
            return {
                baris: document.querySelectorAll(".tv-data-table tbody tr").length,
                aktif: aktif ? aktif.textContent.trim() : null,
                gayaAktif: cs ? { bg: cs.backgroundColor, warna: cs.color } : null
            };
        });
        console.log(`    klik subkategori "${klikSub}": produk ${sebelum} -> ${sesudah.baris} baris`);
        console.log(`    tombol aktif: "${sesudah.aktif}" bg=${sesudah.gayaAktif ? sesudah.gayaAktif.bg : "-"}`);
    }

    await p2.screenshot({ path: "tmp/subkategori.png", fullPage: false });
    await p2.close();
    await b.close();
})();
