/*
  CONTROLLER: DATA NYATA UNTUK PORTAL BERITA
  ═══════════════════════════════════════════════════════════════════════

  Mengganti data contoh di portal berita dengan data NYATA dari penyedia.

  Pemilik toko: "data dummy yg di portal berita juga diganti dengan real
  data terkini misal ada indeks terkini itu hrs bnr bnr pake real data
  terupdate smua gabole pake data dummy pake real data dri web penyedia"

  Data disimpan di memori (cache) selama 5 menit supaya:
    - penyedia tidak dibebani permintaan berulang
    - halaman tetap cepat

  Kalau penyedia gagal, yang gagal DIBUANG dari hasil -- tidak diganti
  angka karangan. Lebih baik 3 angka nyata daripada 5 angka, 2 di antaranya
  karangan.
*/

const lib = require("../editorial/lib-indeks-nyata.js");

// Cache 5 menit
let cache = null;
let waktuCache = 0;
const UMUR_CACHE_MS = 5 * 60 * 1000;

async function getIndeksNyata(req, res) {
    try {
        const sekarang = Date.now();
        if (cache && (sekarang - waktuCache) < UMUR_CACHE_MS) {
            return res.json({ success: true, data: cache, dariCache: true });
        }

        const hasil = await lib.ambilSemuaIndeks();
        cache = hasil;
        waktuCache = sekarang;

        res.json({ success: true, data: hasil, dariCache: false });
    } catch (e) {
        // Kalau ada cache lama, pakai itu -- lebih baik angka sedikit basi
        // daripada halaman kosong.
        if (cache) {
            return res.json({ success: true, data: cache, dariCache: true, catatan: "Penyedia sedang tidak bisa dihubungi; menampilkan data terakhir." });
        }
        res.status(502).json({
            success: false,
            message: "Data indeks sedang tidak bisa diambil dari penyedia.",
            detail: String(e.message || e)
        });
    }
}

module.exports = { getIndeksNyata };
