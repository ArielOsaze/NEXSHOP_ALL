/*
  CARI ELEMEN PERSIS YANG MASIH DILAPORKAN PUTIH
  ═══════════════════════════════════════════════════════════════════════

  PEMBACAAN PIKSEl sudah membuktikan tombol sekarang BENAR:
      color              : rgb(58, 36, 8)
      -webkit-text-fill : rgb(58, 36, 8)   <- sudah gelap
      background         : rgb(232, 163, 61)

  Tapi alat ukur masih melaporkan putih. Kemungkinan:
    (a) alat ukur menyasar elemen LAIN (bukan tombolnya) -- misalnya
        elemen anak di dalam tombol yang punya aturannya sendiri
    (b) ada aturan lain yang menimpa pada elemen tertentu

  Cara mencari: cari SEMUA elemen yang teksnya "Masuk ke Konsol
  Distributor" / "Lanjut ke Verifikasi" / "Data Diri", lalu cetak
  rantai induknya beserta warna yang benar-benar dipakai.
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const LOKAL = "http://localhost:8899/portal-reseller.html";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars"]
    });

    for (const tab of ["masuk", "daftar"]) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto(LOKAL, { waitUntil: "domcontentloaded", timeout: 30000 });
        await new Promise((r) => setTimeout(r, 1800));

        if (tab === "daftar") {
            await page.evaluate(() => {
                for (const el of document.querySelectorAll("button, a, [role='tab']")) {
                    const t = (el.textContent || "").trim().toLowerCase();
                    if (t.includes("daftar baru") || t.includes("kyc")) { el.click(); return; }
                }
            });
            await new Promise((r) => setTimeout(r, 2000));
        }

        const cari = tab === "masuk" ? ["masuk ke konsol distributor"] : ["lanjut ke verifikasi", "data diri"];

        const h = await page.evaluate((daftarCari) => {
            const hasil = [];

            for (const target of daftarCari) {
                // Cari SEMUA elemen yang teks persisnya cocok
                for (const el of [...document.querySelectorAll("*")]) {
                    const t = (el.innerText || "").trim().toLowerCase();
                    if (t !== target) continue;

                    const g = getComputedStyle(el);
                    const r = el.getBoundingClientRect();

                    // Cari latar efektif
                    let latar = "rgba(0, 0, 0, 0)";
                    let p = el;
                    while (p && latar === "rgba(0, 0, 0, 0)") {
                        const gp = getComputedStyle(p);
                        if (gp.backgroundColor && gp.backgroundColor !== "rgba(0, 0, 0, 0)") latar = gp.backgroundColor;
                        p = p.parentElement;
                    }

                    hasil.push({
                        cari: target,
                        tag: el.tagName.toLowerCase(),
                        kelas: String(el.className || "").slice(0, 46),
                        id: el.id || "",
                        color: g.color,
                        textFill: g.webkitTextFillColor,
                        latar,
                        ukuran: g.fontSize,
                        terlihat: r.width > 4 && r.height > 4 && g.display !== "none" && g.visibility !== "hidden"
                    });
                }
            }

            return hasil;
        }, cari);

        console.log(`\n  ═══ TAB ${tab.toUpperCase()} ═══\n`);

        if (!h.length) { console.log(`  (tidak ada elemen yang cocok)`); await page.close(); continue; }

        for (const x of h) {
            if (!x.terlihat) continue;
            console.log(`  "${x.cari}"`);
            console.log(`     <${x.tag}${x.id ? "#" + x.id : ""} class="${x.kelas}">  ${x.ukuran}`);
            console.log(`     color      : ${x.color}`);
            console.log(`     text-fill  : ${x.textFill}`);
            console.log(`     latar      : ${x.latar}`);
            console.log(`     -> yang DIPAKAI: ${x.textFill && x.textFill !== "rgba(0, 0, 0, 0)" ? x.textFill : x.color}`);
            console.log("");
        }

        await page.close();
    }

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
