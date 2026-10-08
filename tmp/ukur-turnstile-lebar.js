/*
  UKUR: seberapa lebar widget Turnstile vs kolom form, di beberapa lebar layar.

  TEMUAN DARI SCREENSHOT PEMILIK TOKO (diukur piksel demi piksel):
    latar kartu   : (18, 21, 28)  <- gelap
    latar widget  : (49, 49, 49)  <- GELAP juga (benar, bukan putih)
    lebar widget  : 150px
    lebar kolom   : ~450px di gambar 483px

  Jadi widget SUDAH bertema gelap dan BERHASIL verifikasi. Yang perlu
  dipastikan: apakah lebarnya sudah mengisi kolom seperti input di atasnya.

  Kode memilih ukuran:
      const kolomSempit = (container.clientWidth || window.innerWidth) < 320;
      size: kolomSempit ? "compact" : "flexible"
  "compact" = 150px, "flexible" = mengisi wadah (minimum 300px).

  Yang diukur di sini: clientWidth wadah, lebar iframe, dan ukuran yang
  dipilih -- di 6 lebar layar.
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));

const LEBAR = [483, 390, 360, 320, 768, 1440];

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: false,
        args: ["--no-sandbox", "--window-size=1500,1000", "--disable-blink-features=AutomationControlled"]
    });
    try {
        console.log("");
        console.log("  lebar  kolom  wadah  iframe   ukuran     status");
        console.log("  ─────  ─────  ─────  ───────  ─────────  ──────────────────");

        for (const w of LEBAR) {
            const page = await browser.newPage();
            await page.evaluateOnNewDocument(() => {
                Object.defineProperty(navigator, "webdriver", { get: () => undefined });
            });
            await page.setViewport({ width: w, height: 900 });
            await page.goto("https://nexshop.cloud/admin/login", { waitUntil: "networkidle2", timeout: 60000 });
            await new Promise((r) => setTimeout(r, 11000));

            const h = await page.evaluate(() => {
                const input = document.getElementById("email");
                const wadah = document.getElementById("adminLoginTurnstile");
                if (!wadah) return { ada: false };
                const ifr = wadah.querySelector("iframe");
                const r = wadah.getBoundingClientRect();
                return {
                    ada: true,
                    kolom: input ? Math.round(input.getBoundingClientRect().width) : 0,
                    wadahW: Math.round(r.width),
                    wadahH: Math.round(r.height),
                    clientW: wadah.clientWidth,
                    iframeW: ifr ? Math.round(ifr.getBoundingClientRect().width) : 0,
                    iframeH: ifr ? Math.round(ifr.getBoundingClientRect().height) : 0,
                    adaIframe: !!ifr
                };
            });

            if (!h.ada) { console.log(`  ${String(w).padEnd(5)}  (wadah tidak ada)`); await page.close(); continue; }

            // "compact" = 150px, "flexible" = >= 300px
            let ukuran = "?";
            if (h.iframeW > 0) ukuran = h.iframeW <= 170 ? "compact" : "flexible";

            // Status: apakah widget mengisi kolom dengan wajar?
            let status = "";
            if (!h.adaIframe) status = "iframe belum dirender";
            else if (h.kolom >= 320 && h.iframeW < 200) status = `❌ KECIL -- kolom ${h.kolom}px tapi widget cuma ${h.iframeW}px`;
            else if (h.iframeW > h.kolom + 2) status = `❌ LUBER ${h.iframeW - h.kolom}px`;
            else status = `✅ sejajar (selisih ${h.kolom - h.iframeW}px)`;

            console.log(`  ${String(w).padEnd(5)}  ${String(h.kolom).padEnd(5)}  ${String(h.wadahW).padEnd(5)}  ${(h.adaIframe ? h.iframeW + "x" + h.iframeH : "-").padEnd(7)}  ${ukuran.padEnd(9)}  ${status}`);
            await page.close();
        }
        console.log("");
    } finally {
        await browser.close();
    }
})();
