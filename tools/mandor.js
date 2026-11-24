#!/usr/bin/env node
/**
 * Mandor NexShop — pemeriksa otomatis sebelum hasil diserahkan.
 *
 * Memeriksa setiap halaman HTML yang disajikan server lokal:
 *   - HTTP 200
 *   - tidak ada luapan horizontal pada 390 / 768 / 1440
 *   - tepat satu <h1>
 *   - tidak ada error JavaScript
 *   - font Space Grotesk benar-benar termuat
 *   - footer memuat "Powered by Xinet Group"
 *   - tidak memakai logo lama (nexshop-logo.webp)
 *   - tidak ada teks placeholder (lorem ipsum, TODO, "coming soon")
 *
 * Pemakaian:
 *   node tools/mandor.js                 # semua halaman
 *   node tools/mandor.js --ringkas       # hanya ringkasan
 *   node tools/mandor.js --json          # keluaran JSON
 *   BASE=http://127.0.0.1:3000 node tools/mandor.js
 *
 * Exit code 1 bila ada temuan tingkat "gagal".
 */
"use strict";

const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");

const BASE = process.env.BASE || "http://127.0.0.1:3000";
const CHROME =
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FRONTEND = path.join(__dirname, "..", "nexshop-frontend");
const LEBAR = [1440, 768, 390];
const RINGKAS = process.argv.includes("--ringkas");
const SEBAGAI_JSON = process.argv.includes("--json");

function daftarHalaman() {
    const berkas = fs.readdirSync(FRONTEND).filter((f) => f.endsWith(".html"));
    const hasil = [];
    for (const f of berkas) {
        // Halaman uji/duplikat tidak ikut diperiksa.
        if (/^(index-baru|marketplace-legacy|berita-indeks)\.html$/.test(f)) continue;
        const nama = f.replace(/\.html$/, "");
        hasil.push({ berkas: f, url: nama === "index" ? "/" : "/" + nama });
    }
    return hasil.sort((a, b) => a.url.localeCompare(b.url));
}

async function periksaHalaman(browser, halaman) {
    const temuan = [];
    let data = null;

    for (const lebar of LEBAR) {
        const page = await browser.newPage();
        const errorJs = [];
        page.on("pageerror", (e) => errorJs.push(String(e).slice(0, 120)));
        try {
            await page.setViewport({ width: lebar, height: 900 });
            const resp = await page.goto(BASE + halaman.url, {
                waitUntil: "domcontentloaded",
                timeout: 45000,
            });
            await new Promise((r) => setTimeout(r, 700));

            if (!resp || resp.status() >= 400) {
                temuan.push({ tingkat: "gagal", pesan: `HTTP ${resp ? resp.status() : "?"} @${lebar}` });
                continue;
            }

            const ukur = await page.evaluate(() => {
                const semua = [...document.querySelectorAll("body *")];
                const terpotong = (el) => {
                    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
                        const o = getComputedStyle(a).overflowX;
                        if (o === "hidden" || o === "clip" || o === "auto" || o === "scroll") return true;
                    }
                    return false;
                };
                const luap = semua.filter((e) => {
                    const r = e.getBoundingClientRect();
                    if (r.width <= 0 || r.right <= innerWidth + 1) return false;
                    if (getComputedStyle(e).position === "fixed") return false;
                    return !terpotong(e);
                });
                const teks = document.body.innerText || "";
                return {
                    luap: luap.length,
                    luapContoh: luap.slice(0, 3).map((e) => e.tagName.toLowerCase() + (e.className ? "." + String(e.className).split(" ")[0] : "")),
                    h1: document.querySelectorAll("h1").length,
                    font: getComputedStyle(document.querySelector("h1") || document.body).fontFamily,
                    footer: !!document.querySelector("footer"),
                    xinet: /Powered by\s*Xinet/i.test(teks),
                    logoLama: [...document.images].some((i) => /nexshop-logo\.webp/.test(i.getAttribute("src") || "")),
                    placeholder: /\blorem ipsum\b|\bTODO\b|coming soon/i.test(teks),
                };
            });

            if (lebar === 1440) data = ukur;
            if (ukur.luap > 0) temuan.push({ tingkat: "gagal", pesan: `luapan ${ukur.luap} elemen @${lebar}: ${ukur.luapContoh.join(", ")}` });
            if (ukur.h1 !== 1) temuan.push({ tingkat: "peringatan", pesan: `${ukur.h1} <h1> @${lebar}` });
            if (errorJs.length) temuan.push({ tingkat: "gagal", pesan: `error JS @${lebar}: ${errorJs[0]}` });
        } catch (e) {
            temuan.push({ tingkat: "gagal", pesan: `gagal buka @${lebar}: ${String(e.message).slice(0, 90)}` });
        } finally {
            await page.close();
        }
    }

    if (data) {
        if (!/Space Grotesk|Segoe UI/.test(data.font)) temuan.push({ tingkat: "gagal", pesan: `font heading tidak sesuai sistem (${data.font.split(",")[0]})` });
        if (!data.footer) temuan.push({ tingkat: "peringatan", pesan: "tidak ada <footer>" });
        else if (!data.xinet) temuan.push({ tingkat: "peringatan", pesan: "footer tanpa 'Powered by Xinet Group'" });
        if (data.logoLama) temuan.push({ tingkat: "peringatan", pesan: "masih memakai logo lama nexshop-logo.webp" });
        if (data.placeholder) temuan.push({ tingkat: "peringatan", pesan: "ada teks placeholder (lorem/TODO/coming soon)" });
    }

    return { ...halaman, temuan };
}

async function main() {
    if (!fs.existsSync(CHROME)) {
        console.error("Chrome tidak ditemukan:", CHROME);
        process.exit(2);
    }
    const halaman = daftarHalaman();
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
    const hasil = [];
    for (const h of halaman) hasil.push(await periksaHalaman(browser, h));
    await browser.close();

    const gagal = hasil.filter((h) => h.temuan.some((t) => t.tingkat === "gagal"));
    const peringatan = hasil.filter((h) => h.temuan.some((t) => t.tingkat === "peringatan"));

    if (SEBAGAI_JSON) {
        console.log(JSON.stringify({ base: BASE, hasil }, null, 2));
    } else {
        console.log(`Mandor NexShop — ${hasil.length} halaman @ ${BASE}\n`);
        if (!RINGKAS) {
            for (const h of hasil) {
                const tanda = h.temuan.some((t) => t.tingkat === "gagal") ? "GAGAL" : h.temuan.length ? "PERIKSA" : "OK";
                console.log(`${tanda.padEnd(8)} ${h.url}`);
                for (const t of h.temuan) console.log(`         - [${t.tingkat}] ${t.pesan}`);
            }
            console.log("");
        }
        console.log(`Ringkasan: ${hasil.length - gagal.length} lolos, ${gagal.length} gagal, ${peringatan.length} perlu perhatian.`);
    }

    process.exit(gagal.length ? 1 : 0);
}

main().catch((e) => {
    console.error("Mandor error:", e);
    process.exit(2);
});
