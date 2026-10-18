"use strict";
// QA visual Portal Reseller (fixture, tanpa mutasi). Memeriksa tema terang,
// sidebar biru, dan luapan horizontal pada desktop & ponsel.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const puppeteer = require("../node_modules/puppeteer-core");
const { startPortalFixture } = require("./portal-reseller-fixture");

const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find(fs.existsSync);
const OUT = path.join(__dirname, "portal-2026");

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const f = await startPortalFixture();
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
    const errors = [];
    try {
        // ── Halaman akses ──
        const guest = await browser.newPage();
        guest.on("pageerror", e => errors.push(`guest pageerror: ${e.message}`));
        await guest.setViewport({ width: 1440, height: 960 });
        await guest.goto(`${f.base}/portal-reseller`, { waitUntil: "networkidle2" });
        await guest.waitForSelector("#sectionAuth", { visible: true });
        const auth = await guest.evaluate(() => {
            const card = document.querySelector(".tv-auth-card");
            const intro = document.querySelector(".tv-auth-intro");
            return {
                theme: document.documentElement.getAttribute("data-theme"),
                body: getComputedStyle(document.body).backgroundColor,
                card: card ? getComputedStyle(card).backgroundColor : null,
                intro: intro ? getComputedStyle(intro).backgroundColor : null,
                overflow: document.documentElement.scrollWidth - innerWidth
            };
        });
        assert.equal(auth.theme, "light", "portal harus terang");
        assert(auth.overflow <= 1, `login overflow ${auth.overflow}`);
        assert.equal(auth.card, "rgb(255, 255, 255)", `kartu login harus putih, dapat ${auth.card}`);
        await guest.screenshot({ path: path.join(OUT, "login-1440.png") });
        await guest.setViewport({ width: 390, height: 844 });
        await guest.screenshot({ path: path.join(OUT, "login-390.png") });
        assert((await guest.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, "login ponsel overflow");

        // ── Konsol (sesi fixture) ──
        for (const width of [1440, 390]) {
            const page = await browser.newPage();
            page.on("pageerror", e => errors.push(`${width} pageerror: ${e.message}`));
            await page.evaluateOnNewDocument(() => {
                sessionStorage.setItem("nexshop-reseller-token", "fixture-token");
                sessionStorage.setItem("nexshop-reseller-user", JSON.stringify({ fullname: "Ariel Osaze Koinda Budi", email: "mitra@nexshop.test", member_code: "NSX-MTRA-0042" }));
            });
            await page.setViewport({ width, height: width > 700 ? 1000 : 844, deviceScaleFactor: 1 });
            await page.goto(`${f.base}/portal-reseller`, { waitUntil: "networkidle2" });
            await page.waitForFunction(() => {
                const dash = document.getElementById("sectionDashboard");
                return dash && !dash.hidden && getComputedStyle(dash).display !== "none";
            }, { timeout: 20000 });
            await new Promise(r => setTimeout(r, 700));
            const state = await page.evaluate(() => {
                const sb = document.querySelector(".tv-sidebar");
                const top = document.querySelector(".tv-portal-topbar");
                const card = document.querySelector("#view-dashboard .tvd-stat");
                const table = document.querySelector(".tv-data-table thead th");
                return {
                    theme: document.documentElement.getAttribute("data-theme"),
                    sidebar: sb ? getComputedStyle(sb).backgroundImage : null,
                    topbar: top ? getComputedStyle(top).backgroundColor : null,
                    card: card ? getComputedStyle(card).backgroundColor : null,
                    tableHead: table ? getComputedStyle(table).backgroundColor : null,
                    overflow: document.documentElement.scrollWidth - innerWidth,
                    name: document.getElementById("topWidgetFullName")?.textContent.trim(),
                    balance: document.getElementById("topWidgetBalance")?.textContent.trim()
                };
            });
            assert.equal(state.theme, "light", `tema ${width}`);
            assert(state.overflow <= 1, `overflow ${width}: ${state.overflow}`);
            assert.equal(state.card, "rgb(255, 255, 255)", `kartu ${width} harus putih, dapat ${state.card}`);
            if (width === 1440) {
                assert.equal(state.sidebar, "none", `sidebar biru malam solid, dapat ${state.sidebar}`);
                assert.equal(state.topbar, "rgb(255, 255, 255)", `topbar putih, dapat ${state.topbar}`);
                assert.equal(state.tableHead, "rgb(248, 250, 252)", `header tabel terang, dapat ${state.tableHead}`);
                const shell = await page.evaluate(() => ({
                    hello: !!document.querySelector(".tvd-greeting"),
                    stats: document.querySelectorAll("#view-dashboard .tvd-stat").length,
                    statsCols: getComputedStyle(document.querySelector(".tvd-grid4")).gridTemplateColumns,
                    search: !!document.getElementById("tvdSearch"),
                    deposit: (() => { const b = document.querySelector(".tvd-btn-deposit"); return b ? getComputedStyle(b).backgroundColor : null; })(),
                    balance: (() => { const b = document.getElementById("tvdBalanceAmount"); return b ? getComputedStyle(b).color : null; })()
                }));
                assert(shell.hello, "kepala sapaan harus ada");
                assert.equal(shell.stats, 4, "harus ada 4 kartu statistik");
                assert.equal(shell.statsCols.split(" ").length, 2, `statistik 2 kolom, dapat ${shell.statsCols}`);
                assert(shell.search, "pencarian global harus ada");
                assert.equal(shell.deposit, "rgb(14, 106, 155)", `tombol deposit biru, dapat ${shell.deposit}`);
                assert.equal(shell.balance, "rgb(255, 255, 255)", `saldo harus putih di kartu gelap, dapat ${shell.balance}`);
            }
            assert(state.name && !state.name.includes("Memuat"), "nama mitra harus terisi dari overview");
            await page.screenshot({ path: path.join(OUT, `console-${width}.png`), fullPage: false });
            if (width === 1440) {
                await page.screenshot({ path: path.join(OUT, "console-1440-full.png"), fullPage: true });
                // Tabel transaksi: header biru + baris terang (bentuk acuan).
                await page.evaluate(() => document.querySelector('.tv-nav-link[data-view="view-transactions"]')?.click());
                await new Promise(r => setTimeout(r, 700));
                const table = await page.evaluate(() => {
                    const wrap = document.getElementById("view-transactions");
                    const th = wrap?.querySelector(".tv-data-table thead th");
                    return {
                        visible: wrap ? !wrap.hidden && getComputedStyle(wrap).display !== "none" : false,
                        rows: wrap ? wrap.querySelectorAll(".tv-data-table tbody tr").length : 0,
                        headBg: th ? getComputedStyle(th).backgroundColor : null,
                        headColor: th ? getComputedStyle(th).color : null,
                        overflow: document.documentElement.scrollWidth - innerWidth
                    };
                });
                assert(table.visible, "view Transaksi harus tampil");
                assert.equal(table.headBg, "rgb(248, 250, 252)", `header tabel terang, dapat ${table.headBg}`);
                assert.equal(table.headColor, "rgb(100, 116, 139)", "header tabel harus teks abu gelap");
                assert(table.overflow <= 1, `overflow tabel ${table.overflow}`);
                await page.screenshot({ path: path.join(OUT, "transactions-1440.png"), fullPage: false });
            }
            await page.close();
        }
        assert.deepEqual(errors, [], "tidak boleh ada error halaman");
        console.log(JSON.stringify({ ok: true, requests: f.requests.length, unknown: f.unknown, errors }, null, 2));
    } finally {
        await browser.close();
        await new Promise(r => f.server.close(r));
    }
})().catch(e => { console.error(e.stack || e); process.exitCode = 1; });
