/*
  VERIFIKASI TURNSTILE ADMIN -- CARA YANG BENAR

  Dua kesalahan yang TIDAK boleh diulang:
    1. Menyimpulkan "widget gagal" dari ketiadaan iframe di browser HEADLESS.
       Cloudflare menolak headless (401 + ERR_ABORTED) -- jadi iframe tidak
       akan pernah muncul di sana, untuk key apa pun, termasuk test key resmi
       Cloudflare. Itu bukan bukti apa-apa.
    2. Menghitung pola di dalam KOMENTAR sebagai "aturan aktif". Berkas CSS
       ini mendokumentasikan kesalahannya sendiri di blok komentar, jadi
       pola berbahaya itu memang muncul di teks -- tapi BUKAN sebagai aturan.

  Yang dilakukan skrip ini:
    A. Periksa CSS dengan KOMENTAR DIBUANG dulu -> pastikan tidak ada aturan
       yang menyembunyikan anak wadah Turnstile.
    B. Buka halaman di Chrome NON-HEADLESS -> itu satu-satunya cara jujur
       menguji apakah widget benar-benar muncul.
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

// ── A. Periksa CSS dengan komentar dibuang ────────────────────────────────
function buangKomentar(css) {
    return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

console.log("\n  ═══ A. CSS: aturan aktif (komentar dibuang) ═══\n");

for (const berkas of [
    "nexshop-frontend/admin/css/admin-fixes.css",
    "nexshop-frontend/portal-reseller-dark.css"
]) {
    const css = fs.readFileSync(path.join(ROOT, berkas), "utf8");
    const bersih = buangKomentar(css);
    const nama = berkas.split("/").pop();

    // Pola berbahaya: menyembunyikan ANAK wadah Turnstile
    const bahaya = [
        { pola: /:not\(:has\(iframe\)\)\s*>\s*div[^{]*\{[^}]*display\s*:\s*none/i, ket: "menyembunyikan ANAK wadah saat iframe belum ada" },
        { pola: /:not\(:has\(iframe\)\)\s*>\s*\*/i, ket: "menyembunyikan SEMUA anak wadah" },
        { pola: /auth-turnstile[^{]*>\s*div[^{]*\{[^}]*display\s*:\s*none/i, ket: "menyembunyikan anak wadah auth-turnstile" }
    ];
    let adaMasalah = false;
    for (const b of bahaya) {
        if (b.pola.test(bersih)) {
            console.log(`    ❌ ${nama}: ${b.ket}`);
            adaMasalah = true;
        }
    }
    if (!adaMasalah) console.log(`    ✅ ${nama}: tidak ada aturan yang menghalangi render`);

    // Pastikan wadah TIDAK dikunci ukurannya
    // PENTING: pakai (?<!min-)(?<!max-) supaya `min-height` TIDAK dianggap
    // sebagai "tinggi dikunci". Tanpa itu, min-height:65px (yang benar dan
    // memang diperlukan untuk memberi ruang widget) dilaporkan sebagai bug
    // -- positif palsu yang sudah dua kali menyesatkan.
    const kunciTinggi = /(?:\.admin-turnstile|#adminLoginTurnstile|auth-turnstile)[^{]*\{[^}]*(?<!min-)(?<!max-)height\s*:\s*\d+px[^}]*!important/i.test(bersih);
    const overflowSembunyi = /(?:\.admin-turnstile|#adminLoginTurnstile|auth-turnstile)[^{]*\{[^}]*overflow\s*:\s*hidden/i.test(bersih);
    if (kunciTinggi) console.log(`    ⚠ ${nama}: wadah dikunci tinggi (!important) -- widget bisa terpotong`);
    if (overflowSembunyi) console.log(`    ⚠ ${nama}: wadah pakai overflow:hidden -- widget bisa terpotong`);
    if (!kunciTinggi && !overflowSembunyi) console.log(`    ✅ ${nama}: wadah tidak dikunci tinggi / dipotong`);
}

// ── B. Uji render NYATA di Chrome non-headless ────────────────────────────
if (!CHROME) { console.log("\n  (Chrome tidak ada -- uji render dilewati)"); process.exit(0); }
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));

(async () => {
    console.log("\n  ═══ B. UJI RENDER NYATA (Chrome non-headless) ═══\n");
    console.log("    Cloudflare menolak browser otomatis, jadi iframe mungkin tetap");
    console.log("    tidak muncul -- TAPI yang penting: apakah elemen wadah dan");
    console.log("    anaknya punya UKURAN (artinya widget sedang menyiapkan ruang).\n");

    // Chrome non-headless: pakai --headless TIDAK diisi
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: false,
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--window-size=1280,900",
            "--disable-blink-features=AutomationControlled"]
    });
    try {
        for (const halaman of [
            { url: "https://nexshop.cloud/admin/login", wadah: "#adminLoginTurnstile", nama: "ADMIN LOGIN" },
            { url: "https://nexshop.cloud/portal-reseller", wadah: "#resellerLoginTurnstile", nama: "PORTAL RESELLER" }
        ]) {
            const page = await browser.newPage();
            await page.setViewport({ width: 1280, height: 900 });
            await page.evaluateOnNewDocument(() => {
                Object.defineProperty(navigator, "webdriver", { get: () => undefined });
            });
            await page.goto(halaman.url, { waitUntil: "networkidle2", timeout: 60000 });

            // Tunggu widget diberi kesempatan merender
            await new Promise((r) => setTimeout(r, 9000));

            const h = await page.evaluate((sel) => {
                const w = document.querySelector(sel);
                if (!w) return { ada: false };
                const wr = w.getBoundingClientRect();
                const c = getComputedStyle(w);
                const anak = [...w.children].map((el) => {
                    const r = el.getBoundingClientRect();
                    const cc = getComputedStyle(el);
                    return { tag: el.tagName, w: Math.round(r.width), h: Math.round(r.height), display: cc.display, visible: cc.display !== "none" && cc.visibility !== "hidden" };
                });
                const iframe = w.querySelector("iframe");
                return {
                    ada: true,
                    hiddenAttr: w.hasAttribute("hidden"),
                    display: c.display,
                    wadah: Math.round(wr.width) + "x" + Math.round(wr.height),
                    anak,
                    adaIframe: !!iframe,
                    iframeUkuran: iframe ? Math.round(iframe.getBoundingClientRect().width) + "x" + Math.round(iframe.getBoundingClientRect().height) : null
                };
            }, halaman.wadah);

            console.log("    ── " + halaman.nama + " ──");
            if (!h.ada) { console.log("      wadah TIDAK ADA di DOM\n"); continue; }
            console.log("      atribut hidden  : " + h.hiddenAttr + (h.hiddenAttr ? "  (widget disembunyikan oleh kode kita)" : ""));
            console.log("      display         : " + h.display);
            console.log("      wadah           : " + h.wadah + "px");
            console.log("      iframe          : " + (h.adaIframe ? h.iframeUkuran + "px  ✅ WIDGET MUNCUL" : "belum ada"));
            h.anak.forEach((a, i) => {
                console.log(`      anak ${i + 1}         : <${a.tag}> ${a.w}x${a.h}px display=${a.display}${a.visible ? "" : "  ❌ TERSEMBUNYI"}`);
            });

            const adaAnakTersembunyi = h.anak.some((a) => !a.visible);
            if (adaAnakTersembunyi) console.log("      ❌ ADA ANAK WADAH YANG TERSEMBUNYI -- widget tidak bisa render!");
            else if (h.adaIframe) console.log("      ✅ WIDGET MUNCUL");
            else console.log("      ⚠ iframe belum muncul (Cloudflare menolak browser otomatis) -- anak wadah TERLIHAT, jadi bukan bug CSS kita");
            console.log("");
            await page.close();
        }
    } finally {
        await browser.close();
    }
})();
