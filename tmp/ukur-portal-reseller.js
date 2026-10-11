/*
  UKUR HALAMAN PORTAL RESELLER — CARI YANG TIDAK RAPI
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "ini juga masih banyak yg ga rapi kelarin setelah kelarin berita,
     warnanya jelek gaenak diliat begitu juga dashboard resellernya
     kenapasih suka banget ama card dan poisisnya ga sesuai ga imbang"

  Yang diukur di halaman SUNGGUHAN (bukan dugaan):

    1. Berapa CARD/kotak yang tampil, dan mana yang isinya cuma teks
       (kotak yang tidak perlu)
    2. Apakah ada elemen yang posisinya tidak seimbang
       (menempel tepi, jarak tidak rata, kolom kosong)
    3. Warna yang dipakai -- kontras teks vs latar (harus >= 4,5:1)
    4. Jarak antar elemen (spacing) -- apakah seragam
    5. Apakah ada yang terpotong / meluber
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";

/** Hitung rasio kontras antara dua warna RGB. */
const kontras = (a, b) => {
    const lum = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const L1 = 0.2126 * lum(a[0]) + 0.7152 * lum(a[1]) + 0.0722 * lum(a[2]);
    const L2 = 0.2126 * lum(b[0]) + 0.7152 * lum(b[1]) + 0.0722 * lum(b[2]);
    return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
};

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    const HALAMAN = [
        { nama: "Login Portal Reseller", url: `${BASE}/portal-reseller` },
        { nama: "Landing Reseller", url: `${BASE}/reseller` },
        { nama: "Portal (dalam)", url: `${BASE}/portal-reseller`, perluMasuk: true }
    ];

    for (const h of HALAMAN) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

        console.log(`\n  ══════════════════════════════════════════════════════`);
        console.log(`  ══ ${h.nama}`);
        console.log(`  ══ ${h.url}`);
        console.log(`  ══════════════════════════════════════════════════════\n`);

        try {
            await page.goto(h.url, { waitUntil: "networkidle2", timeout: 45000 });
            await new Promise((r) => setTimeout(r, 2500));

            // Tutup dialog cookie kalau ada
            await page.evaluate(() => {
                const kata = ["terima semua", "hanya esensial", "accept all", "setuju"];
                document.querySelectorAll("button, a").forEach((el) => {
                    const t = (el.textContent || "").trim().toLowerCase();
                    if (kata.includes(t)) { try { el.click(); } catch (e) {} }
                });
            });
            await new Promise((r) => setTimeout(r, 1200));

            const hasil = await page.evaluate(() => {
                const tampil = (el) => {
                    const r = el.getBoundingClientRect();
                    const g = getComputedStyle(el);
                    return r.width > 8 && r.height > 8 && g.display !== "none" && g.visibility !== "hidden" && Number(g.opacity) > 0.1;
                };

                // ── 1. CARD / KOTAK ──
                const semua = [...document.querySelectorAll("div, section, article, aside")];
                const kartu = [];
                for (const el of semua) {
                    if (!tampil(el)) continue;
                    const g = getComputedStyle(el);
                    const r = el.getBoundingClientRect();
                    const adaGaris = parseFloat(g.borderTopWidth) > 0 || parseFloat(g.borderLeftWidth) > 0;
                    const adaLatar = g.backgroundColor !== "rgba(0, 0, 0, 0)" && g.backgroundColor !== "transparent";
                    const radius = parseFloat(g.borderTopLeftRadius) > 2;

                    // Card = punya latar ATAU garis, dengan radius
                    if ((adaGaris || adaLatar) && radius && r.width > 100 && r.height > 60) {
                        const teks = (el.innerText || "").trim();
                        const adaInteraktif = el.querySelector("button, input, select, textarea, a[href]") !== null;
                        kartu.push({
                            tag: el.tagName.toLowerCase(),
                            kelas: String(el.className || "").slice(0, 60),
                            lebar: Math.round(r.width),
                            tinggi: Math.round(r.height),
                            teks: teks.slice(0, 70),
                            adaInteraktif,
                            isiTeksSaja: !adaInteraktif && teks.length > 20
                        });
                    }
                }

                // ── 2. WARNA ──
                const warna = {};
                const contohTeks = [...document.querySelectorAll("p, span, h1, h2, h3, h4, li, label, a, td, th, div")]
                    .filter((el) => tampil(el) && (el.innerText || "").trim().length > 8)
                    .slice(0, 200);

                const pasangan = [];
                for (const el of contohTeks) {
                    const g = getComputedStyle(el);
                    const w = g.color.match(/\d+/g);
                    if (!w) continue;
                    // Cari latar efektif (telusuri ke atas)
                    let p = el, latar = null;
                    while (p && !latar) {
                        const gl = getComputedStyle(p).backgroundColor;
                        if (gl && gl !== "rgba(0, 0, 0, 0)" && gl !== "transparent") {
                            const m = gl.match(/\d+/g);
                            if (m && m.length >= 3) latar = [Number(m[0]), Number(m[1]), Number(m[2])];
                        }
                        p = p.parentElement;
                    }
                    if (!latar) latar = [255, 255, 255];

                    pasangan.push({
                        teks: (el.innerText || "").trim().slice(0, 50),
                        warna: [Number(w[0]), Number(w[1]), Number(w[2])],
                        latar,
                        ukuran: parseFloat(g.fontSize)
                    });
                }

                // ── 3. POSISI & SPACING ──
                const body = document.body.getBoundingClientRect();
                const menempelTepi = [];
                const meluber = [];

                for (const el of semua) {
                    if (!tampil(el)) continue;
                    const r = el.getBoundingClientRect();
                    if (r.width < 60 || r.height < 30) continue;

                    if (r.left < -2 || r.right > window.innerWidth + 2) {
                        meluber.push({
                            kelas: String(el.className || "").slice(0, 50),
                            kiri: Math.round(r.left), kanan: Math.round(r.right)
                        });
                    }
                    if (r.right > window.innerWidth - 2 && r.width > 200) {
                        menempelTepi.push({
                            kelas: String(el.className || "").slice(0, 50),
                            kanan: Math.round(r.right), lebar: Math.round(r.width)
                        });
                    }
                }

                // ── 4. KOLOM KOSONG / TIDAK SEIMBANG ──
                const kolom = [...document.querySelectorAll("div")]
                    .filter((el) => {
                        const g = getComputedStyle(el);
                        return (g.display === "grid" || g.display === "flex") && tampil(el) &&
                               el.getBoundingClientRect().width > 500;
                    })
                    .slice(0, 20)
                    .map((el) => {
                        const anak = [...el.children].filter(tampil);
                        return {
                            kelas: String(el.className || "").slice(0, 50),
                            display: getComputedStyle(el).display,
                            jumlahAnak: anak.length,
                            lebarAnak: anak.map((a) => Math.round(a.getBoundingClientRect().width)),
                            lebarWadah: Math.round(el.getBoundingClientRect().width)
                        };
                    });

                return {
                    jumlahKartu: kartu.length,
                    kartuTeksSaja: kartu.filter((k) => k.isiTeksSaja),
                    contohKartu: kartu.slice(0, 12),
                    pasangan: pasangan.slice(0, 80),
                    meluber: meluber.slice(0, 8),
                    menempelTepi: menempelTepi.slice(0, 8),
                    kolom,
                    gulirMendatar: document.documentElement.scrollWidth > window.innerWidth + 4,
                    lebarDokumen: document.documentElement.scrollWidth,
                    lebarLayar: window.innerWidth
                };
            });

            // ── Laporkan ──
            console.log(`  ── KOTAK / CARD ──`);
            console.log(`     total kotak tampil : ${hasil.jumlahKartu}`);
            console.log(`     isinya cuma teks   : ${hasil.kartuTeksSaja.length}`);

            if (hasil.kartuTeksSaja.length) {
                console.log(`     ⚠️  kotak yang tidak perlu:`);
                hasil.kartuTeksSaja.slice(0, 6).forEach((k) =>
                    console.log(`        ${k.lebar}x${k.tinggi}  "${k.teks.slice(0, 52)}"`));
            }
            console.log("");

            // ── Kontras ──
            const buruk = [];
            for (const p of hasil.pasangan) {
                const c = kontras(p.warna, p.latar);
                const ambang = p.ukuran >= 18 ? 3.0 : 4.5;
                if (c < ambang) buruk.push({ ...p, rasio: c.toFixed(2), ambang });
            }

            console.log(`  ── WARNA (kontras teks vs latar) ──`);
            console.log(`     teks diperiksa : ${hasil.pasangan.length}`);
            console.log(`     kontras kurang : ${buruk.length}`);

            if (buruk.length) {
                console.log(`     ⚠️  contoh kontras rendah:`);
                buruk.slice(0, 8).forEach((b) =>
                    console.log(`        ${b.rasio}:1 (min ${b.ambang}) ${b.ukuran}px  "${b.teks.slice(0, 44)}"`));
            }
            console.log("");

            // ── Posisi ──
            console.log(`  ── POSISI ──`);
            console.log(`     meluber keluar layar : ${hasil.meluber.length}`);
            hasil.meluber.slice(0, 4).forEach((m) =>
                console.log(`        ${m.kelas}  kiri ${m.kiri} kanan ${m.kanan}`));
            console.log(`     menempel tepi kanan  : ${hasil.menempelTepi.length}`);
            hasil.menempelTepi.slice(0, 4).forEach((m) =>
                console.log(`        ${m.kelas}  lebar ${m.lebar} kanan ${m.kanan}`));
            console.log(`     gulir mendatar       : ${hasil.gulirMendatar ? "ADA ❌" : "tidak ✅"}`);
            console.log(`     lebar dokumen        : ${hasil.lebarDokumen}px (layar ${hasil.lebarLayar}px)`);
            console.log("");

            // ── Kolom ──
            console.log(`  ── KOLOM (apakah seimbang) ──`);
            hasil.kolom.slice(0, 8).forEach((k) => {
                const total = k.lebarAnak.reduce((s, x) => s + x, 0);
                const sisa = k.lebarWadah - total;
                console.log(`     ${k.display} ${k.jumlahAnak} anak, wadah ${k.lebarWadah}px`);
                console.log(`        anak: ${k.lebarAnak.join(" + ")} = ${total}px  (sisa ${sisa}px)`);
                if (sisa > 100) console.log(`        ⚠️  ada ruang kosong ${sisa}px`);
            });
            console.log("");

            const nama2 = `tmp/PORTAL-${h.nama.replace(/\s+/g, "-")}.png`;
            await page.screenshot({ path: nama2, fullPage: false });
            console.log(`     📷 ${nama2}\n`);
        } catch (e) {
            console.log(`  ❌ ${e.message.slice(0, 80)}\n`);
        }

        await page.close();
    }

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
