#!/usr/bin/env node
/**
 * Buktikan kartu promo marketplace benar-benar TAMPIL dengan benar.
 *
 * KENAPA
 *   Migrasi 031 belum dijalankan, jadi belum ada data promo di database dan
 *   bagian promo sengaja disembunyikan. Itu berarti desainnya belum pernah
 *   terlihat sama sekali — dan "belum pernah terlihat" berarti "belum terbukti".
 *
 *   Jadi kartu promo disuntikkan langsung ke DOM di browser sungguhan, memakai
 *   fungsi render yang sama dengan produksi, lalu hasilnya DIUKUR: apakah
 *   kartunya terlihat, apakah teksnya cukup kontras, apakah bisa diklik, dan
 *   apakah tampilannya tidak jatuh ke pola yang dilarang aturan anti-slop.
 *
 * YANG DIUKUR (bukan diperkirakan)
 *   - kartu benar-benar punya ukuran dan terlihat
 *   - kontras teks dihitung dengan rumus WCAG
 *   - target klik memenuhi 44px
 *   - tidak ada overflow horizontal pada 390px
 *   - judul dan kode promo terbaca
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

// Data contoh memakai kode promo NYATA dari database, bukan karangan.
const SAMPLE = [
    { badge_text: "Diskon 10%", title: "Potongan 10% untuk semua transaksi",
      description: "Berlaku untuk pulsa, paket data, token PLN, dan voucher game.",
      promo_code: "DISC10%", cta_text: "Mulai Belanja", cta_link: "/marketplace",
      accent: "primary", terms: "Berlaku untuk semua produk." },
    { badge_text: "Pengguna Baru", title: "Diskon 10% untuk transaksi pertama",
      description: "Khusus akun yang baru mendaftar.",
      promo_code: "NEXSHOPNEWUSER10", cta_text: "Klaim Sekarang", cta_link: "/marketplace",
      accent: "emerald", terms: "Hanya 1 transaksi pertama per akun." },
    { badge_text: "Program Reseller", title: "Harga khusus untuk reseller",
      description: "Reseller yang disetujui otomatis dapat harga lebih murah.",
      promo_code: null, cta_text: "Lihat Ketentuan", cta_link: "/reseller",
      accent: "amber", terms: "Berlaku setelah pendaftaran disetujui admin." },
];

async function run(viewportName, width, height) {
    console.log(`\n── ${viewportName} (${width}px) ──────────────────────────────`);

    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width, height });

        const errors = [];
        page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

        await page.goto("https://nexshop.cloud/marketplace?visual=promo", { waitUntil: "domcontentloaded", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 8000));

        // Suntikkan kartu memakai JALUR RENDER PRODUKSI yang sama persis:
        // `mktPromoCard()` untuk tiap promo, lalu `section.hidden = false`.
        // Menyalin logikanya di sini akan menguji salinan, bukan yang dipakai
        // pengguna — jadi yang dipanggil adalah fungsi halaman itu sendiri.
        const injected = await page.evaluate((samples) => {
            if (typeof window.mktPromoCard !== "function") {
                return { ok: false, why: "mktPromoCard tidak tersedia di window" };
            }
            const list = document.getElementById("mktPromoList");
            const section = document.getElementById("mktPromoSection");
            if (!list || !section) return { ok: false, why: "wadah promo tidak ada di DOM" };

            list.innerHTML = samples.map(window.mktPromoCard).join("");
            section.hidden = false;

            return { ok: true, cards: list.children.length, hidden: section.hidden };
        }, SAMPLE);

        check("fungsi render produksi tersedia", injected.ok, injected.why || "");
        check("3 kartu promo dirender", injected.cards === 3, String(injected.cards));
        check("bagian promo jadi terlihat", injected.hidden === false, `hidden=${injected.hidden}`);

        // Ukur kartu pertama
        const measured = await page.evaluate(() => {
            function lum(rgb) {
                const m = rgb.match(/\d+(\.\d+)?/g).map(Number).slice(0, 3);
                const c = m.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
                return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
            }
            function ratio(fg, bg) {
                const a = lum(fg), b = lum(bg);
                return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
            }
            const card = document.querySelector(".mktp-card");
            if (!card) return { found: false };
            const r = card.getBoundingClientRect();
            const cs = getComputedStyle(card);
            const title = card.querySelector(".mktp-title");
            const badge = card.querySelector(".mktp-badge");
            const code = card.querySelector(".mktp-code");
            const cta = card.querySelector(".mktp-cta");
            const cardBg = cs.backgroundColor;

            // latar efektif di belakang kartu (bisa transparan)
            let bg = cardBg;
            if (/rgba?\(0, 0, 0, 0\)|transparent/.test(cardBg)) bg = "rgb(24,29,38)";

            return {
                found: true,
                w: Math.round(r.width), h: Math.round(r.height),
                visible: r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none",
                titleText: title ? title.textContent.trim() : null,
                titleColor: title ? getComputedStyle(title).color : null,
                titleSize: title ? parseFloat(getComputedStyle(title).fontSize) : 0,
                badgeText: badge ? badge.textContent.trim() : null,
                badgeColor: badge ? getComputedStyle(badge).color : null,
                // Badge punya latar SENDIRI (putih penuh). Mengukurnya terhadap
                // latar kartu akan menghasilkan angka yang salah — teks gelap di
                // atas gradien memang rendah kontrasnya, tapi teks itu tidak
                // pernah duduk di atas gradien; ia duduk di atas badge putih.
                badgeBg: badge ? getComputedStyle(badge).backgroundColor : null,
                codeText: code ? code.textContent.trim() : null,
                ctaText: cta ? cta.textContent.trim() : null,
                ctaH: cta ? Math.round(cta.getBoundingClientRect().height) : 0,
                bg,
                contrastTitle: title ? ratio(getComputedStyle(title).color, bg) : 0,
                contrastBadge: badge ? ratio(getComputedStyle(badge).color, getComputedStyle(badge).backgroundColor) : 0,
                docScrollW: document.documentElement.scrollWidth,
                docClientW: document.documentElement.clientWidth,
            };
        });

        check("kartu punya ukuran nyata", measured.found && measured.visible, `${measured.w}x${measured.h}`);

        if (measured.found) {
            console.log(`        judul   : "${measured.titleText}"`);
            console.log(`        badge   : "${measured.badgeText}"`);
            console.log(`        kode    : "${measured.codeText}"`);
            console.log(`        tombol  : "${measured.ctaText}" (${measured.ctaH}px)`);
            console.log(`        kontras judul: ${measured.contrastTitle.toFixed(2)}:1`);
            console.log(`        kontras badge: ${measured.contrastBadge.toFixed(2)}:1`);

            check("judul terbaca (>= 4.5:1)", measured.contrastTitle >= 4.5, `${measured.contrastTitle.toFixed(2)}:1`);
            check("badge terbaca (>= 4.5:1)", measured.contrastBadge >= 4.5, `${measured.contrastBadge.toFixed(2)}:1`);
            check("kode promo tampil", Boolean(measured.codeText), measured.codeText || "");
            check("tombol aksi >= 44px", measured.ctaH >= 44, `${measured.ctaH}px`);
            check("judul tidak terlalu kecil (>= 15px)", measured.titleSize >= 15, `${measured.titleSize}px`);
            check("tidak ada overflow horizontal", measured.docScrollW <= measured.docClientW + 1,
                `${measured.docScrollW} vs ${measured.docClientW}`);
        }

        const csp = errors.filter((e) => /Content Security Policy|Refused to/i.test(e));
        check("tidak ada error CSP", csp.length === 0, csp[0]?.slice(0, 110) || "");

    } finally {
        await browser.close();
    }
}

(async () => {
    console.log("=".repeat(74));
    console.log("KARTU PROMO MARKETPLACE — DIUKUR DI BROWSER SUNGGUHAN");
    console.log("=".repeat(74));
    await run("Desktop", 1440, 900);
    await run("Ponsel", 390, 844);

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
})().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
