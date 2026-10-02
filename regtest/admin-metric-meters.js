"use strict";
// Bukti meter metrik benar-benar terisi dari data, bukan hanya ada di markup.
//
// KENAPA DIPISAH DARI admin-metric-contract.js
//   Test itu menjaga ANGKA besar (total produk, flash sale, unit, harga).
//   Test ini menjaga encoding visual di bawahnya: lebar batang dan catatan
//   pembanding. Keduanya bisa rusak sendiri-sendiri — angka benar tapi
//   meter 0% (mis. id salah) tetap terlihat "berisi" di mata.
const assert = require("assert");
const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");
const { startFixtureServer } = require("./admin-redesign-fixture");

const PAIRS = [
    { fill: "meterProdukAktif", note: "noteProdukAktif", label: "Total Produk" },
    { fill: "meterFlash", note: "noteFlash", label: "Produk Flash Sale" },
    { fill: "meterTerjual", note: "noteTerjual", label: "Unit Terjual" },
    { fill: "meterHarga", note: "noteHarga", label: "Total Harga Katalog" },
];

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

        const meters = await p.evaluate(ids => ids.map(({ fill, note, label }) => {
            const fillEl = document.getElementById(fill);
            const noteEl = document.getElementById(note);
            const track = fillEl?.parentElement;
            return {
                label,
                fillWidth: fillEl ? getComputedStyle(fillEl).width : null,
                trackWidth: track ? getComputedStyle(track).width : null,
                inlineWidth: fillEl ? fillEl.style.width : null,
                note: noteEl ? noteEl.textContent.trim() : null,
                visible: !!(track && track.getBoundingClientRect().height > 0),
            };
        }), PAIRS);

        for (const m of meters) {
            assert.ok(m.fillWidth !== null, `${m.label}: elemen meter tidak ada`);
            assert.ok(m.visible, `${m.label}: meter tidak terlihat (tinggi 0)`);
            assert.ok(m.inlineWidth && m.inlineWidth !== "", `${m.label}: lebar meter tidak pernah di-set JS`);
            assert.ok(m.note && m.note !== "—", `${m.label}: catatan pembanding masih placeholder`);
        }

        // Minimal satu meter harus benar-benar terisi, bukan semua 0%.
        const terisi = meters.filter(m => parseFloat(m.inlineWidth) > 0);
        assert.ok(terisi.length >= 3, `hanya ${terisi.length} dari 4 meter yang terisi: ${JSON.stringify(meters.map(m => [m.label, m.inlineWidth]))}`);

        assert.deepEqual(errors, [], "tidak boleh ada error runtime");

        console.log("PASS admin-metric-meters " + JSON.stringify(meters.map(m => ({
            label: m.label, width: m.inlineWidth, note: m.note
        })), null, 0));
    } finally {
        await browser.close();
        await new Promise(r => f.server.close(r));
    }
})().catch(e => { console.error(e); process.exitCode = 1 });
