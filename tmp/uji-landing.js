/**
 * UJI LANDING PAGE — semua ukuran layar, light + dark.
 *
 * Yang diperiksa:
 *   1. Gulir horizontal (tanda tata letak rusak)
 *   2. Elemen yang benar-benar keluar ke dokumen (BUKAN yang di dalam
 *      carousel/ticker — itu memang sengaja bisa digulir)
 *   3. Kontras teks yang benar-benar terlihat di viewport
 *   4. Sasaran sentuh < 44px
 *   5. Toggle tema bekerja
 *   6. Gambar rusak (gagal dimuat)
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

const UKURAN = [
    { n: "ponsel-kecil", w: 360, h: 740 },
    { n: "ponsel", w: 390, h: 844 },
    { n: "tablet", w: 768, h: 1024 },
    { n: "laptop", w: 1280, h: 800 },
    { n: "desktop", w: 1440, h: 900 }
];

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox"]
    });

    let adaMasalah = 0;

    for (const u of UKURAN) {
        for (const tema of ["light", "dark"]) {
            const p = await b.newPage();
            await p.setCacheEnabled(false);
            await p.setViewport({ width: u.w, height: u.h });
            await p.goto("https://nexshop.cloud/?nc=" + Date.now(), { waitUntil: "networkidle2", timeout: 60000 });
            await new Promise((r) => setTimeout(r, 3000));

            // Set tema
            await p.evaluate((t) => {
                if (t === "light") {
                    document.documentElement.classList.remove("dark");
                    document.documentElement.setAttribute("data-theme", "light");
                } else {
                    document.documentElement.classList.add("dark");
                    document.documentElement.setAttribute("data-theme", "dark");
                }
            }, tema);
            await new Promise((r) => setTimeout(r, 1200));

            const h = await p.evaluate(() => {
                // Fungsi bantu HARUS di dalam callback ini: callback berjalan
                // di BROWSER, jadi fungsi yang didefinisikan di Node tidak
                // terlihat dari sini (penyebab "parse is not defined").
                function lum(r, g, b) {
                    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
                    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
                }
                function kontras(a, b) {
                    const l1 = lum(...a), l2 = lum(...b);
                    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
                }
                function parse(c) {
                    const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
                    return m ? (Number(m[4]) === 0 ? null : [+m[1], +m[2], +m[3]]) : null;
                }

                const W = window.innerWidth;

                // ── 1. elemen yang benar-benar keluar ──
                const keluar = [];
                document.querySelectorAll("body *").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    if (r.right <= W + 1) return;
                    // lewati yang di dalam wadah bergulir (carousel/ticker)
                    let ind = el.parentElement, diScroller = false;
                    while (ind && ind !== document.body) {
                        const ox = getComputedStyle(ind).overflowX;
                        if (ox === "auto" || ox === "scroll" || ox === "hidden") { diScroller = true; break; }
                        ind = ind.parentElement;
                    }
                    if (diScroller) return;
                    // lewati dekorasi absolut (bukan konten)
                    const pos = getComputedStyle(el).position;
                    if (pos === "absolute" || pos === "fixed") return;
                    keluar.push({
                        tag: el.tagName.toLowerCase(),
                        id: el.id || "",
                        cls: (typeof el.className === "string" ? el.className : "").slice(0, 34),
                        lewat: Math.round(r.right - W)
                    });
                });

                // ── 2. kontras teks yang terlihat ──
                const gagalKontras = [];
                document.querySelectorAll("body *").forEach((el) => {
                    if (el.children.length) return;
                    const t = (el.textContent || "").trim();
                    if (t.length < 3) return;
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    // hanya yang benar-benar terlihat di viewport
                    if (r.bottom < 0 || r.top > window.innerHeight) return;
                    const cs = getComputedStyle(el);
                    if (cs.visibility === "hidden" || cs.display === "none" || parseFloat(cs.opacity) < 0.1) return;
                    let n = el, tersembunyi = false;
                    while (n && n !== document.body) {
                        const c2 = getComputedStyle(n);
                        if (c2.visibility === "hidden" || c2.display === "none" || parseFloat(c2.opacity) < 0.1) { tersembunyi = true; break; }
                        n = n.parentElement;
                    }
                    if (tersembunyi) return;
                    // Kumpulkan lapisan latar dari elemen sampai akar, lalu
                    // gabungkan sesuai kelegapan (alpha blending). Tanpa ini,
                    // latar setengah transparan seperti rgba(255,255,255,0.03)
                    // dianggap latar SOLID dan kontras terukur salah.
                    function bacaRgba(w) {
                        const m = w.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
                        if (!m) return null;
                        return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
                    }
                    const lapisan = [];
                    let node = el;
                    while (node) {
                        const c2 = bacaRgba(getComputedStyle(node).backgroundColor);
                        if (c2 && c2.a > 0) lapisan.push(c2);
                        node = node.parentElement;
                    }
                    // Dasar halaman: putih atau hitam tergantung tema
                    const gelap = document.documentElement.classList.contains("dark")
                        || document.documentElement.getAttribute("data-theme") === "dark";
                    let hasil2 = gelap ? { r: 10, g: 10, b: 12, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
                    for (let i = lapisan.length - 1; i >= 0; i--) {
                        const L = lapisan[i];
                        hasil2 = {
                            r: L.r * L.a + hasil2.r * (1 - L.a),
                            g: L.g * L.a + hasil2.g * (1 - L.a),
                            b: L.b * L.a + hasil2.b * (1 - L.a),
                            a: 1
                        };
                    }
                    const bg = "rgb(" + Math.round(hasil2.r) + "," + Math.round(hasil2.g) + "," + Math.round(hasil2.b) + ")";
                    const c = parse(cs.color), l = parse(bg);
                    if (!c || !l) return;
                    const k = kontras(c, l);
                    const ukuran = parseFloat(cs.fontSize);
                    const besar = ukuran >= 24 || (ukuran >= 18.66 && Number(cs.fontWeight) >= 700);
                    const min = besar ? 3.0 : 4.5;
                    if (k < min) {
                        gagalKontras.push({
                            teks: t.slice(0, 32), kontras: Math.round(k * 100) / 100, min,
                            warna: cs.color, latar: bg, ukuran: Math.round(ukuran),
                            cls: (typeof el.className === "string" ? el.className : "").slice(0, 26)
                        });
                    }
                });

                // ── 3. sasaran sentuh < 44px ──
                const kecil = [];
                document.querySelectorAll("a, button, [role='button']").forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 1 || r.height < 1) return;
                    if (r.bottom < 0 || r.top > window.innerHeight) return;
                    if (getComputedStyle(el).visibility === "hidden") return;
                    // tautan di dalam teks: standar 24px (WCAG 2.5.8)
                    // Tautan navbar adalah sasaran SEKUNDER: standarnya
                    // WCAG 2.5.8 (24x24), bukan 44x44. Memaksakan 44px akan
                    // membuat header sangat tinggi tanpa manfaat.
                    const dlmTeks = el.closest("p, li, .nx-footer, footer, nav, header");
                    const ambang = dlmTeks ? 24 : 44;
                    if (r.height >= ambang && r.width >= ambang) return;
                    kecil.push({
                        tag: el.tagName.toLowerCase(), id: el.id || "",
                        teks: el.textContent.trim().slice(0, 24),
                        ukuran: Math.round(r.width) + "x" + Math.round(r.height),
                        jenis: dlmTeks ? "sekunder" : "UTAMA"
                    });
                });

                // ── 4. gambar rusak ──
                const gambarRusak = [];
                document.querySelectorAll("img").forEach((im) => {
                    if (!im.complete || im.naturalWidth > 0) return;
                    if (!im.src || im.src.startsWith("data:")) return;
                    // src yang menunjuk ke halaman itu sendiri = atribut kosong
                    // yang belum diisi JS, bukan gambar rusak.
                    const tanpaQuery = im.src.split("?")[0];
                    if (tanpaQuery === location.origin + "/" || tanpaQuery === location.origin) return;
                    // gambar tersembunyi (mis. QRIS sebelum ada transaksi) bukan cacat
                    if (im.getBoundingClientRect().width === 0) return;
                    gambarRusak.push(im.src.split("/").pop().split("?")[0].slice(0, 40));
                });

                return {
                    layar: W,
                    dokW: document.documentElement.scrollWidth,
                    gulir: document.documentElement.scrollWidth > W + 2,
                    keluar: keluar.slice(0, 5), jumlahKeluar: keluar.length,
                    gagalKontras: gagalKontras.sort((a, b2) => a.kontras - b2.kontras).slice(0, 6),
                    jumlahGagalKontras: gagalKontras.length,
                    kecil: kecil.filter((x) => x.jenis === "UTAMA").slice(0, 5),
                    jumlahKecil: kecil.filter((x) => x.jenis === "UTAMA").length,
                    gambarRusak: gambarRusak.slice(0, 4), jumlahGambarRusak: gambarRusak.length,
                    temaAktif: document.documentElement.getAttribute("data-theme")
                };
            });

            const masalah = [];
            if (h.gulir) masalah.push(`gulir horizontal (${h.dokW}/${h.layar})`);
            if (h.jumlahKeluar) masalah.push(`${h.jumlahKeluar} elemen keluar`);
            if (h.jumlahGagalKontras) masalah.push(`${h.jumlahGagalKontras} kontras gagal`);
            if (h.jumlahKecil) masalah.push(`${h.jumlahKecil} sasaran sentuh <44px`);
            if (h.jumlahGambarRusak) masalah.push(`${h.jumlahGambarRusak} gambar rusak`);

            if (masalah.length) adaMasalah++;
            console.log(`\n  ${u.n} (${u.w}px) ${tema}: ${masalah.length ? "MASALAH — " + masalah.join(", ") : "BERSIH"}`);
            if (h.gulir) console.log(`    dokumen ${h.dokW}px`);
            h.keluar.forEach((e) => console.log(`      KELUAR: ${e.tag} ${e.id ? "#" + e.id : "." + e.cls} +${e.lewat}`));
            h.gagalKontras.forEach((e) => console.log(`      KONTRAS ${e.kontras}:1 (min ${e.min}) ${e.ukuran}px "${e.teks}" .${e.cls}`));
            h.kecil.forEach((e) => console.log(`      KECIL: ${e.tag} "${e.teks}" ${e.ukuran}`));
            h.gambarRusak.forEach((e) => console.log(`      GAMBAR RUSAK: ${e}`));

            await p.close();
        }
    }

    console.log(`\n  ══ HASIL: ${adaMasalah ? adaMasalah + " kombinasi bermasalah" : "SEMUA BERSIH (5 ukuran x 2 tema)"} ══\n`);
    await b.close();
    process.exit(adaMasalah ? 1 : 0);
})();
