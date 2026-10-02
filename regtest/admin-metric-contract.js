"use strict";
// Kontrak: kartu "Produk Flash Sale" di overview harus menghitung produk
// yang benar-benar bertanda flash sale.
//
// KENAPA TEST INI ADA
//   Fixture admin dulu mengirim { flash_sale: true } sementara seluruh
//   aplikasi memakai { is_flash_sale } — productController.js (create +
//   update), statsController.js (select), dashboard.js (badge tabel, kartu
//   metrik, filter, form edit), dan script.js storefront. Akibatnya kartu
//   metrik selalu menampilkan 0 di lingkungan uji, dan tidak ada test yang
//   menangkapnya karena semuanya hanya memeriksa tata letak.
//
//   Test ini membandingkan angka yang DIRENDER dengan angka yang benar-benar
//   dikirim server. Kalau nama field di salah satu sisi berubah lagi, test
//   ini gagal — bukan diam-diam menampilkan nol.
const assert = require("assert");
const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");
const { startFixtureServer } = require("./admin-redesign-fixture");

(async () => {
    const f = await startFixtureServer({ role: "admin" });
    const browser = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: true, args: ["--no-sandbox"]
    });
    try {
        const p = await browser.newPage();
        const errors = [];
        p.on("pageerror", e => errors.push(e.message));
        await p.evaluateOnNewDocument(() => {
            sessionStorage.setItem("nexshop-admin-token", "fixture-only");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        });
        await p.setViewport({ width: 1440, height: 1000 });
        await p.goto(f.base + "/admin/dashboard.html", { waitUntil: "networkidle2" });
        await p.waitForFunction(() => document.querySelector("#adminGateOverlay")?.classList.contains("is-open"), { timeout: 20000 });
        await new Promise(r => setTimeout(r, 1200));

        // Yang dikirim server.
        const raw = await p.evaluate(async () => {
            const r = await fetch("/api/products", { headers: { Authorization: "Bearer fixture-only" } });
            return await r.json();
        });

        // Yang dirender dashboard.
        const shown = await p.evaluate(() => ({
            produk: document.getElementById("totalProduk")?.textContent?.trim(),
            flash: document.getElementById("totalFlashSale")?.textContent?.trim(),
            sold: document.getElementById("totalSold")?.textContent?.trim(),
            harga: document.getElementById("totalHarga")?.textContent?.trim(),
        }));

        const expect = {
            produk: String(raw.length),
            flash: String(raw.filter(x => x.is_flash_sale).length),
            sold: String(raw.reduce((n, x) => n + Number(x.sold || 0), 0)),
        };

        assert.ok(expect.flash !== "0", "fixture harus punya minimal satu produk flash sale supaya test ini bermakna");
        assert.equal(shown.produk, expect.produk, `Total Produk: render ${shown.produk}, seharusnya ${expect.produk}`);
        assert.equal(shown.flash, expect.flash, `Produk Flash Sale: render ${shown.flash}, seharusnya ${expect.flash}`);
        assert.equal(shown.sold, expect.sold, `Unit Terjual: render ${shown.sold}, seharusnya ${expect.sold}`);
        assert.match(shown.harga, /^Rp\s?[\d.]+$/, `Total Harga Katalog tidak terformat rupiah: ${shown.harga}`);
        assert.deepEqual(errors, [], "tidak boleh ada error runtime");

        console.log(`PASS admin-metric-contract ${JSON.stringify({ rendered: shown, expected: expect })}`);
    } finally {
        await browser.close();
        await new Promise(r => f.server.close(r));
    }
})().catch(e => { console.error(e); process.exitCode = 1 });
