/*
  PERIKSA: apakah bagian "data contoh" BENAR-BENAR tersembunyi?
  ═══════════════════════════════════════════════════════════════════════

  MASALAH: pengukuran di browser menemukan 5 tempat bertuliskan "CONTOH"
  di halaman berita. Padahal keempat bagian itu (webinar, riset, opini,
  langganan) memakai atribut `hidden` di HTML-nya.

  KENAPA BISA MUNCUL: `hidden` hanya bekerja kalau tidak ada aturan CSS yang
  menimpanya. Kalau sebuah bagian diberi `display: grid/flex/block`, atribut
  `hidden` DIABAIKAN browser -- jadi bagian itu tetap tampil walau di HTML
  ditulis `hidden`. Ini masalah yang sudah pernah terjadi di proyek ini.

  Skrip ini mengukur SATU PER SATU bagian:
    - apakah `hidden` masih dipasang?
    - berapa `display` yang benar-benar dihitung browser?
    - apakah benar-benar terlihat (punya ukuran & tidak display:none)?
    - teks apa yang tampil?

  Jadi bukan menebak -- diukur langsung.
*/

const puppeteer = require("puppeteer-core");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const BAGIAN = [
    ["nwsMarket", "Strip indeks pasar (sudah pakai data NYATA)"],
    ["nwsReport", "Band data & riset (masih contoh)"],
    ["nwsOpinionSection", "Kolom opini (masih contoh)"],
    ["nwsWebinarSection", "Webinar (masih contoh)"],
    ["nwsSubscribe", "Langganan (masih contoh)"]
];

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    await page.goto("https://nexshop.cloud/berita", { waitUntil: "networkidle2", timeout: 60000 });
    await new Promise((r) => setTimeout(r, 6000));

    console.log(`\n  ═══ APAKAH BAGIAN "CONTOH" TERLIHAT? ═══\n`);

    for (const [id, nama] of BAGIAN) {
        const r = await page.evaluate((elId) => {
            const el = document.getElementById(elId);
            if (!el) return { ada: false };
            const cs = getComputedStyle(el);
            const kotak = el.getBoundingClientRect();
            const punyaUkuran = kotak.width > 0 && kotak.height > 0;
            const displayNone = cs.display === "none";
            return {
                ada: true,
                atributHidden: el.hasAttribute("hidden"),
                display: cs.display,
                visibility: cs.visibility,
                lebar: Math.round(kotak.width),
                tinggi: Math.round(kotak.height),
                // BENAR-BENAR terlihat = punya ukuran DAN tidak display:none
                terlihat: punyaUkuran && !displayNone,
                teks: (el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 110)
            };
        }, id);

        console.log(`  ── #${id}`);
        console.log(`     ${nama}`);
        if (!r.ada) { console.log(`     tidak ada di halaman\n`); continue; }
        console.log(`     atribut hidden : ${r.atributHidden ? "ADA" : "tidak ada"}`);
        console.log(`     display dihitung: ${r.display}`);
        console.log(`     ukuran         : ${r.lebar}x${r.tinggi}px`);
        const status = r.terlihat ? "❌ TERLIHAT PEMBACA" : "✅ tersembunyi";
        console.log(`     status         : ${status}`);
        if (r.teks) console.log(`     teks           : ${r.teks}`);
        console.log("");
    }

    // ── Di mana saja tulisan "CONTOH" muncul? ──
    const flags = await page.evaluate(() => {
        const keluar = [];
        const jalan = (el) => {
            for (const anak of el.children) {
                const cs = getComputedStyle(anak);
                if (cs.display === "none" || cs.visibility === "hidden") continue;
                if (anak.children.length === 0) {
                    const t = (anak.textContent || "").trim();
                    if (/^contoh$/i.test(t)) {
                        const r = anak.getBoundingClientRect();
                        // Naik ke atas untuk tahu bagian mana pemiliknya
                        let induk = anak, namaInduk = "";
                        for (let i = 0; i < 8 && induk; i++) {
                            if (induk.id) { namaInduk = induk.id; break; }
                            induk = induk.parentElement;
                        }
                        keluar.push({
                            teks: t,
                            induk: namaInduk || "(tanpa id)",
                            terlihat: r.width > 0 && r.height > 0,
                            y: Math.round(r.top + window.scrollY)
                        });
                    }
                }
                jalan(anak);
            }
        };
        jalan(document.body);
        return keluar;
    });

    console.log(`  ═══ TULISAN "CONTOH" YANG TERLIHAT ═══`);
    if (!flags.length) console.log(`     ✅ tidak ada`);
    else flags.forEach((f) => console.log(`     • "${f.teks}" di #${f.induk}  Y=${f.y}px  ${f.terlihat ? "TERLIHAT" : "ukuran 0"}`));

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
