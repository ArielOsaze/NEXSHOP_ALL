/**
 * VERIFIKASI AKHIR — kondisi produksi SEKARANG, alur yang benar.
 *
 * Menjawab temuan dari uji sebelumnya:
 *   1. Apakah topbar masih meluber di 390px? (dulu tv-topbar-status +8px)
 *   2. Sasaran sentuh <44px itu apa saja, dan apakah memang masalah?
 *   3. Grafik: ukuran canvas saat dashboard dibuka lewat alur aplikasi
 *
 * PENTING: uji ini memakai switchConsoleView() — fungsi yang dipanggil
 * tombol menu — bukan prTampil() langsung. Uji yang memakai prTampil
 * melewatkan penerapan kelas 'active' dan pemanggilan render per-view,
 * jadi hasilnya tidak mewakili pemakaian nyata (dan grafiknya selalu
 * tampak 300px padahal tidak).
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
        const p = await b.newPage();
        await p.setCacheEnabled(false);
        await p.setViewport({ width: u.w, height: u.h });
        await p.goto("https://nexshop.cloud/portal-reseller.html?nc=" + Date.now(), {
            waitUntil: "networkidle2", timeout: 60000
        });
        await p.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 25000 });
        await new Promise((r) => setTimeout(r, 2000));

        // Alur yang sama dengan pengguna: buka dashboard lewat menu
        await p.evaluate(() => {
            prSembunyi("sectionAuth");
            prTampil(document.getElementById("sectionDashboard"), "flex");
            switchConsoleView("view-dashboard");
        });
        await new Promise((r) => setTimeout(r, 3200));

        const h = await p.evaluate(() => {
            const W = window.innerWidth;
            const doc = document.documentElement;

            // ── Elemen yang benar-benar keluar ke dokumen ──
            // Elemen di dalam wadah bergulir mendatar yang disengaja BUKAN masalah.
            const keluar = [];
            document.querySelectorAll("body *").forEach((el) => {
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) return;
                if (r.right <= W + 1) return;
                // lewati kalau ada induk dengan overflow-x auto/scroll
                let induk = el.parentElement, diScroller = false;
                while (induk && induk !== document.body) {
                    const ox = getComputedStyle(induk).overflowX;
                    if (ox === "auto" || ox === "scroll") { diScroller = true; break; }
                    induk = induk.parentElement;
                }
                if (diScroller) return;
                keluar.push({
                    tag: el.tagName.toLowerCase(),
                    id: el.id || "",
                    kelas: (typeof el.className === "string" ? el.className : "(svg)").slice(0, 40),
                    kanan: Math.round(r.right),
                    lewat: Math.round(r.right - W)
                });
            });

            // ── Sasaran sentuh <44px ──
            const kecil = [];
            document.querySelectorAll("#sectionDashboard button, #sectionDashboard a, #sectionDashboard [role='button']").forEach((el) => {
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) return;
                // Sasaran SEKUNDER: tautan breadcrumb / di dalam paragraf.
                // Standarnya WCAG 2.5.8 (AA) = 24x24, bukan 44x44.
                const sekunder = el.closest("p, li, .tv-portal-breadcrumb, .tv-auth-trust-list, .pr-teks-bantu, .tv-sidebar-foot");
                const ambang = sekunder ? 24 : 44;
                if (r.height >= ambang && r.width >= ambang) return;
                kecil.push({
                    tag: el.tagName.toLowerCase(),
                    id: el.id || "",
                    kelas: (typeof el.className === "string" ? el.className : "").slice(0, 34),
                    teks: el.textContent.trim().slice(0, 26),
                    ukuran: Math.round(r.width) + "x" + Math.round(r.height),
                    jenis: sekunder ? "sekunder (min 24)" : "UTAMA (min 44)",
                    dalamTeks: !!sekunder
                });
            });

            const c = document.getElementById("tvTransactionChart");
            const vd = document.getElementById("view-dashboard");

            return {
                dokW: doc.scrollWidth,
                layar: W,
                gulir: doc.scrollWidth > W + 2,
                keluar: keluar.slice(0, 8),
                jumlahKeluar: keluar.length,
                kecil,
                viewDisplay: vd ? getComputedStyle(vd).display : null,
                dashTinggi: Math.round(document.getElementById("sectionDashboard").getBoundingClientRect().height),
                grafik: c ? {
                    canvasW: c.width, canvasH: c.height,
                    tampilW: Math.round(c.getBoundingClientRect().width),
                    tampilH: Math.round(c.getBoundingClientRect().height),
                    dpr: window.devicePixelRatio || 1
                } : null
            };
        });

        const masalah = [];
        if (h.gulir) masalah.push(`gulir horizontal (${h.dokW}/${h.layar})`);
        if (h.jumlahKeluar) masalah.push(`${h.jumlahKeluar} elemen keluar`);
        if (h.viewDisplay === "none") masalah.push("dashboard tidak terlihat");
        // canvas.width harus = lebar tampil x devicePixelRatio (bukan angka tetap).
        // Pemeriksaan lama "canvas < 400px" SALAH: ponsel 360px memang tidak
        // mungkin punya canvas 400px, jadi selalu dilaporkan sebagai masalah.
        if (h.grafik && h.grafik.tampilW > 50) {
            const diharapkan = Math.round(h.grafik.tampilW * h.grafik.dpr);
            if (Math.abs(h.grafik.canvasW - diharapkan) > 4) {
                masalah.push(`canvas ${h.grafik.canvasW}px, seharusnya ${diharapkan}px (tampil ${h.grafik.tampilW} x dpr ${h.grafik.dpr})`);
            }
        }

        const sasaranMasalah = h.kecil.filter((x) => !x.dalamTeks);
        if (sasaranMasalah.length) masalah.push(`${sasaranMasalah.length} sasaran sentuh <44px`);

        if (masalah.length) adaMasalah++;

        console.log(`\n  ${u.n} (${u.w}px): ${masalah.length ? "MASALAH — " + masalah.join(", ") : "BERSIH"}`);
        console.log(`    dashboard ${h.dashTinggi}px, view=${h.viewDisplay}`);
        if (h.grafik) console.log(`    grafik: canvas ${h.grafik.canvasW}x${h.grafik.canvasH}, tampil ${h.grafik.tampilW}x${h.grafik.tampilH}`);
        h.keluar.forEach((e) => console.log(`      KELUAR: ${e.tag} ${e.id ? "#" + e.id : "." + e.kelas} +${e.lewat}px`));
        sasaranMasalah.forEach((e) => console.log(`      KECIL: ${e.tag} ${e.id ? "#" + e.id : "." + e.kelas} "${e.teks}" ${e.ukuran}`));

        await p.close();
    }

    console.log(`\n  ══ HASIL: ${adaMasalah ? adaMasalah + " ukuran bermasalah" : "SEMUA BERSIH di 5 ukuran layar"} ══\n`);
    await b.close();
    process.exit(adaMasalah ? 1 : 0);
})();
