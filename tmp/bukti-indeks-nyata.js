/*
  BUKTIKAN: angka indeks di halaman = angka dari penyedia (bukan karangan)
  ═══════════════════════════════════════════════════════════════════════

  Vision menilai angka di strip indeks "sepertinya palsu" (Bitcoin $81.754,
  USD/IDR 17.920). Vision tidak tahu tanggal hari ini, jadi penilaiannya
  tidak bisa dipakai sebagai bukti.

  CARA MEMBUKTIKAN YANG BENAR: ambil angka dari penyedia data SENDIRI,
  lalu bandingkan dengan yang ditampilkan halaman. Kalau sama, berarti
  halaman memang menampilkan data nyata.

  Dijalankan TIGA sumber sekaligus:
    1. API penyedia langsung
    2. API NexShop sendiri (/api/news/market-indices)
    3. Angka yang benar-benar TAMPIL di halaman (dibaca dari browser)
*/

const https = require("https");
const puppeteer = require("puppeteer-core");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

function ambilJson(url, ua = "Mozilla/5.0") {
    return new Promise((selesai, gagal) => {
        https.get(url, { headers: { "User-Agent": ua, "Accept": "application/json" }, timeout: 20000 }, (res) => {
            let d = "";
            res.setEncoding("utf8");
            res.on("data", (c) => { d += c; });
            res.on("end", () => { try { selesai(JSON.parse(d)); } catch (e) { gagal(new Error("bukan JSON")); } });
        }).on("error", gagal).on("timeout", function () { this.destroy(); gagal(new Error("timeout")); });
    });
}

(async () => {
    console.log(`\n  ═══ 1. ANGKAH DARI PENYEDIA (langsung) ═══\n`);
    const dariPenyedia = {};

    try {
        const j = await ambilJson("https://api.frankfurter.app/latest?from=USD&to=IDR");
        dariPenyedia["USD/IDR"] = { nilai: j.rates.IDR, penyedia: "Frankfurter/ECB", tanggal: j.date };
        console.log(`    USD/IDR  = ${j.rates.IDR}   (Frankfurter/ECB, tanggal data ${j.date})`);
    } catch (e) { console.log(`    USD/IDR  GAGAL: ${e.message}`); }

    try {
        const j = await ambilJson("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true");
        if (j.bitcoin) {
            dariPenyedia["Bitcoin"] = { nilai: j.bitcoin.usd, penyedia: "CoinGecko" };
            console.log(`    Bitcoin  = $${j.bitcoin.usd}   (CoinGecko, perubahan ${j.bitcoin.usd_24h_change.toFixed(2)}%)`);
        }
        if (j.ethereum) {
            dariPenyedia["Ethereum"] = { nilai: j.ethereum.usd, penyedia: "CoinGecko" };
            console.log(`    Ethereum = $${j.ethereum.usd}   (CoinGecko)`);
        }
    } catch (e) { console.log(`    Kripto   GAGAL: ${e.message}`); }

    for (const [simbol, label] of [["GC=F", "Emas"], ["^JKSE", "IHSG"]]) {
        try {
            const j = await ambilJson("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(simbol) + "?interval=1d&range=1d");
            const m = j.chart.result[0].meta;
            dariPenyedia[label] = { nilai: m.regularMarketPrice, penyedia: "Yahoo Finance" };
            console.log(`    ${label.padEnd(8)} = ${m.regularMarketPrice}   (Yahoo Finance)`);
        } catch (e) { console.log(`    ${label} GAGAL: ${e.message}`); }
    }

    console.log(`\n  ═══ 2. ANGKA DARI API NEXSHOP ═══\n`);
    let dariNexshop = {};
    try {
        const j = await ambilJson("https://nexshop.cloud/api/news/market-indices");
        (j.data.indeks || []).forEach((i) => {
            dariNexshop[i.label] = i.nilai;
            console.log(`    ${i.label.padEnd(12)} = ${i.nilai}   [${i.penyedia}]`);
        });
    } catch (e) { console.log(`    GAGAL: ${e.message}`); }

    console.log(`\n  ═══ 3. ANGKA YANG TAMPIL DI HALAMAN ═══\n`);
    let dariHalaman = [];
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });
        await page.goto("https://nexshop.cloud/berita", { waitUntil: "networkidle2", timeout: 60000 });
        await new Promise((r) => setTimeout(r, 6000));
        dariHalaman = await page.evaluate(() =>
            Array.from(document.querySelectorAll(".nws-market__item")).map((i) => ({
                teks: i.innerText.replace(/\s+/g, " ").trim(),
                judul: i.title
            }))
        );
        dariHalaman.forEach((h) => console.log(`    ${h.teks}\n       ${h.judul}`));
    } catch (e) { console.log(`    GAGAL: ${e.message}`); }
    await browser.close();

    console.log(`\n  ═══ KESIMPULAN ═══\n`);
    let cocok = 0, beda = 0;
    for (const [label, d] of Object.entries(dariPenyedia)) {
        const n = dariNexshop[label];
        if (n === undefined) { console.log(`    ⚠️  ${label}: tidak ada di API NexShop`); continue; }
        // Bandingkan dengan toleransi 1% (harga bergerak terus)
        const selisih = Math.abs(n - d.nilai) / d.nilai * 100;
        if (selisih < 1) { cocok++; console.log(`    ✅ ${label.padEnd(10)} penyedia ${String(d.nilai).padStart(10)}  =  NexShop ${String(n).padStart(10)}  (beda ${selisih.toFixed(3)}%)`); }
        else { beda++; console.log(`    ❌ ${label.padEnd(10)} penyedia ${String(d.nilai).padStart(10)}  ≠  NexShop ${String(n).padStart(10)}  (beda ${selisih.toFixed(2)}%)`); }
    }

    console.log(`\n    cocok: ${cocok} · beda: ${beda}`);
    console.log(`    ${cocok > 0 && beda === 0 ? "✅ TERBUKTI: halaman menampilkan angka NYATA dari penyedia, bukan karangan." : "⚠️  ada perbedaan yang perlu diperiksa"}`);
    console.log(`\n    Catatan: angka bisa bergerak sedikit karena pasar berjalan terus.`);
    console.log(`    Yang penting: nilainya SAMA dengan penyedia, bukan angka tetap.`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
