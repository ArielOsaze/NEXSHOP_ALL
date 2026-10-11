/*
  CARI CARD BERLEBIH & POSISI TIDAK IMBANG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "kenapasih suka banget ama card dan poisisnya ga sesuai ga imbang"

  Pengukuran sebelumnya menemukan:
    - Halaman /reseller: 27 kotak, 21 di antaranya ISINYA CUMA TEKS
    - Kolom dengan ruang kosong 361px, 429px, 207px, bahkan 1180px
    - Wadah 4 anak masing-masing 408px di wadah 408px (tumpang tindih!)

  Skrip ini memeriksa SEMUA halaman portal & dashboard, mencari:

    1. Kotak yang isinya cuma teks -> kotak tidak perlu
       (harus jadi teks biasa, tanpa latar/garis)
    2. Kolom dengan ruang kosong besar -> tidak imbang
    3. Elemen yang saling menumpuk / keluar wadah
    4. Jarak antar elemen yang tidak seragam
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";

const HALAMAN = [
    { nama: "Landing Reseller", url: "/reseller" },
    { nama: "Login Portal", url: "/portal-reseller" },
    { nama: "Docs Reseller", url: "/docs-reseller" },
    { nama: "Marketplace", url: "/marketplace" },
    { nama: "Beranda", url: "/" }
];

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    const semuaTemuan = [];

    for (const h of HALAMAN) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

        console.log(`\n  ${"═".repeat(56)}`);
        console.log(`  ══ ${h.nama}  (${h.url})`);
        console.log(`  ${"═".repeat(56)}\n`);

        try {
            await page.goto(`${BASE}${h.url}`, { waitUntil: "networkidle2", timeout: 45000 });
            await new Promise((r) => setTimeout(r, 2200));

            await page.evaluate(() => {
                document.querySelectorAll("button, a").forEach((el) => {
                    const t = (el.textContent || "").trim().toLowerCase();
                    if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
                });
            });
            await new Promise((r) => setTimeout(r, 1000));

            const hasil = await page.evaluate(() => {
                const tampil = (el) => {
                    const r = el.getBoundingClientRect();
                    const g = getComputedStyle(el);
                    return r.width > 8 && r.height > 8 && g.display !== "none" &&
                           g.visibility !== "hidden" && Number(g.opacity) > 0.1;
                };

                // ══ 1. KOTAK YANG ISINYA CUMA TEKS ══
                const kotakTeks = [];
                for (const el of [...document.querySelectorAll("div, section, article, aside")]) {
                    if (!tampil(el)) continue;
                    const g = getComputedStyle(el);
                    const r = el.getBoundingClientRect();

                    const adaGaris = parseFloat(g.borderTopWidth) > 0.5 || parseFloat(g.borderLeftWidth) > 0.5;
                    const latar = g.backgroundColor;
                    const adaLatar = latar !== "rgba(0, 0, 0, 0)" && latar !== "transparent";
                    const radius = parseFloat(g.borderTopLeftRadius) > 3;

                    if (!(radius && (adaGaris || adaLatar))) continue;
                    if (r.width < 120 || r.height < 55) continue;

                    const teks = (el.innerText || "").trim();
                    const adaInteraktif = el.querySelector("button, input, select, textarea, a[href], img, svg") !== null;
                    const anakKotak = [...el.children].filter((c) => {
                        const gc = getComputedStyle(c);
                        return parseFloat(gc.borderTopLeftRadius) > 3 &&
                               (gc.backgroundColor !== "rgba(0, 0, 0, 0)" || parseFloat(gc.borderTopWidth) > 0.5);
                    }).length;

                    // Kotak yang isinya cuma teks & tidak punya anak kotak
                    if (!adaInteraktif && teks.length > 30 && anakKotak === 0) {
                        kotakTeks.push({
                            kelas: String(el.className || "").slice(0, 56),
                            lebar: Math.round(r.width), tinggi: Math.round(r.height),
                            teks: teks.replace(/\s+/g, " ").slice(0, 80),
                            latar: latar.slice(0, 30),
                            garis: `${g.borderTopWidth} ${g.borderTopColor}`.slice(0, 40)
                        });
                    }
                }

                // ══ 2. KOLOM DENGAN RUANG KOSONG BESAR ══
                const kolomKosong = [];
                for (const el of [...document.querySelectorAll("div, section")]) {
                    const g = getComputedStyle(el);
                    if (g.display !== "grid" && g.display !== "flex") continue;
                    if (!tampil(el)) continue;

                    const r = el.getBoundingClientRect();
                    if (r.width < 400) continue;

                    const anak = [...el.children].filter(tampil);
                    if (anak.length < 2) continue;

                    const lebarAnak = anak.map((a) => Math.round(a.getBoundingClientRect().width));
                    const total = lebarAnak.reduce((s, x) => s + x, 0);
                    const sisa = Math.round(r.width - total);

                    // Ruang kosong > 100px = tidak imbang
                    if (sisa > 100) {
                        kolomKosong.push({
                            kelas: String(el.className || "").slice(0, 50),
                            display: g.display,
                            wadah: Math.round(r.width),
                            jumlahAnak: anak.length,
                            lebarAnak,
                            sisa
                        });
                    }
                }

                // ══ 3. ELEMEN BERTUMPUK / KELUAR WADAH ══
                const tumpuk = [];
                for (const el of [...document.querySelectorAll("div, section, p, h1, h2, h3, table, img, button")]) {
                    if (!tampil(el)) continue;
                    const r = el.getBoundingClientRect();
                    if (r.width < 60) continue;
                    // Lebar anak > lebar induk
                    const induk = el.parentElement;
                    if (induk && tampil(induk)) {
                        const ri = induk.getBoundingClientRect();
                        if (r.width > ri.width + 8 && ri.width > 100) {
                            tumpuk.push({
                                kelas: String(el.className || "").slice(0, 44),
                                lebarAnak: Math.round(r.width),
                                lebarInduk: Math.round(ri.width),
                                kelasInduk: String(induk.className || "").slice(0, 40)
                            });
                        }
                    }
                }

                // ══ 4. JARAK ANTAR ELEMEN (spacing) ══
                const jarak = [];
                const wadah = [...document.querySelectorAll("div, section, form, ul")]
                    .filter((el) => tampil(el) && el.children.length >= 3)
                    .slice(0, 12);

                for (const w of wadah) {
                    const anak = [...w.children].filter(tampil);
                    if (anak.length < 3) continue;
                    const celah = [];
                    for (let i = 0; i < anak.length - 1; i++) {
                        const a = anak[i].getBoundingClientRect();
                        const b = anak[i + 1].getBoundingClientRect();
                        const g = Math.round(b.top - a.bottom);
                        if (g > -50 && g < 300) celah.push(g);
                    }
                    if (celah.length >= 2) {
                        const min = Math.min(...celah), maks = Math.max(...celah);
                        if (maks - min > 20) {
                            jarak.push({
                                kelas: String(w.className || "").slice(0, 44),
                                celah: celah.slice(0, 8),
                                beda: maks - min
                            });
                        }
                    }
                }

                return {
                    kotakTeks: kotakTeks.slice(0, 12),
                    jumlahKotakTeks: kotakTeks.length,
                    kolomKosong: kolomKosong.slice(0, 8),
                    jumlahKolomKosong: kolomKosong.length,
                    tumpuk: tumpuk.slice(0, 8),
                    jarak: jarak.slice(0, 6)
                };
            });

            // ── Laporkan ──
            console.log(`  ── 1. KOTAK YANG ISINYA CUMA TEKS: ${hasil.jumlahKotakTeks} ──`);
            if (hasil.jumlahKotakTeks === 0) console.log(`     ✅ tidak ada`);
            hasil.kotakTeks.forEach((k) => {
                console.log(`     ${String(k.lebar).padStart(4)}x${String(k.tinggi).padStart(3)}  latar ${k.latar}`);
                console.log(`        "${k.teks.slice(0, 66)}"`);
            });

            console.log(`\n  ── 2. KOLOM DENGAN RUANG KOSONG: ${hasil.jumlahKolomKosong} ──`);
            if (hasil.jumlahKolomKosong === 0) console.log(`     ✅ tidak ada`);
            hasil.kolomKosong.forEach((k) => {
                console.log(`     ${k.display} wadah ${k.wadah}px, ${k.jumlahAnak} anak -> sisa ${k.sisa}px`);
                console.log(`        anak: ${k.lebarAnak.join(" + ")}`);
                console.log(`        kelas: ${k.kelas}`);
            });

            console.log(`\n  ── 3. ELEMEN LEBIH LEBAR DARI INDUKNYA: ${hasil.tumpuk.length} ──`);
            if (hasil.tumpuk.length === 0) console.log(`     ✅ tidak ada`);
            hasil.tumpuk.forEach((t) =>
                console.log(`     ${t.lebarAnak}px di induk ${t.lebarInduk}px  <${t.kelas}> dalam <${t.kelasInduk}>`));

            console.log(`\n  ── 4. JARAK TIDAK SERAGAM: ${hasil.jarak.length} ──`);
            if (hasil.jarak.length === 0) console.log(`     ✅ seragam`);
            hasil.jarak.forEach((j) =>
                console.log(`     beda ${j.beda}px  celah: ${j.celah.join(", ")}  <${j.kelas}>`));

            console.log(`\n     📷 tmp/RAPI-${h.nama.replace(/\s+/g, "-")}.png`);
            await page.screenshot({ path: `tmp/RAPI-${h.nama.replace(/\s+/g, "-")}.png` });

            semuaTemuan.push({
                halaman: h.nama, url: h.url,
                kotakTeks: hasil.jumlahKotakTeks,
                kolomKosong: hasil.jumlahKolomKosong,
                lebihLebar: hasil.tumpuk.length,
                jarakTidakSeragam: hasil.jarak.length
            });
        } catch (e) {
            console.log(`  ❌ ${e.message.slice(0, 70)}`);
        }

        await page.close();
    }

    await browser.close();

    // ── Ringkasan ──
    console.log(`\n\n  ${"═".repeat(60)}`);
    console.log(`  ══ RINGKASAN SEMUA HALAMAN`);
    console.log(`  ${"═".repeat(60)}\n`);
    console.log(`  ${"Halaman".padEnd(20)} ${"Kotak teks".padStart(11)} ${"Kolom kosong".padStart(13)} ${"Lebih lebar".padStart(12)} ${"Jarak".padStart(6)}`);
    console.log(`  ${"-".repeat(64)}`);
    semuaTemuan.forEach((s) => {
        console.log(`  ${s.halaman.padEnd(20)} ${String(s.kotakTeks).padStart(11)} ${String(s.kolomKosong).padStart(13)} ${String(s.lebihLebar).padStart(12)} ${String(s.jarakTidakSeragam).padStart(6)}`);
    });
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
