/*
  UJI LOKAL HALAMAN ARTIKEL — sebelum naik ke produksi
  ═══════════════════════════════════════════════════════════════════════

  CARA KERJA
    Halaman diambil dari server lokal (http://127.0.0.1:8899) supaya
    perubahan yang belum di-deploy bisa diuji. Semua permintaan API
    dialihkan ke produksi (nexshop.cloud) supaya datanya nyata.

  YANG DIPERIKSA
    1. Bilah kemajuan baca (.read-progress) ada dan terisi saat digulir
    2. Tata letak dua kolom: isi artikel + sidebar "Terpopuler"
    3. "Baca Juga" muncul di tengah isi artikel
    4. Kotak penulis muncul
    5. Navigasi artikel sebelum/berikutnya muncul
    6. Sidebar benar-benar terisi berita
    7. Foto utama termuat
    8. Tidak ada galat JavaScript di konsol

  PEMAKAIAN
    node tmp/uji-lokal-artikel.js
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");

const SLUG = process.argv[2] || JSON.parse(fs.readFileSync("tmp/slug-baru.json", "utf8"))[0].slug;

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-http-cache"]
    });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1000 });
    await p.setCacheEnabled(false);

    // Jembatan API (tmp/jembatan-api.js) meneruskan localhost:3000 -> produksi,
    // jadi tidak perlu alihkan permintaan di sini.

    const galat = [];
    p.on("pageerror", (e) => galat.push(String(e.message).slice(0, 140)));
    p.on("console", (m) => {
        if (m.type() === "error" && !/Content Security|net::ERR|favicon/i.test(m.text())) {
            galat.push("console: " + m.text().slice(0, 140));
        }
    });

    console.log(`\n  ═══ UJI LOKAL HALAMAN ARTIKEL ═══`);
    console.log(`  slug: ${SLUG.slice(0, 62)}\n`);

    await p.goto(`http://127.0.0.1:8899/berita-artikel.html?slug=${encodeURIComponent(SLUG)}`, {
        waitUntil: "networkidle2", timeout: 60000
    });
    await new Promise((r) => setTimeout(r, 3500));

    // ── 1. Bilah kemajuan ──
    const progresAda = await p.evaluate(() => !!document.querySelector(".read-progress__fill"));
    await p.evaluate(async () => { for (let i = 0; i < 5; i++) { window.scrollBy(0, 500); await new Promise(r => setTimeout(r, 250)); } });
    await new Promise((r) => setTimeout(r, 800));
    const progresLebar = await p.evaluate(() => {
        const el = document.querySelector(".read-progress__fill");
        return el ? el.style.width : "(tidak ada)";
    });

    // ── 2-7. Elemen portal ──
    const h = await p.evaluate(() => {
        const ada = (s) => !!document.querySelector(s);
        const jumlah = (s) => document.querySelectorAll(s).length;
        const sidebarItem = document.querySelectorAll(".sidebar-popular__item").length;
        const sidebarJudul = (document.querySelector(".sidebar-popular__title") || {}).innerText || "";
        const heroImg = document.querySelector(".article-hero-img-wrap img");
        return {
            judul: ((document.querySelector("h1") || {}).innerText || "").slice(0, 58),
            duaKolom: ada(".article-main") && ada(".article-sidebar"),
            sidebarTampil: (() => { const el = document.querySelector(".article-sidebar"); return el ? getComputedStyle(el).display !== "none" : false; })(),
            sidebarItem,
            sidebarJudul: sidebarJudul.slice(0, 52),
            bacaJuga: jumlah(".baca-juga"),
            bacaJugaLink: ((document.querySelector(".baca-juga a") || {}).innerText || "").slice(0, 52),
            authorBox: ada(".author-box"),
            authorNama: ((document.querySelector(".author-box__name") || {}).innerText || ""),
            navPrevNext: jumlah(".article-nav__link"),
            navPrevJudul: ((document.querySelector(".article-nav__title") || {}).innerText || "").slice(0, 46),
            heroTermuat: heroImg ? (heroImg.complete && heroImg.naturalWidth > 0) : false,
            heroSrc: heroImg ? heroImg.src.slice(-46) : "(tanpa foto)",
            paragraf: document.querySelectorAll(".article-body p").length,
            tagCount: jumlah(".tag-chip")
        };
    });

    console.log(`  judul          : ${h.judul}`);
    console.log(`  dua kolom      : ${h.duaKolom ? "✅ ada" : "❌ TIDAK ADA"} (sidebar tampil: ${h.sidebarTampil ? "ya" : "TIDAK"})`);
    console.log(`  sidebar isi    : ${h.sidebarItem} item — "${h.sidebarJudul}"`);
    console.log(`  baca juga      : ${h.bacaJuga} sisipan ${h.bacaJuga ? `— "${h.bacaJugaLink}"` : ""}`);
    console.log(`  kotak penulis  : ${h.authorBox ? `✅ "${h.authorNama}"` : "❌ TIDAK ADA"}`);
    console.log(`  nav prev/next  : ${h.navPrevNext} tautan ${h.navPrevNext ? `— "${h.navPrevJudul}"` : ""}`);
    console.log(`  foto utama     : ${h.heroTermuat ? "✅ termuat" : "❌ TIDAK TERMUAT"} ${h.heroSrc}`);
    console.log(`  paragraf       : ${h.paragraf} · tag: ${h.tagCount}`);
    console.log(`  bilah progres  : ${progresAda ? "✅ ada" : "❌ TIDAK ADA"} (lebar setelah gulir: ${progresLebar})`);

    await p.screenshot({ path: "tmp/UJI-lokal-artikel.png", fullPage: false });
    console.log(`\n  📷 tmp/UJI-lokal-artikel.png`);

    if (galat.length) {
        console.log(`\n  ⚠️  galat konsol (${galat.length}):`);
        galat.slice(0, 6).forEach((g) => console.log("     " + g));
    } else {
        console.log(`\n  ✅ tanpa galat konsol`);
    }

    await b.close();
})();
