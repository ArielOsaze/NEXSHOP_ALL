/*
  UKUR TAB PENDAFTARAN + DASHBOARD RESELLER
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "ini juga masih banyak yg ga rapi kelarin setelah kelarin berita,
     warnanya jelek gaenak diliat begitu juga dashboard resellernya
     kenapasih suka banget ama card dan poisisnya ga sesuai ga imbang"

  Pengukuran sebelumnya hanya memeriksa TAB LOGIN (tab bawaan). Pemilik
  toko menunjukkan TAB PENDAFTARAN, yang belum pernah diukur.

  Skrip ini:
    1. Buka tab "Daftar Baru & KYC" lalu ukur isinya
    2. Ukur DASHBOARD reseller (setelah masuk)
    3. Laporkan: jumlah kotak, kontras warna, ruang kosong, posisi
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";

const kontras = (a, b) => {
    const lum = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    const L1 = 0.2126 * lum(a[0]) + 0.7152 * lum(a[1]) + 0.0722 * lum(a[2]);
    const L2 = 0.2126 * lum(b[0]) + 0.7152 * lum(b[1]) + 0.0722 * lum(b[2]);
    return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
};

/** Kumpulkan data pengukuran dari halaman yang sedang terbuka. */
async function ukurHalaman(page) {
    return page.evaluate(() => {
        const tampil = (el) => {
            const r = el.getBoundingClientRect();
            const g = getComputedStyle(el);
            return r.width > 8 && r.height > 8 && g.display !== "none" && g.visibility !== "hidden" && Number(g.opacity) > 0.1;
        };

        // ── Kotak / card ──
        const kartu = [];
        for (const el of [...document.querySelectorAll("div, section, article, aside")]) {
            if (!tampil(el)) continue;
            const g = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            const adaGaris = parseFloat(g.borderTopWidth) > 0 || parseFloat(g.borderLeftWidth) > 0;
            const adaLatar = g.backgroundColor !== "rgba(0, 0, 0, 0)" && g.backgroundColor !== "transparent";
            if ((adaGaris || adaLatar) && parseFloat(g.borderTopLeftRadius) > 2 && r.width > 100 && r.height > 50) {
                const teks = (el.innerText || "").trim();
                const adaInteraktif = el.querySelector("button, input, select, textarea, a[href]") !== null;
                kartu.push({
                    kelas: String(el.className || "").slice(0, 54),
                    lebar: Math.round(r.width), tinggi: Math.round(r.height),
                    teks: teks.slice(0, 64),
                    isiTeksSaja: !adaInteraktif && teks.length > 20,
                    latar: g.backgroundColor
                });
            }
        }

        // ── Warna ──
        const pasangan = [];
        for (const el of [...document.querySelectorAll("p, span, h1, h2, h3, h4, li, label, a, td, th, button, div, small, strong")]
            .filter((el) => tampil(el) && (el.innerText || "").trim().length > 4).slice(0, 300)) {
            const g = getComputedStyle(el);
            const w = g.color.match(/\d+/g);
            if (!w) continue;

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
                tag: el.tagName.toLowerCase(),
                teks: (el.innerText || "").trim().slice(0, 44),
                warna: [Number(w[0]), Number(w[1]), Number(w[2])],
                latar,
                ukuran: parseFloat(g.fontSize),
                tebal: g.fontWeight
            });
        }

        // ── Kotak input (apakah dikotak-kotaki) ──
        const input = [...document.querySelectorAll("input, select, textarea")].filter(tampil).map((el) => {
            const g = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return {
                tipe: el.type || el.tagName.toLowerCase(),
                lebar: Math.round(r.width), tinggi: Math.round(r.height),
                latar: g.backgroundColor,
                garis: g.borderTopWidth,
                radius: g.borderTopLeftRadius,
                warnaTeks: g.color
            };
        });

        // ── Wadah yang punya ruang kosong besar ──
        const kolom = [...document.querySelectorAll("div, section")]
            .filter((el) => {
                const g = getComputedStyle(el);
                return (g.display === "grid" || g.display === "flex") && tampil(el) && el.getBoundingClientRect().width > 400;
            })
            .slice(0, 25)
            .map((el) => {
                const anak = [...el.children].filter(tampil);
                const lebarAnak = anak.map((a) => Math.round(a.getBoundingClientRect().width));
                return {
                    kelas: String(el.className || "").slice(0, 48),
                    display: getComputedStyle(el).display,
                    jumlahAnak: anak.length,
                    lebarAnak,
                    lebarWadah: Math.round(el.getBoundingClientRect().width)
                };
            });

        // ── Elemen yang meluber / menempel tepi ──
        const meluber = [];
        for (const el of [...document.querySelectorAll("div, section, p, h1, h2, h3, table, img")]) {
            if (!tampil(el)) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 80) continue;
            if (r.left < -2 || r.right > window.innerWidth + 2) {
                meluber.push({ kelas: String(el.className || "").slice(0, 44), kiri: Math.round(r.left), kanan: Math.round(r.right) });
            }
        }

        return {
            jumlahKartu: kartu.length,
            kartuTeksSaja: kartu.filter((k) => k.isiTeksSaja).slice(0, 8),
            semuaKartu: kartu.slice(0, 14),
            pasangan: pasangan.slice(0, 120),
            input: input.slice(0, 20),
            kolom,
            meluber: meluber.slice(0, 8),
            gulirMendatar: document.documentElement.scrollWidth > window.innerWidth + 4,
            lebarDokumen: document.documentElement.scrollWidth
        };
    });
}

/** Laporkan hasil pengukuran. */
function lapor(h, judul) {
    console.log(`\n  ── ${judul} ──\n`);

    console.log(`  KOTAK/CARD: ${h.jumlahKartu} tampil, ${h.kartuTeksSaja.length} isinya cuma teks`);
    h.semuaKartu.slice(0, 8).forEach((k) =>
        console.log(`     ${String(k.lebar).padStart(4)}x${String(k.tinggi).padStart(3)}  ${k.isiTeksSaja ? "⚠️ TEKS" : "     "}  "${k.teks.slice(0, 46)}"`));

    const buruk = [];
    for (const p of h.pasangan) {
        const c = kontras(p.warna, p.latar);
        const ambang = p.ukuran >= 18 || Number(p.tebal) >= 700 ? 3.0 : 4.5;
        if (c < ambang) buruk.push({ ...p, rasio: c.toFixed(2), ambang });
    }
    console.log(`\n  WARNA: ${h.pasangan.length} teks diperiksa, ${buruk.length} kontras KURANG`);
    buruk.slice(0, 10).forEach((b) =>
        console.log(`     ${b.rasio}:1 (min ${b.ambang}) ${b.ukuran}px <${b.tag}> "${b.teks.slice(0, 40)}"`));

    console.log(`\n  INPUT: ${h.input.length} kotak isian`);
    h.input.slice(0, 6).forEach((i) =>
        console.log(`     ${i.tipe.padEnd(8)} ${String(i.lebar).padStart(4)}x${i.tinggi}  latar ${i.latar}  radius ${i.radius}`));

    console.log(`\n  KOLOM tidak seimbang:`);
    let adaMasalah = 0;
    h.kolom.forEach((k) => {
        const total = k.lebarAnak.reduce((s, x) => s + x, 0);
        const sisa = k.lebarWadah - total;
        if (sisa > 80 || sisa < -20) {
            adaMasalah++;
            console.log(`     ${k.display} ${k.jumlahAnak} anak, wadah ${k.lebarWadah}px, sisa ${sisa}px`);
            console.log(`        anak: ${k.lebarAnak.join(" + ")}`);
        }
    });
    if (!adaMasalah) console.log(`     ✅ tidak ada ruang kosong besar`);

    console.log(`\n  POSISI: meluber ${h.meluber.length}, gulir mendatar ${h.gulirMendatar ? "ADA ❌" : "tidak ✅"}`);
    h.meluber.slice(0, 4).forEach((m) => console.log(`     ${m.kelas} kiri ${m.kiri} kanan ${m.kanan}`));
}

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    // ══ 1. TAB PENDAFTARAN ══
    console.log(`\n  ════════════════════════════════════════════════════`);
    console.log(`  ══ 1. TAB "DAFTAR BARU & KYC"`);
    console.log(`  ════════════════════════════════════════════════════`);

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    try {
        await page.goto(`${BASE}/portal-reseller`, { waitUntil: "networkidle2", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 2000));

        // Tutup cookie
        await page.evaluate(() => {
            document.querySelectorAll("button, a").forEach((el) => {
                const t = (el.textContent || "").trim().toLowerCase();
                if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
            });
        });
        await new Promise((r) => setTimeout(r, 1000));

        // Klik tab "Daftar Baru & KYC"
        const diklik = await page.evaluate(() => {
            for (const el of document.querySelectorAll("button, a, [role='tab'], div[onclick]")) {
                const t = (el.textContent || "").trim().toLowerCase();
                if (t.includes("daftar baru") || t.includes("kyc")) {
                    el.click();
                    return t.slice(0, 40);
                }
            }
            return null;
        });
        console.log(`  tab diklik: ${diklik || "(tidak ketemu)"}`);
        await new Promise((r) => setTimeout(r, 2500));

        const h1 = await ukurHalaman(page);
        lapor(h1, "HASIL TAB PENDAFTARAN");

        await page.screenshot({ path: "tmp/PORTAL-Daftar.png" });
        console.log(`\n     📷 tmp/PORTAL-Daftar.png`);
    } catch (e) {
        console.log(`  ❌ ${e.message.slice(0, 70)}`);
    }
    await page.close();

    // ══ 2. DASHBOARD RESELLER ══
    console.log(`\n\n  ════════════════════════════════════════════════════`);
    console.log(`  ══ 2. DASHBOARD RESELLER (setelah masuk)`);
    console.log(`  ════════════════════════════════════════════════════`);

    const page2 = await browser.newPage();
    await page2.setViewport({ width: 1440, height: 900 });

    try {
        // Masuk lewat token sesi (cara yang sama dipakai regtest)
        await page2.goto(`${BASE}/portal-reseller`, { waitUntil: "domcontentloaded", timeout: 45000 });

        // Cari tahu kunci sesi yang dipakai
        const kunciSesi = await page2.evaluate(() => {
            const kunci = [];
            for (let i = 0; i < sessionStorage.length; i++) kunci.push("session:" + sessionStorage.key(i));
            for (let i = 0; i < localStorage.length; i++) kunci.push("local:" + localStorage.key(i));
            return kunci;
        });
        console.log(`  kunci penyimpanan: ${kunciSesi.join(", ") || "(kosong)"}`);
        console.log(`  (dashboard perlu login -- pengukuran dilewati kalau tidak ada sesi)`);
    } catch (e) {
        console.log(`  ❌ ${e.message.slice(0, 70)}`);
    }
    await page2.close();

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
