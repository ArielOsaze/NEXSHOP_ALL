/*
  UJI HALAMAN ARTIKEL DENGAN BROWSER SUNGGUHAN
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "kok di berita banyak yg kek gini"  (gambar "Artikel Tidak Ditemukan")

  KENAPA PAKAI BROWSER:
    Uji lewat SSH tadi kena HTTP 429 (rate limit 300 permintaan / 15 menit
    per IP) -- dan itu SELF-INFLICTED: skrip uji sendiri yang menghabiskan
    kuota, bukan beritanya rusak.

    Browser di komputer lokal punya IP BERBEDA dari server, jadi tidak
    terkena limit yang sama. Sekaligus ini menguji pengalaman pengguna
    SUNGGUHAN: halaman dimuat, JavaScript jalan, API dipanggil, artikel
    ditampilkan.

  YANG DIUJI:
    1. 12 slug dari 69 yang TADINYA RUSAK (punya "---")
    2. 6 slug yang memang tidak pernah rusak (pembanding)

  PEMAKAIAN
    node tmp/uji-artikel-browser.js
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

// 12 dari 69 yang tadinya rusak (slug sudah diperbaiki)
const TADINYA_RUSAK = [
    "coach-ady-sebut-kedatangan-jeek-memperkuat-rrq-kazu-wajib-tahu",
    "coach-onic-afm-ungkap-alasan-utama-adam-gantikan-demonz-ternyata-ini-penyebabnya",
    "mlbb-ewc-2026-jadi-game-terpopuler-dan-paling-banyak-ditonton-pecahkan-rekor",
    "moskov-arthur-menggila-rrq-hoshi-raih-kemenangan-perdana-di-mpl-id-s18-ini-rahasianya",
    "alasan-alberttt-gabung-evos-tak-mau-dipandang-sebelah-mata-wajib-tahu",
    "pelajaran-terbesar-srg-usai-dikalahkan-onic-ph-kok-bisa",
    "rekap-day-2-week-2-mpl-id-s18-tlid-dan-navi-kuasai-klasemen-onic-menangi-royal-derby",
    "sikat-team-spirit-liquid-id-jumpa-rrq-hoshi-di-semifinal-upper-bracket-m6-comeback-dramatis",
    "demonkite-gabung-rrq-hoshi-karena-status-sang-raja-sebagai-underdog-wajib-tahu",
    "alter-ego-libas-navi-2-0-affan-kami-kaget-dengan-valentina-roam-bikin-kaget",
    "evos-tampil-kurang-maksimal-di-week-3-ini-kata-coach-leem",
    "onnc-tumbangkan-rrq-hoshi-2-0-sanz-rrq-banyak-bikin-kesalahan"
];

// Pembanding: slug yang tidak pernah punya "---"
const PEMBANDING = [
    "detail-skill-lukas-mlbb-monster-barbar-di-medan-perang-wajib-coba",
    "team-vitality-resmi-akuisisi-bigetron-esports-wajib-tahu",
    "mengenal-skill-hero-baru-mlbb-we-zetian-the-phoenix-empress-wajib-coba",
    "seru-dan-menegangkan-onic-esports-juara-mpl-id-s15",
    "rrq-hoshi-kalah-dari-dewa-united-harapan-kingdom-pupus-sang-raja-makin-terbenam"
];

(async () => {
    console.log(`\n  ═══ UJI HALAMAN ARTIKEL (browser sungguhan) ═══\n`);

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-http-cache"]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.setCacheEnabled(false);

    let ok = 0, gagal = 0;
    const gagalDaftar = [];

    async function uji(slug, kelompok) {
        try {
            await page.goto(`https://nexshop.cloud/berita/${slug}`, { waitUntil: "networkidle2", timeout: 40000 });
            await new Promise((r) => setTimeout(r, 2500));

            const h = await page.evaluate(() => {
                const t = document.body.innerText || "";
                const tidakAda = /Artikel Tidak Ditemukan|mungkin sudah dihapus|belum dipublikasikan/i.test(t);
                const judul = (document.querySelector("h1") || {}).innerText || "";
                const paragraf = document.querySelectorAll(".article-body p, .artikel-isi p, article p").length;
                const gambar = [...document.querySelectorAll("img")].filter((i) => i.naturalWidth > 0).length;
                return { tidakAda, judul: judul.slice(0, 60), paragraf, gambar };
            });

            if (h.tidakAda || !h.judul) {
                gagal++;
                gagalDaftar.push({ slug, kelompok, sebab: h.tidakAda ? "ARTIKEL TIDAK DITEMUKAN" : "judul kosong" });
                console.log(`  ❌ [${kelompok}] ${slug.slice(0, 58)}`);
                console.log(`       ${h.tidakAda ? "ARTIKEL TIDAK DITEMUKAN" : "halaman kosong"}`);
                return;
            }

            ok++;
            console.log(`  ✅ [${kelompok}] ${h.judul}`);
            console.log(`       ${h.paragraf} paragraf | ${h.gambar} gambar termuat`);
        } catch (e) {
            gagal++;
            gagalDaftar.push({ slug, kelompok, sebab: e.message.slice(0, 40) });
            console.log(`  ❌ [${kelompok}] ${slug.slice(0, 58)}`);
            console.log(`       ${e.message.slice(0, 60)}`);
        }
    }

    console.log(`  ── 12 slug yang TADINYA RUSAK ──\n`);
    for (const s of TADINYA_RUSAK) await uji(s, "dulu-rusak");

    console.log(`\n  ── 5 slug pembanding (tidak pernah rusak) ──\n`);
    for (const s of PEMBANDING) await uji(s, "pembanding");

    await browser.close();

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    BISA DIBUKA : ${ok}`);
    console.log(`    GAGAL       : ${gagal}  ${gagal === 0 ? "✅" : "❌"}\n`);

    if (gagalDaftar.length) {
        console.log(`  ── yang gagal ──`);
        gagalDaftar.forEach((g) => console.log(`    [${g.kelompok}] ${g.slug.slice(0, 60)} -- ${g.sebab}`));
        console.log("");
    }
})().catch((e) => console.log("  ❌ " + e.message));
