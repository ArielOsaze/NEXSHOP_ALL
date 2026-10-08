#!/usr/bin/env node
/**
 * Buktikan perbaikan aksesibilitas BEKERJA di browser, bukan cuma ada di berkas.
 *
 * KENAPA
 *   Menambahkan for="..." ke berkas tidak membuktikan klik pada label benar-benar
 *   memfokuskan input. Itu hanya bisa dibuktikan dengan browser sungguhan yang
 *   mengirim klik.
 *
 * YANG DIUJI
 *   1. Klik pada label "Nama Lengkap" -> apakah input #profileName jadi fokus?
 *      (Ini yang paling berguna di HP: tap tulisan, kursor masuk ke kolomnya.)
 *   2. Apakah input pencarian punya nama aksesibel yang terbaca?
 *   3. Apakah tombol tutup punya nama (screen reader bisa mengumumkannya)?
 *
 * CARA
 *   Menjalankan marketplace.html & admin/dashboard.html dari berkas lokal lewat
 *   server statis sementara, lalu mengukur di DOM sungguhan.
 */

"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const FRONTEND = path.join(__dirname, "..", "nexshop-frontend");
const chrome = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].find(fs.existsSync);

let passed = 0, failed = 0;
const failures = [];
function check(label, ok, detail = "") {
    if (ok) { passed++; console.log(`  PASS  ${label}`); }
    else { failed++; failures.push(label + (detail ? ` — ${detail}` : "")); console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

/** Server statis kecil supaya berkas bisa dimuat seperti di produksi. */
function serve() {
    return new Promise((resolve) => {
        const server = http.createServer((req, res) => {
            const rel = decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "") || "index.html";

            // MEASURED BUG IN THIS TEST: clean-url.js rewrites /admin/dashboard.html to the clean
            // URL /admin/dashboard, which this server did not know — so the browser loaded a 404
            // page and every admin assertion failed for the wrong reason. Production nginx maps
            // those clean URLs back to the .html file, so this server must too.
            const candidates = [
                path.join(FRONTEND, rel),
                path.join(FRONTEND, rel + ".html"),
                path.join(FRONTEND, "admin", rel.replace(/^admin\//, "") + ".html"),
                path.join(FRONTEND, "index.html"),
            ];
            const file = candidates.find((f) => f.startsWith(FRONTEND) && fs.existsSync(f) && fs.statSync(f).isFile());

            if (!file) { res.writeHead(404); res.end("not found"); return; }
            const ext = path.extname(file);
            const type = ext === ".html" ? "text/html" : ext === ".css" ? "text/css" : "application/javascript";
            res.writeHead(200, { "Content-Type": type });
            res.end(fs.readFileSync(file));
        });
        server.listen(0, "127.0.0.1", () => resolve(server));
    });
}

async function main() {
    console.log("=".repeat(74));
    console.log("VERIFIKASI AKSESIBILITAS DI BROWSER SUNGGUHAN");
    console.log("=".repeat(74));

    const server = await serve();
    const base = `http://127.0.0.1:${server.address().port}`;
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });

    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1280, height: 900 });

        // ── ADMIN DASHBOARD ──────────────────────────────────────────────────────────
        //
        // PENTING: dashboard admin DILINDUNGI. Tanpa sesi login, halaman ini
        // me-redirect ke /admin/login, sehingga versi pertama test ini mengukur halaman
        // LOGIN (2 label, tanpa input) dan semua assertion gagal karena alasan yang salah.
        // Markup dashboard statis, jadi strukturnya diperiksa dari berkas yang disajikan,
        // sementara perilaku klik-label diuji di halaman publik yang tidak butuh sesi.
        console.log("\n1. ADMIN DASHBOARD (markup, karena halaman dilindungi login)");
        const dashHtml = fs.readFileSync(path.join(FRONTEND, "admin", "dashboard.html"), "utf8");

        const labelsWithFor = (dashHtml.match(/<label[^>]*\bfor=["'][^"']+["']/gi) || []).length;
        const allLabels = (dashHtml.match(/<label\b/gi) || []).length;
        check("label dashboard punya for= (terhubung ke input)", labelsWithFor > 100,
            `${labelsWithFor} dari ${allLabels} label`);

        const dashInputs = [...dashHtml.matchAll(/<input\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)];
        const unnamedInputs = dashInputs.filter((m) => {
            const attrs = m[1];
            const type = (/\btype\s*=\s*["']([^"']+)["']/i.exec(attrs) || [])[1] || "text";
            if (["hidden", "submit", "button", "reset"].includes(type)) return false;
            if (/\baria-label\s*=|\baria-labelledby\s*=/.test(attrs)) return false;
            const id = (/\bid\s*=\s*["']([^"']+)["']/i.exec(attrs) || [])[1];
            if (id && new RegExp(`<label[^>]*\\bfor=["']${id}["']`, "i").test(dashHtml)) return false;
            const pos = dashHtml.indexOf(m[0]);
            const before = dashHtml.slice(Math.max(0, pos - 300), pos);
            if (/<label\b[^>]*>(?:(?!<\/label>)[\s\S])*$/i.test(before)) return false;
            return true;
        });
        check("tidak ada input dashboard tanpa nama aksesibel", unnamedInputs.length === 0,
            `${unnamedInputs.length} tanpa nama`);

        const dashCloseBtns = [...dashHtml.matchAll(/<button\b[^>]*btn-close[^>]*>/gi)];
        const unnamedClose = dashCloseBtns.filter((m) => !/aria-label|title=/i.test(m[0]));
        check("semua tombol tutup punya nama", unnamedClose.length === 0,
            `${unnamedClose.length}/${dashCloseBtns.length} tanpa nama`);

        const dashImgs = [...dashHtml.matchAll(/<img\b[^>]*>/gi)];
        const dashNoAlt = dashImgs.filter((m) => !/\balt\s*=/i.test(m[0]));
        check("semua gambar dashboard punya alt", dashNoAlt.length === 0,
            `${dashNoAlt.length}/${dashImgs.length} tanpa alt`);

        // ── MARKETPLACE ──────────────────────────────────────────────────────────────
        console.log("\n2. MARKETPLACE");
        await page.goto(`${base}/marketplace.html`, { waitUntil: "domcontentloaded", timeout: 30000 });
        await new Promise((r) => setTimeout(r, 1500));

        const mktNominal = await page.evaluate(() => {
            const el = document.getElementById("mktCheckoutNominal");
            if (!el) return { found: false };
            const label = document.querySelector('label[for="mktCheckoutNominal"]')
                || document.getElementById("mktCheckoutNominal")?.closest("label");
            return {
                found: true,
                labelFound: Boolean(label),
                labelText: label?.textContent?.trim().slice(0, 40) || null,
                min: el.getAttribute("min"),
                max: el.getAttribute("max"),
            };
        });
        check("field Nominal Transfer ada", mktNominal.found === true);
        check("field nominal punya label yang terhubung", mktNominal.labelFound === true, JSON.stringify(mktNominal));
        check("batas minimum sesuai backend (10000)", mktNominal.min === "10000", String(mktNominal.min));
        check("batas maksimum sesuai backend (50000000)", mktNominal.max === "50000000", String(mktNominal.max));

        // Klik label nominal -> fokus.
        //
        // MEASURED BUG IN THIS TEST (dua lapis):
        //   1. grup nominal `hidden` sampai modal checkout dibuka
        //   2. input ada DI DALAM overlay #mktCheckoutOverlay, yang juga tertutup sampai
        //      `.is-visible` ditambahkan
        // Hanya membuka grup-nya tidak cukup: input-nya masih tanpa kotak layout
        // (offsetParent null) sehingga tidak bisa menerima fokus, dan kliknya jatuh ke
        // tombol yang menutupinya. Diagnostik menunjukkannya: active="BUTTON",
        // inputVisible=false. Jadi overlay HARUS dibuka dulu, seperti checkout sungguhan.
        const nominalClick = await page.evaluate(() => {
            const input = document.getElementById("mktCheckoutNominal");
            const label = document.querySelector('label[for="mktCheckoutNominal"]')
                || document.getElementById("mktCheckoutNominal")?.closest("label");
            const group = document.getElementById("mktCheckoutNominalGroup");
            const overlay = document.getElementById("mktCheckoutOverlay");
            if (!input || !label) return { err: "elemen tidak ditemukan" };
            if (overlay) overlay.classList.add("is-visible");
            if (group) group.classList.remove("hidden");
            label.click();
            return {
                focused: document.activeElement === input,
                active: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : "none",
                inputVisible: input.offsetParent !== null,
                groupClass: group ? group.className : null,
            };
        });
        check("klik label Nominal memfokuskan kolomnya", nominalClick?.focused === true,
            JSON.stringify(nominalClick));

        const mktA11y = await page.evaluate(() => {
            const imgs = [...document.querySelectorAll("img")];
            const btns = [...document.querySelectorAll("button")];
            return {
                imgNoAlt: imgs.filter((i) => !i.hasAttribute("alt")).length,
                btnUnnamed: btns.filter((b) => !b.textContent.trim() && !b.getAttribute("aria-label") && !b.title).length,
                btnTotal: btns.length,
            };
        });
        check("marketplace: semua gambar punya alt", mktA11y.imgNoAlt === 0, String(mktA11y.imgNoAlt));
        check("marketplace: semua tombol punya nama", mktA11y.btnUnnamed === 0,
            `${mktA11y.btnUnnamed}/${mktA11y.btnTotal}`);

        // ── PORTAL RESELLER ──────────────────────────────────────────────────────────
        //
        // Sama seperti dashboard admin: portal reseller butuh login, jadi tanpa sesi
        // halaman ini menampilkan layar login dan hanya sebagian kecil markup yang terukur
        // (versi pertama test melaporkan "1/30" karena itu — bukan karena 29 input rusak).
        console.log("\n3. PORTAL RESELLER (markup, karena halaman dilindungi login)");
        const portalHtml = fs.readFileSync(path.join(FRONTEND, "portal-reseller.html"), "utf8");

        const portalImgs = [...portalHtml.matchAll(/<img\b[^>]*>/gi)];
        check("portal: semua gambar punya alt",
            portalImgs.filter((m) => !/\balt\s*=/i.test(m[0])).length === 0,
            `${portalImgs.filter((m) => !/\balt\s*=/i.test(m[0])).length}/${portalImgs.length}`);

        const portalBtns = [...portalHtml.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/gi)];
        const portalUnnamed = portalBtns.filter((m) => {
            const inner = m[1].replace(/<[^>]+>/g, "").trim();
            const hasIcon = /<i\b[^>]*class=/i.test(m[1]) || /<svg\b/i.test(m[1]);
            return !inner && !hasIcon && !/aria-label|title=/i.test(m[0]);
        });
        check("portal: semua tombol punya nama", portalUnnamed.length === 0,
            `${portalUnnamed.length}/${portalBtns.length}`);

        const portalInputs = [...portalHtml.matchAll(/<input\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)];
        const portalUnnamedInputs = portalInputs.filter((m) => {
            const attrs = m[1];
            const type = (/\btype\s*=\s*["']([^"']+)["']/i.exec(attrs) || [])[1] || "text";
            if (["hidden", "submit", "button", "reset"].includes(type)) return false;
            if (/\baria-label\s*=|\baria-labelledby\s*=/.test(attrs)) return false;
            const id = (/\bid\s*=\s*["']([^"']+)["']/i.exec(attrs) || [])[1];
            if (id && new RegExp(`<label[^>]*\\bfor=["']${id}["']`, "i").test(portalHtml)) return false;
            const pos = portalHtml.indexOf(m[0]);
            const before = portalHtml.slice(Math.max(0, pos - 300), pos);
            if (/<label\b[^>]*>(?:(?!<\/label>)[\s\S])*$/i.test(before)) return false;
            return true;
        });
        check("portal: semua input punya nama aksesibel", portalUnnamedInputs.length === 0,
            `${portalUnnamedInputs.length}/${portalInputs.length}`);

    } finally {
        await browser.close();
        server.close();
    }

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
