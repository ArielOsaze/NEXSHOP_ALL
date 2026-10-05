/* Apakah tab "PLN"/"Pulsa" benar-benar terlihat menumpuk di panel ringkasan,
 * atau hanya terdeteksi karena kotaknya masih ada padahal sudah terpotong?
 *
 * INI PERTANYAAN YANG MENENTUKAN
 *   Test ink membaca piksel glyph di dalam kotak elemen. Kalau elemennya
 *   terpotong oleh wadah bergulir, glyph-nya TIDAK tergambar, jadi tidak
 *   seharusnya dihitung. Kalau glyph-nya benar-benar tergambar di atas teks
 *   panel, itu cacat nyata yang harus diperbaiki.
 *
 * CARA MEMBEDAKAN
 *   Screenshot area yang diperselisihkan, lalu periksa warnanya: teks tab
 *   berwarna gelap, label panel "Tujuan" abu-abu. Kalau di area itu ada
 *   glyph tab, akan terlihat dua warna teks berbeda bertumpuk.
 *   Sekaligus dicatat: elementFromPoint di tengah tab yang "keluar" -
 *   kalau yang mengembalikan adalah elemen lain, berarti tab itu tertutup.
 */
const fs = require("fs");
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(fs.existsSync);

(async () => {
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 240000, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1024, height: 900, deviceScaleFactor: 2 });
    await page.goto("https://nexshop.cloud/marketplace/e-wallet", { waitUntil: "networkidle2", timeout: 120000 });
    await new Promise((r) => setTimeout(r, 4000));

    const out = await page.evaluate(() => {
        const tabs = document.getElementById("mktBuyTabs");
        const dt = [...document.querySelectorAll("dt")].find((d) => /Tujuan/i.test(d.textContent));
        if (!tabs || !dt) return { error: "elemen tidak ditemukan" };

        const tb = tabs.getBoundingClientRect();
        const db = dt.getBoundingClientRect();

        /* Tab mana yang kotaknya menembus area panel? */
        const menembus = [];
        for (const t of tabs.querySelectorAll(".mkt-buy__tab")) {
            const r = t.getBoundingClientRect();
            if (r.right > tb.right + 1) {
                /* Titik uji: bagian tab yang berada DI LUAR wadah gulir. */
                const px = Math.round(tb.right + 4);
                const py = Math.round(r.top + r.height / 2);
                const atPoint = document.elementFromPoint(px, py);
                menembus.push({
                    text: t.textContent.replace(/\s+/g, " ").trim().slice(0, 12),
                    tabRight: Math.round(r.right),
                    barRight: Math.round(tb.right),
                    luar: Math.round(r.right - tb.right),
                    titikUji: { x: px, y: py },
                    elemenDiTitik: atPoint ? `${atPoint.tagName}.${String(atPoint.className || "").split(" ")[0]}` : null
                });
            }
        }

        /* Apakah wadahnya benar-benar memotong? Bandingkan scrollWidth vs
           clientWidth, dan tanyakan gaya efektif overflow-y. */
        const cs = getComputedStyle(tabs);

        return {
            bar: { x: Math.round(tb.left), y: Math.round(tb.top), w: Math.round(tb.width), h: Math.round(tb.height), right: Math.round(tb.right), bottom: Math.round(tb.bottom) },
            dt: { x: Math.round(db.left), y: Math.round(db.top), w: Math.round(db.width), h: Math.round(db.height) },
            overflowX: cs.overflowX, overflowY: cs.overflowY,
            scrollW: tabs.scrollWidth, clientW: tabs.clientWidth,
            menembus,
            /* Berapa banyak piksel yang benar-benar bisa dilihat di luar batas? */
            clipAktif: cs.overflowY === "clip" || cs.overflowY === "hidden"
        };
    });

    console.log(JSON.stringify(out, null, 2));

    /* Potret area perselisihan: tepi kanan bar tab sampai label panel. */
    await page.screenshot({
        path: path.join(__dirname, "tab-area-1024.png"),
        clip: { x: 500, y: 170, width: 260, height: 80 }
    });
    console.log("\nScreenshot area: tab-area-1024.png (x500-760, y170-250)");

    await browser.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
