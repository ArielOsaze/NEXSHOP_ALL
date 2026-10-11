/*
  AMBIL GAMBAR HASIL PERBAIKAN UNTUK DIPERIKSA
  ═══════════════════════════════════════════════════════════════════════

  Mengambil tangkapan halaman portal reseller (tab masuk & tab daftar)
  dalam dua ukuran, supaya hasil perbaikan bisa dilihat langsung:

    - 1440px : tampilan laptop
    - 1366px : tampilan laptop umum (lebar yang dipakai pemilik toko)
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    for (const [tab, ukuran] of [["masuk", 1440], ["daftar", 1440], ["daftar", 1366]]) {
        const page = await browser.newPage();
        await page.setViewport({ width: ukuran, height: 1000 });

        try {
            await page.goto(`${BASE}/portal-reseller`, { waitUntil: "networkidle2", timeout: 45000 });
            await new Promise((r) => setTimeout(r, 2000));

            await page.evaluate(() => {
                document.querySelectorAll("button, a").forEach((el) => {
                    const t = (el.textContent || "").trim().toLowerCase();
                    if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
                });
            });
            await new Promise((r) => setTimeout(r, 1000));

            if (tab === "daftar") {
                await page.evaluate(() => {
                    for (const el of document.querySelectorAll("button, a, [role='tab'], div[onclick]")) {
                        const t = (el.textContent || "").trim().toLowerCase();
                        if (t.includes("daftar baru") || t.includes("kyc")) { el.click(); return; }
                    }
                });
                await new Promise((r) => setTimeout(r, 2200));
            }

            const nama = `tmp/HASIL-${tab}-${ukuran}.png`;
            await page.screenshot({ path: nama });
            console.log(`  📷 ${nama}`);
        } catch (e) {
            console.log(`  ❌ ${tab} ${ukuran} -- ${e.message.slice(0, 50)}`);
        }

        await page.close();
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
