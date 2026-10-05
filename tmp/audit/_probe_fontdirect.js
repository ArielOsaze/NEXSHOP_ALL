/* Uji langsung: bisakah browser memuat berkas font Bootstrap Icons?
 *
 * Konteks: berkas CSS bootstrap-icons dari jsdelivr berhasil dimuat (2052
 * aturan), tapi berkas FONT-nya tidak pernah selesai, sementara font
 * Font Awesome dari cdnjs selesai dalam 0,75 detik. curl bisa mengunduh
 * keduanya. Jadi pertanyaannya: apa yang berbeda di dalam browser?
 *
 * Diuji:
 *   1. fetch() berkas font BI dari halaman -> status + jumlah byte
 *   2. halaman minimal yang HANYA memuat CSS bootstrap-icons -> apakah
 *      fontnya selesai?
 *   3. halaman minimal yang sama tapi fontnya dari cdnjs -> kontrol
 */
const fs = require("fs");
const path = require("path");
const http = require("http");
const puppeteer = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(fs.existsSync);

const BI_CSS = "https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css";
const BI_FONT = "https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/fonts/bootstrap-icons.woff2";
const FA_CSS = "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/css/all.min.css";

const page1 = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${BI_CSS}">
</head><body><i class="bi bi-bell"></i><i class="bi bi-search"></i>
<script>
window.__r = (async () => {
  const out = {};
  try {
    const t = Date.now();
    const res = await fetch(${JSON.stringify(BI_FONT)});
    const buf = await res.arrayBuffer();
    out.fetch = { status: res.status, bytes: buf.byteLength, ms: Date.now() - t };
  } catch (e) { out.fetch = { error: String(e) }; }
  try {
    out.afterFetchLoaded = await Promise.race([
      document.fonts.load('16px "bootstrap-icons"').then(() => document.fonts.check('16px "bootstrap-icons"')),
      new Promise(r => setTimeout(() => r("TIMEOUT"), 8000))
    ]);
  } catch (e) { out.afterFetchLoaded = "ERR " + e.message; }
  return out;
})();
</script></body></html>`;

const page2 = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${FA_CSS}">
</head><body><i class="fa-solid fa-moon"></i>
<script>
window.__r = (async () => {
  await new Promise(r => setTimeout(r, 1500));
  return { faLoaded: document.fonts.check('900 16px "Font Awesome 6 Free"') };
})();
</script></body></html>`;

(async () => {
    const server = http.createServer((req, res) => {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(req.url.includes("fa") ? page2 : page1);
    });
    await new Promise((r) => server.listen(3100, r));

    const browser = await puppeteer.launch({
        headless: true, executablePath: chrome, protocolTimeout: 300000,
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });

    for (const [name, url] of [["BI (jsdelivr)", "http://localhost:3100/bi"], ["FA (cdnjs)", "http://localhost:3100/fa"]]) {
        const page = await browser.newPage();
        const net = [];
        page.on("response", (r) => { const u = r.url(); if (/\.woff2?/i.test(u)) net.push(`200 ${u.split("/").pop().split("?")[0]}`); });
        page.on("requestfailed", (r) => { const u = r.url(); if (/\.woff2?/i.test(u)) net.push(`FAIL ${r.failure()?.errorText} ${u.split("/").pop().split("?")[0]}`); });

        await page.goto(url, { waitUntil: "networkidle2", timeout: 60000 });
        const r = await page.evaluate(() => window.__r);
        console.log(`\n=== ${name} ===`);
        console.log("  hasil:", JSON.stringify(r));
        console.log("  jaringan font:", net.length ? net.join(", ") : "(tidak ada permintaan font)");
        await page.close();
    }

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
