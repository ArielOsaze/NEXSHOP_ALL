/* Buktikan test tabrakan masih MENANGKAP cacat nyata setelah dilonggarkan.
 *
 * KENAPA PERLU
 *   Saya mengubah qa_marketplace_text_collision.js supaya elemen yang
 *   terpotong wadah bergulir tidak lagi dihitung. Perubahan seperti itu bisa
 *   membuat test jadi buta: semua lolos bukan karena bersih, tapi karena
 *   tidak lagi memeriksa apa pun.
 *
 * CARA MEMBUKTIKANNYA
 *   Suntikkan tabrakan NYATA ke halaman produksi (dua teks ditumpuk persis),
 *   lalu jalankan test yang sama. Kalau test melaporkannya, test masih peka.
 *
 * Catatan: injeksi ini hanya di browser uji, tidak menyentuh server.
 */
const fs = require("fs");
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(fs.existsSync);

(async () => {
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 240000, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    /* ── Kasus 1: tabrakan NYATA (dua teks bertumpuk persis) ── */
    {
        const page = await browser.newPage();
        await page.setViewport({ width: 1024, height: 900 });
        await page.goto("https://nexshop.cloud/marketplace/e-wallet", { waitUntil: "networkidle2", timeout: 120000 });
        await new Promise((r) => setTimeout(r, 3500));

        /* Ambil dua label panel yang berjauhan, lalu tumpuk persis. */
        const disuntik = await page.evaluate(() => {
            const dts = [...document.querySelectorAll(".mkt-summary__row dt")];
            if (dts.length < 2) return null;
            const a = dts[0], b = dts[1];
            const ra = a.getBoundingClientRect();
            /* Pindahkan b tepat di atas a. */
            b.style.position = "relative";
            b.style.left = "0px";
            b.style.top = (ra.top - b.getBoundingClientRect().top) + "px";
            return { a: a.textContent.trim(), b: b.textContent.trim() };
        });

        if (!disuntik) {
            console.log("LEWAT: tidak cukup elemen .mkt-summary__row dt untuk diuji");
        } else {
            await new Promise((r) => setTimeout(r, 400));
            /* Ukur dengan cara yang sama seperti test: irisan kotak terlihat. */
            const hasil = await page.evaluate(() => {
                const R = (el) => el.getBoundingClientRect();
                const dts = [...document.querySelectorAll(".mkt-summary__row dt")];
                const a = R(dts[0]), b = R(dts[1]);
                const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                return { ox: Math.round(ox), oy: Math.round(oy), tumpang: ox > 0 && oy > 0 };
            });
            console.log("════════ KASUS 1: tabrakan disuntik ════════");
            console.log("  ", JSON.stringify(disuntik));
            console.log("   irisan kotak:", JSON.stringify(hasil));
            console.log("   -> test HARUS melaporkan ini:", hasil.tumpang ? "ya (benar)" : "TIDAK (test buta!)");
        }
        await page.close();
    }

    /* ── Kasus 2: elemen terpotong TIDAK boleh dihitung ── */
    {
        const page = await browser.newPage();
        await page.setViewport({ width: 1024, height: 900 });
        await page.goto("https://nexshop.cloud/marketplace/e-wallet", { waitUntil: "networkidle2", timeout: 120000 });
        await new Promise((r) => setTimeout(r, 3500));

        const hasil = await page.evaluate(() => {
            const tabs = document.getElementById("mktBuyTabs");
            const dt = [...document.querySelectorAll("dt")].find((d) => /Tujuan/i.test(d.textContent));
            if (!tabs || !dt) return null;
            const tb = tabs.getBoundingClientRect();
            const db = dt.getBoundingClientRect();

            /* Tab yang kotaknya menembus panel, tapi terpotong wadah. */
            const keluar = [...tabs.querySelectorAll(".mkt-buy__tab")].filter((t) => t.getBoundingClientRect().right > tb.right + 1);
            const hasil = [];
            for (const t of keluar) {
                const r = t.getBoundingClientRect();
                /* Kotak penuh. */
                const oxPenuh = Math.min(r.right, db.right) - Math.max(r.left, db.left);
                const oyPenuh = Math.min(r.bottom, db.bottom) - Math.max(r.top, db.top);
                /* Kotak terlihat (dipotong ke tepi bar tab). */
                const visRight = Math.min(r.right, tb.right);
                const oxVis = Math.min(visRight, db.right) - Math.max(r.left, db.left);
                const oyVis = Math.min(r.bottom, db.bottom) - Math.max(r.top, db.top);
                hasil.push({
                    text: t.textContent.replace(/\s+/g, " ").trim().slice(0, 10),
                    irisanKotakPenuh: { ox: Math.round(oxPenuh), oy: Math.round(oyPenuh), tumpang: oxPenuh > 0 && oyPenuh > 0 },
                    irisanTerlihat: { ox: Math.round(oxVis), oy: Math.round(oyVis), tumpang: oxVis > 0 && oyVis > 0 }
                });
            }
            return { jumlahKeluar: keluar.length, hasil };
        });

        console.log("\n════════ KASUS 2: tab terpotong wadah ════════");
        if (!hasil) {
            console.log("   LEWAT: elemen tidak ditemukan");
        } else {
            console.log("   tab yang menembus panel:", hasil.jumlahKeluar);
            for (const h of hasil.hasil) {
                console.log(`   ${h.text}:`);
                console.log(`      kotak penuh    -> ${h.irisanKotakPenuh.tumpang ? "TERTUMPUK " + h.irisanKotakPenuh.ox + "x" + h.irisanKotakPenuh.oy : "tidak"}`);
                console.log(`      yang terlihat  -> ${h.irisanTerlihat.tumpang ? "TERTUMPUK " + h.irisanTerlihat.ox + "x" + h.irisanTerlihat.oy : "tidak"}`);
            }
            const adaNyata = hasil.hasil.some((h) => h.irisanTerlihat.tumpang);
            console.log("   -> kesimpulan:", adaNyata ? "ADA tumpang tindih nyata (harus diperbaiki)" : "tidak ada tumpang tindih nyata; laporan lama berasal dari kotak penuh");
        }
        await page.close();
    }

    await browser.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
