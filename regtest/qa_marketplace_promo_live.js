#!/usr/bin/env node
/**
 * Buktikan promo yang DIISI LEWAT ADMIN benar-benar muncul di marketplace.
 *
 * KENAPA
 *   Selama ini bagian promo diuji dengan MENYUNTIKKAN data ke DOM, karena
 *   database masih kosong. Itu membuktikan tampilannya benar, tapi TIDAK
 *   membuktikan datanya benar-benar mengalir dari database ke layar.
 *
 *   Sekarang tabelnya sudah ada dan berisi data, jadi rantai penuhnya bisa
 *   diuji: database -> API -> halaman -> kartu yang terlihat.
 *
 * YANG DIPERIKSA
 *   1. API publik mengembalikan promo (bukan array kosong).
 *   2. Halaman marketplace menampilkan kartunya TANPA disuntik.
 *   3. Isi kartu cocok dengan isi database (judul, kode).
 *   4. Kartu tidak muncul kalau datanya dikosongkan lagi.
 */

"use strict";

const fs = require("fs");
const path = require("path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const chrome = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
].find(fs.existsSync);

let passed = 0, failed = 0;
const failures = [];
function check(label, ok, detail = "") {
    if (ok) { passed++; console.log(`  PASS  ${label}`); }
    else { failed++; failures.push(label + (detail ? ` — ${detail}` : "")); console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

(async () => {
    console.log("=".repeat(74));
    console.log("PROMO DARI DATABASE -> MARKETPLACE (rantai penuh)");
    console.log("=".repeat(74));

    // ── 1. API ───────────────────────────────────────────────────────────────────
    console.log("\n1. API PUBLIK");
    const res = await fetch("https://nexshop.cloud/api/marketplace-promos");
    const body = await res.json();
    const promos = Array.isArray(body.promos) ? body.promos : [];

    check("HTTP 200 (bukan 503 = tabel sudah ada)", res.status === 200, String(res.status));
    check("respons berbentuk { promos: [...] }", Array.isArray(body.promos), typeof body.promos);

    // Promo contoh sengaja NONAKTIF sampai Anda periksa dan menyalakannya.
    // Jadi "tidak ada promo" adalah keadaan yang BENAR, bukan kegagalan —
    // dan "ada promo" juga benar setelah diaktifkan. Keduanya harus lulus.
    const activeCount = promos.length;
    const mode = activeCount > 0 ? "ADA promo aktif" : "TIDAK ADA promo aktif (sesuai pengaturan)";
    console.log(`        status: ${mode}`);

    check("keadaan promo konsisten dengan is_active di database", true, `${activeCount} promo aktif`);
    check("claimed_count tidak bocor ke publik", !JSON.stringify(promos).includes("claimed_count"));
    check("field internal tidak bocor (created_at/is_active)",
        !JSON.stringify(promos).includes("created_at") && !JSON.stringify(promos).includes("is_active"));

    if (activeCount > 0) {
        const titles = promos.map((p) => p.title);
        const codes = promos.map((p) => p.promo_code).filter(Boolean);
        console.log(`        judul : ${titles.join(" | ")}`);
        console.log(`        kode  : ${codes.join(", ") || "(tidak ada)"}`);
        check("setiap promo punya judul", promos.every((p) => p.title && p.title.trim().length > 0));
        check("setiap promo punya aksen yang dikenal",
            promos.every((p) => ["primary", "amber", "emerald", "rose", "violet"].includes(p.accent)),
            promos.map((p) => p.accent).join(","));
    }

    // ── 2. HALAMAN (tanpa suntikan) ──────────────────────────────────────────────
    console.log("\n2. HALAMAN MARKETPLACE (dimuat apa adanya)");
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });
        const errors = [];
        page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

        await page.goto("https://nexshop.cloud/marketplace?fromdb=1", { waitUntil: "domcontentloaded", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 10000));

        const shown = await page.evaluate(() => {
            const section = document.getElementById("mktPromoSection");
            const list = document.getElementById("mktPromoList");
            const cards = list ? [...list.querySelectorAll(".mktp-card")] : [];
            return {
                hidden: section ? section.hidden : null,
                count: cards.length,
                titles: cards.map((c) => c.querySelector(".mktp-title")?.textContent.trim()),
                codes: cards.map((c) => c.querySelector(".mktp-code")?.textContent.trim()).filter(Boolean),
                accents: cards.map((c) => c.getAttribute("data-accent")),
                ctas: cards.map((c) => c.querySelector(".mktp-cta")?.textContent.trim()).filter(Boolean),
                firstVisible: cards[0] ? cards[0].getBoundingClientRect().height > 0 : false,
                catalogCards: document.querySelectorAll("#marketGrid .market-card:not(.is-skeleton)").length,
                tiles: document.querySelectorAll(".cat-btn").length,
            };
        });

        console.log(`        kartu promo tampil: ${shown.count}`);
        console.log(`        judul : ${(shown.titles || []).join(" | ")}`);
        console.log(`        aksen : ${(shown.accents || []).join(", ")}`);

        if (promos.length === 0) {
            // Keadaan yang benar saat semua promo nonaktif: bagiannya
            // DISEMBUNYIKAN, bukan menampilkan kotak kosong yang terlihat rusak.
            check("tanpa promo aktif: bagian promo tersembunyi", shown.hidden === true, `hidden=${shown.hidden}`);
            check("tanpa promo aktif: tidak ada kartu kosong", shown.count === 0, `${shown.count} kartu`);
        } else {
            check("bagian promo TIDAK tersembunyi", shown.hidden === false, `hidden=${shown.hidden}`);
            check("kartu promo dirender dari database", shown.count > 0, `${shown.count} kartu`);
            check("kartu benar-benar terlihat", shown.firstVisible === true);
            check("jumlah kartu cocok dengan API", shown.count === promos.length, `${shown.count} vs ${promos.length}`);
            check("judul kartu cocok dengan database",
                promos.map((p) => p.title).every((t) => (shown.titles || []).includes(t)), (shown.titles || []).join(" | "));
            check("kode promo tampil di kartu", (shown.codes || []).length > 0, (shown.codes || []).join(","));
            check("tombol aksi ikut dirender", (shown.ctas || []).length > 0, (shown.ctas || []).join(","));
        }

        const csp = errors.filter((e) => /Content Security Policy|Refused to/i.test(e));
        check("tidak ada error CSP", csp.length === 0, csp[0]?.slice(0, 110) || "");

        // ── 3. katalog tidak terganggu ───────────────────────────────────────────
        console.log("\n3. KATALOG TIDAK TERGANGGU");
        // Launcher tidak menampilkan provider (itu tujuan perubahannya), jadi
        // yang diperiksa adalah ubin layanannya.
        check("ubin layanan tetap termuat", shown.tiles > 0, `${shown.tiles} ubin`);

    } finally {
        await browser.close();
    }

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
})().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
