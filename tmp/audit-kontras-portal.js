const puppeteer = require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const { startPortalFixture } = require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");

// Audit kontras: semua teks terlihat, dibandingkan dengan latar efektif.
(async () => {
    const f = await startPortalFixture();
    const browser = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox"]
    });

    const halaman = [
        { nama: "login", url: "/portal-reseller", sesi: false },
        { nama: "dashboard", url: "/portal-reseller", sesi: true },
    ];
    const views = ["view-products", "view-deposit", "view-mutations", "view-transactions", "view-tiers", "view-api", "view-settings"];

    const hasil = [];
    for (const h of halaman) {
        const p = await browser.newPage();
        if (h.sesi) {
            await p.evaluateOnNewDocument(() => {
                sessionStorage.setItem("nexshop-reseller-token", "fixture-token");
                sessionStorage.setItem("nexshop-reseller-user", JSON.stringify({ fullname: "Ariel Budi", member_code: "M26001BQCNW46PT" }));
            });
        }
        await p.setViewport({ width: 1440, height: 1000 });
        await p.goto(f.base + h.url, { waitUntil: "networkidle2" });
        await new Promise(r => setTimeout(r, 1500));

        const daftarView = h.sesi ? [null, ...views] : [null];
        for (const v of daftarView) {
            if (v) {
                await p.evaluate(id => document.querySelector(`.tv-nav-link[data-view="${id}"]`)?.click(), v);
                await new Promise(r => setTimeout(r, 700));
            }
            const gagal = await p.evaluate(() => {
                function bgEfektif(el) {
                    let e = el;
                    while (e && e.nodeType === 1) {
                        const c = getComputedStyle(e);
                        // Latar bergradien/gambar: ambil warna pertama yang muncul.
                        const gbr = c.backgroundImage || "";
                        if (gbr && gbr !== "none") {
                            const mm = gbr.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/);
                            if (mm) return [Number(mm[1]), Number(mm[2]), Number(mm[3])];
                        }
                        const bg = c.backgroundColor;
                        const m = bg.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
                        if (m && (m[4] === undefined || Number(m[4]) > 0.5)) return [Number(m[1]), Number(m[2]), Number(m[3])];
                        e = e.parentElement;
                    }
                    return [255, 255, 255];
                }
                function lum(rgb) {
                    const s = rgb.map(v => {
                        const c = v / 255;
                        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
                    });
                    return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
                }
                function rasio(a, b) {
                    const la = lum(a), lb = lum(b);
                    const terang = Math.max(la, lb), gelap = Math.min(la, lb);
                    return (terang + 0.05) / (gelap + 0.05);
                }
                const out = [];
                const jalan = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
                const dilihat = new Set();
                while (jalan.nextNode()) {
                    const node = jalan.currentNode;
                    const teks = (node.textContent || "").trim();
                    if (!teks) continue;
                    const el = node.parentElement;
                    if (!el) continue;
                    const c = getComputedStyle(el);
                    if (c.display === "none" || c.visibility === "hidden" || Number(c.opacity) < 0.5) continue;
                    const r = el.getBoundingClientRect();
                    if (r.width < 4 || r.height < 4) continue;
                    if (dilihat.has(el)) continue;
                    const warna = c.color.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/);
                    if (!warna) continue;
                    const depan = [Number(warna[1]), Number(warna[2]), Number(warna[3])];
                    const belakang = bgEfektif(el);
                    const ukuran = parseFloat(c.fontSize) || 14;
                    const tebal = Number(c.fontWeight) || 400;
                    const besar = ukuran >= 24 || (ukuran >= 18.66 && tebal >= 700);
                    const ambang = besar ? 3 : 4.5;
                    const nilai = rasio(depan, belakang);
                    if (nilai < ambang) {
                        out.push({
                            teks: teks.slice(0, 42),
                            kelas: (el.className || "").toString().slice(0, 40),
                            warna: `rgb(${depan.join(",")})`,
                            latar: `rgb(${belakang.join(",")})`,
                            ukuran,
                            rasio: Number(nilai.toFixed(2))
                        });
                    }
                    dilihat.add(el);
                }
                return out;
            });
            if (gagal.length) {
                gagal.forEach(g => hasil.push(Object.assign({ halaman: (h.nama + (v ? " " + v : "")) }, g)));
            }
        }
        await p.close();
    }

    await browser.close();
    await new Promise(r => f.server.close(r));
    console.log(JSON.stringify({ total: hasil.length, contoh: hasil.slice(0, 40) }, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
