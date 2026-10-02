"use strict";
// Verifikasi dua hal di MOBILE yang tidak terlihat dari screenshot biasa:
//   1. Badge pintasan "Ctrl + K" harus hilang di layar SENTUH.
//      Puppeteer hanya mengubah lebar viewport; tanpa emulasi sentuh, media
//      query (hover: none) tidak aktif. Jadi test ini WAJIB memanggil
//      setTouchEmulationEnabled + setViewport({isMobile, hasTouch}).
//   2. Kartu metrik di 2 kolom: meter harus terlihat dan catatan tidak
//      terpotong (kliping teks halus yang tidak muncul sebagai overflow).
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
        await p.evaluateOnNewDocument(() => {
            sessionStorage.setItem("nexshop-admin-token", "fixture-only");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        });

        // ── 1. Emulasi ponsel sungguhan (punya sentuh, tidak punya hover) ──
        await p.emulate({
            viewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
            userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        });
        await p.goto(f.base + "/admin/dashboard.html", { waitUntil: "networkidle2" });
        await p.waitForFunction(() => document.querySelector("#adminGateOverlay")?.classList.contains("is-open"), { timeout: 20000 });
        await new Promise(r => setTimeout(r, 1200));

        const touch = await p.evaluate(() => {
            const badge = document.querySelector(".cmd-k-badge");
            const cards = [...document.querySelectorAll(".dashboard-metrics-grid > .card")];
            return {
                hoverNoneMatches: matchMedia("(hover: none)").matches,
                badgeDisplay: badge ? getComputedStyle(badge).display : "no-badge",
                badgeVisible: badge ? badge.getBoundingClientRect().width > 0 : false,
                metricCols: new Set(cards.map(c => Math.round(c.getBoundingClientRect().left))).size,
                cardCount: cards.length,
                // Meter: terlihat + catatan tidak terpotong
                meters: cards.map(c => {
                    const fill = c.querySelector(".metric-meter-fill");
                    const track = c.querySelector(".metric-meter");
                    const note = c.querySelector(".metric-note");
                    const nr = note?.getBoundingClientRect();
                    const cr = c.getBoundingClientRect();
                    return {
                        label: c.querySelector("small")?.textContent?.trim(),
                        fillW: fill ? fill.style.width : null,
                        trackH: track ? Math.round(track.getBoundingClientRect().height) : 0,
                        note: note?.textContent?.trim(),
                        noteClipped: nr ? (nr.right > cr.right + 1 || nr.bottom > cr.bottom + 1) : null,
                        noteScrollOverflow: note ? note.scrollWidth > note.clientWidth + 1 : null,
                        noteLines: note ? Math.round(nr.height / parseFloat(getComputedStyle(note).lineHeight || "14")) : null,
                    };
                }),
                overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
            };
        });

        assert.ok(touch.hoverNoneMatches, "emulasi sentuh tidak aktif — (hover: none) tidak cocok");
        assert.equal(touch.badgeVisible, false, "badge Ctrl+K masih terlihat di layar sentuh");
        assert.equal(touch.cardCount, 4, "harus ada 4 kartu metrik");
        assert.equal(touch.metricCols, 2, `kartu metrik harus 2 kolom di 390px, dapat ${touch.metricCols}`);
        assert.equal(touch.overflow, 0, "tidak boleh ada overflow horizontal");

        for (const m of touch.meters) {
            assert.ok(m.fillW && m.fillW !== "", `${m.label}: lebar meter tidak di-set`);
            assert.equal(m.trackH, 3, `${m.label}: batang meter tidak terlihat (tinggi ${m.trackH})`);
            assert.ok(m.note && m.note !== "—", `${m.label}: catatan masih placeholder`);
            assert.equal(m.noteClipped, false, `${m.label}: catatan terpotong keluar kartu`);
            assert.equal(m.noteScrollOverflow, false, `${m.label}: catatan meluber (${m.note})`);
            assert.ok(m.noteLines <= 2, `${m.label}: catatan ${m.noteLines} baris — terlalu banyak untuk sel 2 kolom`);
        }

        // ── 2. Desktop: badge HARUS tetap ada (ada papan tombol) ──
        const desk = await browser.newPage();
        await desk.evaluateOnNewDocument(() => {
            sessionStorage.setItem("nexshop-admin-token", "fixture-only");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        });
        await desk.setViewport({ width: 1440, height: 1000 });
        await desk.goto(f.base + "/admin/dashboard.html", { waitUntil: "networkidle2" });
        await desk.waitForFunction(() => document.querySelector("#adminGateOverlay")?.classList.contains("is-open"), { timeout: 20000 });
        const deskBadge = await desk.evaluate(() => {
            const b = document.querySelector(".cmd-k-badge");
            return { visible: b ? b.getBoundingClientRect().width > 0 : false, text: b?.textContent?.trim() };
        });
        assert.equal(deskBadge.visible, true, "badge Ctrl+K harus tetap terlihat di desktop");

        console.log("PASS admin-mobile-touch " + JSON.stringify({
            badgeHiddenOnTouch: !touch.badgeVisible,
            badgeVisibleOnDesktop: deskBadge.visible,
            metricColumns: touch.metricCols,
            meters: touch.meters.map(m => ({ label: m.label, w: m.fillW, note: m.note })),
        }));
    } finally {
        await browser.close();
        await new Promise(r => f.server.close(r));
    }
})().catch(e => { console.error(e); process.exitCode = 1 });
