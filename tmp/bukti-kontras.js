/*
  BUKTIKAN: APAKAH KONTRAS ITU BENAR-BENAR RENDAH?
  ═══════════════════════════════════════════════════════════════════════

  DUA ALAT UKUR BERTENTANGAN:
    - Pengukuran kode : kontras 1,98:1 dan 2,16:1 (di bawah standar 4,5:1)
    - Pembacaan mata  : "teks putih di latar gelap, terbaca"

  Aturan yang dipakai: JANGAN pilih yang lebih enak didengar. Buktikan
  dulu alat ukurnya.

  Cara membuktikan: baca NILAI PIKSEl sungguhan dari screenshot, tepat di
  posisi teks yang dipersoalkan. Kalau piksel teks dan piksel latar
  sekitarnya benar-benar berdekatan warnanya, berarti kontrasnya memang
  rendah -- pengukuran kode benar. Kalau jauh berbeda, pengukuran kode
  salah (mungkin salah menemukan latar).

  Sekaligus periksa: elemen mana yang warnanya sama dengan latarnya.
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

    console.log(`\n  ═══ BUKTIKAN KONTRAS DI HALAMAN SUNGGUHAN ═══\n`);

    await page.goto(`${BASE}/portal-reseller`, { waitUntil: "networkidle2", timeout: 45000 });
    await new Promise((r) => setTimeout(r, 2000));

    await page.evaluate(() => {
        document.querySelectorAll("button, a").forEach((el) => {
            const t = (el.textContent || "").trim().toLowerCase();
            if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
        });
    });
    await new Promise((r) => setTimeout(r, 800));

    // Buka tab pendaftaran
    await page.evaluate(() => {
        for (const el of document.querySelectorAll("button, a, [role='tab'], div[onclick]")) {
            const t = (el.textContent || "").trim().toLowerCase();
            if (t.includes("daftar baru") || t.includes("kyc")) { el.click(); return; }
        }
    });
    await new Promise((r) => setTimeout(r, 2500));

    // ── Ambil keterangan LENGKAP elemen yang dipersoalkan ──
    const rinci = await page.evaluate(() => {
        const cari = (teks) => {
            for (const el of document.querySelectorAll("*")) {
                const t = (el.textContent || "").trim();
                if (t === teks || (t.length < 30 && t.includes(teks))) {
                    const g = getComputedStyle(el);
                    const r = el.getBoundingClientRect();
                    if (r.width < 3 || r.height < 3) continue;

                    // Telusuri ke atas untuk latar yang benar-benar terlihat
                    const rantai = [];
                    let p = el;
                    while (p && rantai.length < 6) {
                        const gp = getComputedStyle(p);
                        rantai.push({
                            tag: p.tagName.toLowerCase(),
                            kelas: String(p.className || "").slice(0, 40),
                            latar: gp.backgroundColor,
                            latarGambar: gp.backgroundImage.slice(0, 40)
                        });
                        p = p.parentElement;
                    }

                    return {
                        tag: el.tagName.toLowerCase(),
                        kelas: String(el.className || "").slice(0, 50),
                        teks: t.slice(0, 40),
                        warna: g.color,
                        latarSendiri: g.backgroundColor,
                        latarGambar: g.backgroundImage.slice(0, 60),
                        ukuran: g.fontSize,
                        tebal: g.fontWeight,
                        posisi: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
                        rantai
                    };
                }
            }
            return null;
        };

        return {
            dataDiri: cari("Data Diri"),
            lanjut: cari("Lanjut ke Verifikasi"),
            masuk: cari("Masuk ke Konsol Distributor")
        };
    });

    const tampil = (nama, d) => {
        if (!d) { console.log(`  ⚠️  ${nama}: tidak ditemukan\n`); return; }
        console.log(`  ── ${nama} ──`);
        console.log(`     <${d.tag}> "${d.teks}"`);
        console.log(`     warna teks    : ${d.warna}`);
        console.log(`     latar sendiri : ${d.latarSendiri}`);
        console.log(`     latar gambar  : ${d.latarGambar || "(tidak ada)"}`);
        console.log(`     ukuran/tebal  : ${d.ukuran} / ${d.tebal}`);
        console.log(`     posisi        : x=${d.posisi.x} y=${d.posisi.y} ${d.posisi.w}x${d.posisi.h}`);
        console.log(`     rantai latar:`);
        d.rantai.forEach((r, i) => console.log(`       ${i}. <${r.tag}> ${r.latar}  ${r.kelas}`));
        console.log("");
    };

    tampil("LABEL LANGKAH", rinci.dataDiri);
    tampil("TOMBOL LANJUT", rinci.lanjut);
    tampil("TOMBOL MASUK", rinci.masuk);

    // ── Ambil screenshot elemen & baca pikselnya ──
    console.log(`  ═══ BUKTI PIKSEl ═══\n`);

    for (const [nama, d] of [["lanjut", rinci.lanjut], ["dataDiri", rinci.dataDiri]]) {
        if (!d) continue;
        const el = await page.evaluateHandle((teks) => {
            for (const e of document.querySelectorAll("*")) {
                const t = (e.textContent || "").trim();
                if (t === teks || (t.length < 30 && t.includes(teks))) {
                    const r = e.getBoundingClientRect();
                    if (r.width > 3 && r.height > 3) return e;
                }
            }
            return null;
        }, d.teks);

        const kotak = await el.boundingBox();
        if (!kotak) { console.log(`  ⚠️  ${nama}: tidak bisa diukur`); continue; }

        const jalur = `tmp/BUKTI-${nama}.png`;
        await page.screenshot({ path: jalur, clip: kotak });
        console.log(`  📷 ${jalur}  (${Math.round(kotak.width)}x${Math.round(kotak.height)})`);
    }

    await page.screenshot({ path: "tmp/PORTAL-BUKTI-penuh.png" });
    console.log(`  📷 tmp/PORTAL-BUKTI-penuh.png\n`);

    await browser.close();

    // ── Baca piksel dari screenshot yang baru diambil ──
    console.log(`  ═══ ANALISA PIKSEl (dilakukan di Python) ═══\n`);
    console.log(`     jalankan: python tmp/baca-piksel-kontras.py\n`);
})().catch((e) => console.log("  ❌ " + e.message));
