/**
 * Uji logika subkategori secara langsung.
 *
 * Katalog asli butuh login, jadi tidak bisa diuji lewat alur normal.
 * Skrip ini menyuntikkan data produk BUATAN ke variabel yang sama yang
 * dipakai aplikasi (allProducts), lalu memanggil buildOperatorGrid() dan
 * buildSubvariantsTabs() — fungsi yang sama persis dengan yang dipakai
 * pengguna sungguhan. Jadi hasilnya mewakili perilaku nyata.
 *
 * Yang diperiksa:
 *   1. Operator muncul dan bisa diklik
 *   2. Setelah operator diklik, tab SUBKATEGORI muncul
 *   3. Tombol subkategori bisa diklik dan menyaring produk
 *   4. Tombol yang aktif benar-benar menandai dirinya (gaya berubah)
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

const PRODUK_UJI = [
    // Free Fire: 3 varian berbeda supaya subkategori benar-benar muncul
    { kode_produk: "FF-FAST-10", nama: "Free Fire Fast 10 Diamond", operator: "Free Fire", kategori: "Game", harga_normal: 1500, harga_modal_reseller: 1400, diskon_persen: 5, status: "active" },
    { kode_produk: "FF-FAST-50", nama: "Free Fire Fast 50 Diamond", operator: "Free Fire", kategori: "Game", harga_normal: 7000, harga_modal_reseller: 6600, diskon_persen: 5, status: "active" },
    { kode_produk: "FF-PROMO-10", nama: "Free Fire Promo 10 Diamond", operator: "Free Fire", kategori: "Game", harga_normal: 1400, harga_modal_reseller: 1300, diskon_persen: 5, status: "active" },
    { kode_produk: "FF-MURAH-5", nama: "Free Fire Murah 5 Diamond", operator: "Free Fire", kategori: "Game", harga_normal: 800, harga_modal_reseller: 750, diskon_persen: 5, status: "active" },
    // Operator kedua
    { kode_produk: "ML-FAST-86", nama: "Mobile Legends Fast 86 Diamond", operator: "Mobile Legends", kategori: "Game", harga_normal: 20000, harga_modal_reseller: 19000, diskon_persen: 5, status: "active" },
    { kode_produk: "ML-PROMO-86", nama: "Mobile Legends Promo 86 Diamond", operator: "Mobile Legends", kategori: "Game", harga_normal: 19500, harga_modal_reseller: 18500, diskon_persen: 5, status: "active" },
    { kode_produk: "ML-DENOM-172", nama: "Mobile Legends Denom 172 Diamond", operator: "Mobile Legends", kategori: "Game", harga_normal: 39000, harga_modal_reseller: 37000, diskon_persen: 5, status: "active" }
];

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox"]
    });

    const p = await b.newPage();
    await p.setCacheEnabled(false);
    await p.setViewport({ width: 1440, height: 900 });
    await p.goto("https://nexshop.cloud/portal-reseller.html?nc=" + Date.now(), {
        waitUntil: "networkidle2", timeout: 60000
    });
    await p.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 20000 });
    await new Promise((r) => setTimeout(r, 2000));

    // Buka view produk
    await p.evaluate(() => {
        prSembunyi("sectionAuth");
        prTampil(document.getElementById("sectionDashboard"), "flex");
        switchConsoleView("view-products");
    });
    await new Promise((r) => setTimeout(r, 2000));

    // ── Suntikkan produk uji + jalankan fungsi yang sama ────────────────
    const tahap1 = await p.evaluate((produk) => {
        allProducts.length = 0;
        produk.forEach((x) => allProducts.push(x));
        buildOperatorGrid();
        return {
            jumlahPill: document.querySelectorAll(".tv-operator-pill").length,
            label: Array.from(document.querySelectorAll(".tv-operator-pill")).map((x) => x.textContent.trim().slice(0, 20))
        };
    }, PRODUK_UJI);

    console.log("\n  ══ 1. OPERATOR ══");
    console.log(`    jumlah: ${tahap1.jumlahPill}`);
    console.log(`    label : ${JSON.stringify(tahap1.label)}`);

    // ── Klik operator "Free Fire" ──────────────────────────────────────
    const tahap2 = await p.evaluate(() => {
        const pills = Array.from(document.querySelectorAll(".tv-operator-pill"));
        const target = pills.find((x) => /free fire/i.test(x.textContent));
        if (!target) return { gagal: "operator Free Fire tidak ditemukan" };
        target.click();
        return { diklik: target.textContent.trim() };
    });

    await new Promise((r) => setTimeout(r, 1200));

    const tahap3 = await p.evaluate(() => {
        const bar = document.getElementById("tvSubvariantTabsScroll");
        const cs = getComputedStyle(bar);
        const r = bar.getBoundingClientRect();
        const tombol = Array.from(bar.querySelectorAll(".tv-subvariant-btn"));
        const aktif = document.querySelector(".tv-operator-pill.active");
        return {
            display: cs.display,
            terlihat: r.height > 0 && cs.display !== "none",
            tinggi: Math.round(r.height),
            lebar: Math.round(r.width),
            jumlahTombol: tombol.length,
            label: tombol.map((x) => x.textContent.trim()),
            gayaTombol: tombol.length ? (() => {
                const c = getComputedStyle(tombol[0]);
                const rr = tombol[0].getBoundingClientRect();
                return { bg: c.backgroundColor, warna: c.color, radius: c.borderRadius, tinggi: Math.round(rr.height), padding: c.padding };
            })() : null,
            operatorAktif: aktif ? (() => {
                const c = getComputedStyle(aktif);
                return { teks: aktif.textContent.trim().slice(0, 18), bg: c.backgroundColor, warna: c.color, border: c.borderColor };
            })() : null
        };
    });

    console.log("\n  ══ 2. SUBKATEGORI SETELAH KLIK OPERATOR ══");
    console.log(`    diklik      : ${tahap2.diklik || tahap2.gagal}`);
    console.log(`    terlihat    : ${tahap3.terlihat} (display=${tahap3.display}, tinggi=${tahap3.tinggi}px, lebar=${tahap3.lebar}px)`);
    console.log(`    tombol      : ${tahap3.jumlahTombol} -> ${JSON.stringify(tahap3.label)}`);
    if (tahap3.gayaTombol) console.log(`    gaya tombol : bg=${tahap3.gayaTombol.bg} warna=${tahap3.gayaTombol.warna} radius=${tahap3.gayaTombol.radius} tinggi=${tahap3.gayaTombol.tinggi}px`);
    if (tahap3.operatorAktif) console.log(`    operator aktif: "${tahap3.operatorAktif.teks}" bg=${tahap3.operatorAktif.bg} warna=${tahap3.operatorAktif.warna} border=${tahap3.operatorAktif.border}`);

    // ── Klik subkategori dan lihat penyaringan ─────────────────────────
    if (tahap3.jumlahTombol > 1) {
        const sebelum = await p.evaluate(() => document.querySelectorAll(".tv-data-table tbody tr").length);
        const labelKlik = await p.evaluate(() => {
            const t = document.querySelectorAll(".tv-subvariant-btn");
            const target = t[1];
            const l = target.textContent.trim();
            target.click();
            return l;
        });
        await new Promise((r) => setTimeout(r, 1200));
        const sesudah = await p.evaluate(() => {
            const aktif = document.querySelector(".tv-subvariant-btn.active");
            const cs = aktif ? getComputedStyle(aktif) : null;
            return {
                baris: document.querySelectorAll(".tv-data-table tbody tr").length,
                aktif: aktif ? aktif.textContent.trim() : null,
                gayaAktif: cs ? { bg: cs.backgroundColor, warna: cs.color } : null
            };
        });
        console.log("\n  ══ 3. KLIK SUBKATEGORI ══");
        console.log(`    klik "${labelKlik}": baris produk ${sebelum} -> ${sesudah.baris}`);
        console.log(`    tombol aktif: "${sesudah.aktif}" bg=${sesudah.gayaAktif ? sesudah.gayaAktif.bg : "-"} warna=${sesudah.gayaAktif ? sesudah.gayaAktif.warna : "-"}`);
    }

    await p.screenshot({ path: "tmp/subkategori-uji.png", fullPage: false });
    await p.close();
    await b.close();
})();
