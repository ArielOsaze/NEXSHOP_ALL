/*
  ENDPOINT DATA NYATA UNTUK STRIP INDEKS PORTAL BERITA
  ═══════════════════════════════════════════════════════════════════════

  Pemilik toko: "data dummy yg di portal berita juga diganti dengan real
  data terkini misal ada indeks terkini itu hrs bnr bnr pake real data
  terupdate smua gabole pake data dummy pake real data dri web penyedia"

  Jadi strip indeks TIDAK boleh memakai angka contoh. Semua angka di sini
  diambil langsung dari penyedia data, dan SETIAP angka membawa:
    - nilainya
    - perubahannya (kalau penyedia memberi)
    - NAMA PENYEDIA + URL-nya (supaya pembaca bisa memverifikasi)
    - waktu pengambilan

  Penyedia yang dipakai (semua gratis, tanpa kunci API):
    - Kurs USD/IDR     : Frankfurter (data Bank Sentral Eropa / ECB)
    - Kripto BTC, ETH  : CoinGecko
    - Emas & IHSG      : Yahoo Finance

  PENTING: kalau salah satu penyedia gagal, angka itu DIBUANG -- bukan
  diganti angka karangan. Lebih baik menampilkan 3 angka nyata daripada
  5 angka yang sebagian karangan.
*/

const https = require("https");

function ambilJson(url, { ua = "Mozilla/5.0 (compatible; NexShopNews/1.0)", timeout = 15000 } = {}) {
    return new Promise((selesai, gagal) => {
        const req = https.get(url, { headers: { "User-Agent": ua, "Accept": "application/json" }, timeout }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                return ambilJson(res.headers.location, { ua, timeout }).then(selesai).catch(gagal);
            }
            if (res.statusCode !== 200) { res.resume(); return gagal(new Error("HTTP " + res.statusCode)); }
            let d = "";
            res.setEncoding("utf8");
            res.on("data", (c) => { d += c; });
            res.on("end", () => { try { selesai(JSON.parse(d)); } catch (e) { gagal(new Error("bukan JSON")); } });
        });
        req.on("timeout", () => { req.destroy(); gagal(new Error("timeout")); });
        req.on("error", gagal);
    });
}

// ── 1. Kurs USD/IDR (Frankfurter -- data ECB) ──────────────────────────
async function kursUsdIdr() {
    const j = await ambilJson("https://api.frankfurter.app/latest?from=USD&to=IDR");
    const nilai = j && j.rates && j.rates.IDR;
    if (!nilai) throw new Error("format tak terduga");
    return {
        label: "USD/IDR",
        nilai,
        satuan: "Rp",
        desimal: 0,
        ubah: null,
        tanggal: j.date || null,
        penyedia: "Frankfurter (Bank Sentral Eropa)",
        penyediaUrl: "https://www.frankfurter.app/"
    };
}

// ── 2. Kripto (CoinGecko) ──────────────────────────────────────────────
async function kripto() {
    const j = await ambilJson("https://api.coingecko.com/api/v3/simple/price" +
        "?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true");
    const keluar = [];
    for (const [id, nama] of [["bitcoin", "Bitcoin"], ["ethereum", "Ethereum"]]) {
        const d = j && j[id];
        if (!d || typeof d.usd !== "number") continue;
        keluar.push({
            label: nama,
            nilai: d.usd,
            satuan: "$",
            desimal: 0,
            ubah: typeof d.usd_24h_change === "number" ? Number(d.usd_24h_change.toFixed(2)) : null,
            satuanUbah: "%",
            waktu: d.last_updated_at ? new Date(d.last_updated_at * 1000).toISOString() : null,
            penyedia: "CoinGecko",
            penyediaUrl: "https://www.coingecko.com/"
        });
    }
    if (!keluar.length) throw new Error("tidak ada data kripto");
    return keluar;
}

// ── 3. Emas & IHSG (Yahoo Finance) ─────────────────────────────────────
async function yahoo(simbol, label, { desimal = 2, satuan = "" } = {}) {
    const j = await ambilJson("https://query1.finance.yahoo.com/v8/finance/chart/" +
        encodeURIComponent(simbol) + "?interval=1d&range=5d",
        { ua: "Mozilla/5.0" });
    const m = j && j.chart && j.chart.result && j.chart.result[0] && j.chart.result[0].meta;
    if (!m || typeof m.regularMarketPrice !== "number") throw new Error("format tak terduga");
    const sebelum = typeof m.chartPreviousClose === "number" ? m.chartPreviousClose : null;
    const ubah = sebelum ? Number((((m.regularMarketPrice - sebelum) / sebelum) * 100).toFixed(2)) : null;
    return {
        label,
        nilai: Number(m.regularMarketPrice.toFixed(desimal)),
        satuan,
        desimal,
        ubah,
        satuanUbah: "%",
        waktu: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null,
        penyedia: "Yahoo Finance",
        penyediaUrl: "https://finance.yahoo.com/"
    };
}

/**
 * Ambil SEMUA indeks nyata.
 * Yang gagal dibuang -- tidak diganti angka karangan.
 */
async function ambilSemuaIndeks() {
    const hasil = [];
    const gagal = [];

    const tugas = [
        ["USD/IDR", () => kursUsdIdr()],
        ["Kripto", () => kripto()],
        ["Emas", () => yahoo("GC=F", "Emas (oz)", { desimal: 2, satuan: "$" })],
        ["IHSG", () => yahoo("^JKSE", "IHSG", { desimal: 2 })]
    ];

    for (const [nama, fn] of tugas) {
        try {
            const r = await fn();
            if (Array.isArray(r)) hasil.push(...r);
            else hasil.push(r);
        } catch (e) {
            gagal.push(nama + ": " + e.message);
        }
    }

    return {
        indeks: hasil,
        gagal,
        diambilPada: new Date().toISOString(),
        catatan: "Semua angka diambil langsung dari penyedia data. Yang gagal diambil tidak ditampilkan."
    };
}

module.exports = { ambilJson, kursUsdIdr, kripto, yahoo, ambilSemuaIndeks };
