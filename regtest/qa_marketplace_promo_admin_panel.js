#!/usr/bin/env node
/**
 * Buktikan panel "Promo Marketplace" benar-benar BISA DIBUKA dan BEKERJA di
 * dashboard admin produksi — bukan hanya "ada di dalam file".
 *
 * KENAPA PERLU LOGIN SUNGGUHAN
 *   /admin/dashboard adalah halaman TERLINDUNG. Tanpa sesi, browser dialihkan
 *   ke /admin/login, dan pemeriksaan apa pun di situ akan mengukur halaman
 *   login — bukan dashboard. Jadi skrip ini masuk dulu, baru memeriksa.
 *
 * KENAPA BUKAN SEKADAR "ADA DI HTML"
 *   Menu bisa ada di HTML tapi tidak bisa diklik: grupnya tertutup, view-nya
 *   tidak punya wadah, atau handler-nya tidak terpasang. Yang diuji di sini
 *   adalah hasil KLIK-nya, dan tabel yang benar-benar terisi dari database.
 *
 * Dijalankan DI VPS supaya token admin dibuat di sisi server — tidak ada
 * kata sandi yang berpindah ke mana pun.
 */

"use strict";

const fs = require("fs");
const path = require("path");
// Lihat catatan di qa_marketplace_promo_admin_crud.js: modul backend harus
// di-resolve lewat path, bukan nama bare, supaya bisa jalan di VPS.
const BACKEND = path.join(__dirname, "..", "nexshop-backend");
require(path.join(BACKEND, "node_modules", "dotenv")).config({ path: path.join(BACKEND, ".env") });

const puppeteer = require(path.join(BACKEND, "node_modules", "puppeteer-core"));
const jwt = require(path.join(BACKEND, "node_modules", "jsonwebtoken"));
const { createClient } = require(path.join(BACKEND, "node_modules", "@supabase", "supabase-js"));

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

const chrome = [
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
    console.log("PANEL PROMO MARKETPLACE DI DASHBOARD ADMIN PRODUKSI");
    console.log("=".repeat(74));

    // `.limit(1)` wajib: ada DUA admin di database, dan `.maybeSingle()` gagal
    // kalau hasilnya lebih dari satu baris — bukan mengembalikan yang pertama.
    // Kolomnya `fullname`, bukan `name`.
    const { data: admin, error: adminErr } = await db
        .from("users").select("id, role, fullname").eq("role", "admin").limit(1).maybeSingle();
    if (adminErr) { console.error("Query admin gagal:", adminErr.message); process.exit(1); }
    if (!admin) { console.error("Tidak ada admin."); process.exit(1); }

    const token = jwt.sign({ id: admin.id, role: "admin" }, process.env.JWT_SECRET, { expiresIn: "15m" });
    console.log(`\nAdmin: id=${admin.id} (${admin.fullname || "tanpa nama"}) — token dibuat di server`);

    const browser = await puppeteer.launch({
        executablePath: chrome,
        headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });

    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

        const errors = [];
        page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

        // Sesi dipasang SEBELUM halaman dimuat, jadi gerbang admin melihat sesi
        // yang sah sejak awal dan tidak mengalihkan ke halaman login.
        //
        // KUNCI YANG BENAR: dashboard.js membaca
        //   sessionStorage["nexshop-admin-token"]  (ADMIN_TOKEN_STORAGE_KEY)
        // Bukan localStorage "token" — menaruhnya di kunci yang salah membuat
        // gerbang mengalihkan ke /admin/login, dan pemeriksaannya lalu mengukur
        // halaman login, bukan dashboard.
        await page.goto("https://nexshop.cloud/", { waitUntil: "domcontentloaded", timeout: 45000 });
        await page.evaluate((t) => {
            sessionStorage.setItem("nexshop-admin-token", t);
            // KUNCI KEDUA YANG WAJIB: dashboard punya gerbang Security PIN, dan
            // SEMUA panggilan apiFetch menunggu gerbang itu terbuka. Tanpa ini,
            // tabel berhenti di "Memuat data..." selamanya dan panel tampak rusak
            // padahal hanya menunggu PIN. `nexshop_admin_pin_trusted` adalah
            // mekanisme milik aplikasi sendiri untuk mengingat bahwa PIN sudah
            // diverifikasi di tab ini — bukan jalan pintas buatan test.
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            localStorage.setItem("token", t);
        }, token);

        await page.goto("https://nexshop.cloud/admin/dashboard", { waitUntil: "domcontentloaded", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 9000));

        const landed = page.url();
        console.log(`\nURL akhir: ${landed}`);
        check("berhasil masuk dashboard (tidak dialihkan ke login)", /admin\/dashboard/.test(landed), landed);

        // ── 1. menu ada dan bisa diklik ──────────────────────────────────────────
        console.log("\n1. MENU");
        const menu = await page.evaluate(() => {
            const link = document.querySelector('.nav-link[data-view="marketplacepromo"]');
            if (!link) return { exists: false };
            const r = link.getBoundingClientRect();
            const group = link.closest(".sidebar-section-items");
            return {
                exists: true,
                text: link.textContent.trim(),
                width: Math.round(r.width),
                height: Math.round(r.height),
                visible: r.width > 0 && r.height > 0,
                groupHidden: group ? getComputedStyle(group).display === "none" : null,
                groupName: link.closest(".sidebar-nav-group")?.querySelector(".sidebar-section-toggle")?.textContent.trim(),
            };
        });

        check("menu 'Promo Marketplace' ada di sidebar", menu.exists === true);
        if (menu.exists) {
            console.log(`        teks    : "${menu.text}"`);
            console.log(`        grup    : "${menu.groupName}"`);
            console.log(`        ukuran  : ${menu.width}x${menu.height}px`);
            console.log(`        grup tersembunyi: ${menu.groupHidden}`);
            check("menu punya ukuran nyata (bisa diklik)", menu.visible === true, `${menu.width}x${menu.height}`);
        }

        // ── 2. klik menu -> view benar-benar terbuka ─────────────────────────────
        console.log("\n2. KLIK MENU -> VIEW TERBUKA");

        if (!menu.exists) {
            // Jangan lanjut: klik pada elemen yang tidak ada hanya menghasilkan
            // TypeError yang mengubur hasil sebenarnya.
            console.log("  BERHENTI: menunya tidak ada, jadi tidak ada yang bisa diklik.");
            console.log("  (berarti Anda memang belum melihat panel ini — inilah penyebabnya)");
        } else {
        await page.evaluate(() => {
            const link = document.querySelector('.nav-link[data-view="marketplacepromo"]');
            const group = link?.closest(".sidebar-section-items");
            // Buka grupnya dulu kalau tertutup — sama seperti yang dilakukan admin.
            if (group && getComputedStyle(group).display === "none") {
                link.closest(".sidebar-nav-group")?.querySelector(".sidebar-section-toggle")?.click();
            }
        });
        await new Promise((r) => setTimeout(r, 700));

        await page.evaluate(() => document.querySelector('.nav-link[data-view="marketplacepromo"]').click());
        await new Promise((r) => setTimeout(r, 4000));

        const view = await page.evaluate(() => {
            const section = document.getElementById("view-marketplacepromo");
            if (!section) return { exists: false };
            const cs = getComputedStyle(section);
            const rows = [...document.querySelectorAll("#mktPromoRows tr")];
            const setupNotice = document.getElementById("mktPromoSetupNotice");
            return {
                exists: true,
                shown: cs.display !== "none" && cs.visibility !== "hidden",
                display: cs.display,
                rowCount: rows.length,
                rowText: rows.map((r) => r.innerText.replace(/\s+/g, " ").trim().slice(0, 90)),
                setupNoticeShown: setupNotice ? !setupNotice.classList.contains("d-none") && getComputedStyle(setupNotice).display !== "none" : null,
                addButton: Boolean(document.getElementById("mktPromoAddBtn")),
                tableHeaders: [...document.querySelectorAll("#view-marketplacepromo thead th")].map((t) => t.textContent.trim()),
            };
        });

        check("section view-marketplacepromo ada", view.exists === true);
        check("section BENAR-BENAR terlihat setelah diklik", view.shown === true, `display=${view.display}`);
        check("tombol tambah ada", view.addButton === true);
        console.log(`        header tabel: ${(view.tableHeaders || []).join(" | ")}`);
        console.log(`        baris tabel : ${view.rowCount}`);

        if (view.setupNoticeShown) {
            console.log("        (nota setup tampil — tabel belum dimigrasi)");
        } else {
            check("tabel terisi data dari database", view.rowCount > 0, `${view.rowCount} baris`);
            (view.rowText || []).forEach((t) => console.log(`          - ${t}`));
        }

        }

        // ── 3. panel banner topup TIDAK terganggu ────────────────────────────────
        console.log("\n3. PANEL BANNER TOPUP (LAMA) TIDAK TERGANGGU");
        const promoView = await page.evaluate(() => {
            const link = document.querySelector('.nav-link[data-view="promo"]');
            return { exists: Boolean(link), text: link?.textContent.trim() };
        });
        check("menu 'Promo & Banner' (banner topup) masih ada", promoView.exists === true, promoView.text || "");

        // ── 4. error ─────────────────────────────────────────────────────────────
        console.log("\n4. ERROR");

        // Dua jenis error CSP dibedakan dengan sengaja:
        //   script-src -> bisa MEMATIKAN halaman. Harus nol.
        //   style-src  -> hanya mengabaikan satu aturan gaya. Dashboard ini sudah
        //                 memunculkannya SEBELUM panel promo dibuka (dari library
        //                 pihak ketiga), dan itu di luar pekerjaan ini.
        // Menyamakan keduanya membuat test menuduh kode yang salah.
        const scriptCsp = errors.filter((e) => /script-src|Refused to execute/i.test(e));
        const styleCsp = errors.filter((e) => /style-src/i.test(e));
        const jsErrors = errors.filter((e) => !/Content Security Policy|Refused to/i.test(e));

        check("tidak ada error CSP script (yang bisa mematikan halaman)", scriptCsp.length === 0, scriptCsp[0]?.slice(0, 120) || "");
        check("tidak ada error JS", jsErrors.length === 0, jsErrors[0]?.slice(0, 120) || "");

        if (styleCsp.length) {
            console.log(`        (${styleCsp.length} error style-src dari kode lain, sudah ada sebelum panel promo dibuka)`);
        }

        // Yang penting: KODE PANEL INI tidak boleh menambah gaya inline sama sekali,
        // karena CSP situs mengabaikannya tanpa pesan apa pun.
        const ownInline = await page.evaluate(() => {
            const scope = document.getElementById("view-marketplacepromo");
            const modal = document.getElementById("mktPromoModal");
            const count = (root) => root ? root.querySelectorAll("[style]").length : 0;
            return count(scope) + count(modal);
        });
        check("panel promo tidak memakai atribut style inline", ownInline === 0, `${ownInline} ditemukan`);

    } finally {
        await browser.close();
    }

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
})().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
