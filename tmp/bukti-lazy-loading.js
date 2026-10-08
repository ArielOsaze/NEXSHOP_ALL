/*
  BUKTIKAN: 4 "gambar rusak" itu LAZY LOADING, bukan rusak
  ═══════════════════════════════════════════════════════════════════════

  KENAPA SKRIP INI ADA:

  Dua pengukuran bertentangan:
    - Diukur tanpa scroll : 4 dari 21 gambar "RUSAK"
    - Diuji satu per satu  : SEMUA bisa dimuat (LOAD)

  Penjelasan yang masuk akal: gambar di halaman memakai lazy loading.
  Gambar yang BELUM masuk layar memang belum dimuat, jadi
  `naturalWidth`-nya masih 0 -- dan alat ukurku salah membacanya
  sebagai "rusak".

  CARA MEMBUKTIKANNYA (bukan menebak):
    1. Ukur gambar rusak TANPA scroll        -> kalau lazy, ada yang 0
    2. Scroll sampai bawah halaman
    3. Tunggu semua gambar selesai dimuat
    4. Ukur LAGI -> kalau jadi 0, berarti memang lazy loading

  Kalau setelah scroll masih ada yang 0, baru itu gambar BENAR-BENAR
  rusak dan harus diperbaiki.
*/

const puppeteer = require("puppeteer-core");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    await page.goto("https://nexshop.cloud/berita", { waitUntil: "networkidle2", timeout: 60000 });
    await new Promise((r) => setTimeout(r, 5000));

    const ukur = () => page.evaluate(() => {
        const semua = Array.from(document.querySelectorAll("img"));
        const rusak = semua.filter((g) => !g.complete || g.naturalWidth === 0);
        return {
            total: semua.length,
            rusak: rusak.length,
            detail: rusak.map((g) => ({
                src: g.src.slice(-58),
                lazy: g.getAttribute("loading") || "(tidak diset)",
                // Apakah gambarnya ada di layar atau belum?
                diLayar: (() => {
                    const r = g.getBoundingClientRect();
                    return r.top < window.innerHeight && r.bottom > 0;
                })()
            }))
        };
    });

    // ── 1. TANPA SCROLL ──
    const sebelum = await ukur();
    console.log(`\n  ═══ SEBELUM SCROLL ═══`);
    console.log(`    total: ${sebelum.total}   rusak: ${sebelum.rusak}`);
    sebelum.detail.forEach((d) => console.log(`      • loading="${d.lazy}"  diLayar=${d.diLayar}  ...${d.src}`));

    // ── 2. SCROLL SAMPAI BAWAH ──
    console.log(`\n  ═══ SCROLL SAMPAI BAWAH HALAMAN ═══`);
    await page.evaluate(async () => {
        const tinggi = document.documentElement.scrollHeight;
        for (let y = 0; y < tinggi; y += 400) {
            window.scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 120));
        }
        window.scrollTo(0, document.documentElement.scrollHeight);
    });
    // Tunggu semua gambar selesai (maks 20 detik)
    await page.evaluate(() => Promise.all(
        Array.from(document.querySelectorAll("img"))
            .filter((g) => !g.complete)
            .map((g) => new Promise((r) => {
                g.addEventListener("load", r, { once: true });
                g.addEventListener("error", r, { once: true });
                setTimeout(r, 18000);
            }))
    ));

    // ── 3. SETELAH SCROLL ──
    const sesudah = await ukur();
    console.log(`\n  ═══ SETELAH SCROLL ═══`);
    console.log(`    total: ${sesudah.total}   rusak: ${sesudah.rusak}`);
    sesudah.detail.forEach((d) => console.log(`      • loading="${d.lazy}"  diLayar=${d.diLayar}  ...${d.src}`));

    // ── 4. KESIMPULAN ──
    console.log(`\n  ═══ KESIMPULAN ═══`);
    if (sebelum.rusak > 0 && sesudah.rusak === 0) {
        console.log(`    ✅ TERBUKTI: ${sebelum.rusak} gambar itu LAZY LOADING, bukan rusak.`);
        console.log(`       Sebelum scroll belum dimuat, sesudah scroll semua dimuat.`);
        console.log(`       Pembaca tidak melihat gambar rusak -- browser memuatnya saat`);
        console.log(`       gambar masuk layar. Ini perilaku yang BENAR (menghemat kuota).`);
    } else if (sesudah.rusak > 0) {
        console.log(`    ❌ MASIH ${sesudah.rusak} gambar rusak setelah scroll -- ini NYATA:`);
        sesudah.detail.forEach((d) => console.log(`       ${d.src}`));
    } else {
        console.log(`    ✅ Tidak ada gambar rusak sama sekali (sebelum maupun sesudah scroll).`);
    }

    // ── 5. Jumlah gambar yang akhirnya termuat ──
    const akhir = await page.evaluate(() => {
        const semua = Array.from(document.querySelectorAll("img"));
        return {
            total: semua.length,
            termuat: semua.filter((g) => g.complete && g.naturalWidth > 0).length,
            ukuran: semua.filter((g) => g.complete && g.naturalWidth > 0)
                .map((g) => g.naturalWidth + "x" + g.naturalHeight).slice(0, 6)
        };
    });
    console.log(`\n    gambar termuat: ${akhir.termuat}/${akhir.total}`);
    console.log(`    ukuran contoh : ${akhir.ukuran.join(" · ")}`);

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
