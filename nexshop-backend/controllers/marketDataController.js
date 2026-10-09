/*
  CONTROLLER: DATA NYATA UNTUK PORTAL BERITA
  ═══════════════════════════════════════════════════════════════════════

  Mengganti data contoh di portal berita dengan data NYATA dari penyedia.

  Pemilik toko: "data dummy yg di portal berita juga diganti dengan real
  data terkini misal ada indeks terkini itu hrs bnr bnr pake real data
  terupdate smua gabole pake data dummy pake real data dri web penyedia"
  dan kemudian: "indesk harus uptodate setiap saat"

  CARA KERJA (diubah supaya selalu segar):

    1. Cache hanya 60 detik, bukan 5 menit. Data pasar bergerak tiap
       detik; menahan 5 menit membuat halaman menampilkan harga basi.

    2. Ada PENYEGAR LATAR BELAKANG yang mengambil data baru setiap 60
       detik, terlepas dari ada pengunjung atau tidak. Jadi saat ada
       pengunjung datang, cache sudah hangat dan isinya baru.

    3. Setiap jawaban membawa cap waktu "diperbaruiPada" dan umur data
       dalam detik, sehingga halaman bisa menampilkan kapan angkanya
       diambil -- bukan menyembunyikan kebasian.

    4. Kalau penyedia gagal, yang gagal DIBUANG dari hasil -- tidak
       diganti angka karangan. Lebih baik 3 angka nyata daripada 5 angka,
       2 di antaranya karangan. Data terakhir yang berhasil tetap dipakai
       sebagai cadangan, dengan catatan umurnya.

  Pembatasan yang dihormati: penyedia gratis membatasi jumlah permintaan
  per menit, karena itu jeda 60 detik -- bukan tiap permintaan pengunjung
  memanggil penyedia.
*/

const lib = require("../editorial/lib-indeks-nyata.js");

const JEDA_MS = 60 * 1000;   // data dianggap segar selama 60 detik

let cache = null;            // hasil terakhir yang berhasil
let waktuAmbil = 0;          // kapan hasil itu diambil (ms)
let sedangMengambil = null;  // janji pengambilan yang sedang berjalan

/**
 * Ambil data indeks, pakai cache kalau masih segar.
 * Kalau ada permintaan bersamaan saat cache basi, hanya SATU yang benar-benar
 * memanggil penyedia; sisanya menunggu janji yang sama. Tanpa ini, sepuluh
 * pengunjung bersamaan = sepuluh panggilan ke penyedia sekaligus.
 */
async function ambilDenganCache(paksa = false) {
    const sekarang = Date.now();

    if (!paksa && cache && (sekarang - waktuAmbil) < JEDA_MS) {
        return { hasil: cache, dariCache: true, umurDetik: Math.round((sekarang - waktuAmbil) / 1000) };
    }

    if (sedangMengambil) {
        const hasil = await sedangMengambil;
        return { hasil, dariCache: true, umurDetik: Math.round((Date.now() - waktuAmbil) / 1000) };
    }

    sedangMengambil = (async () => {
        try {
            const baru = await lib.ambilSemuaIndeks();
            // Hanya ganti cache kalau benar-benar ada isinya. Hasil kosong
            // tidak boleh menghapus data baik yang sudah ada.
            if (baru && Array.isArray(baru.indeks) && baru.indeks.length > 0) {
                cache = baru;
                waktuAmbil = Date.now();
            }
            return cache;
        } finally {
            sedangMengambil = null;
        }
    })();

    const hasil = await sedangMengambil;
    return { hasil, dariCache: false, umurDetik: 0 };
}

/** Bungkus hasil dengan cap waktu supaya kebasian terlihat, bukan tersembunyi. */
function beriCapWaktu(h, dariCache, umurDetik) {
    if (!h) return null;
    return {
        ...h,
        diperbaruiPada: waktuAmbil ? new Date(waktuAmbil).toISOString() : null,
        umurDetik: typeof umurDetik === "number" ? umurDetik : 0,
        dariCache
    };
}

async function getIndeksNyata(req, res) {
    // Jangan biarkan browser atau CDN menyimpan jawaban ini: angka pasar
    // yang tersimpan di perantara akan tampil sebagai harga basi.
    res.set("Cache-Control", "no-store, max-age=0");

    try {
        const { hasil, dariCache, umurDetik } = await ambilDenganCache(false);

        if (!hasil) {
            return res.status(502).json({
                success: false,
                message: "Data indeks sedang tidak bisa diambil dari penyedia."
            });
        }

        res.json({ success: true, data: beriCapWaktu(hasil, dariCache, umurDetik) });
    } catch (e) {
        // Pakai data terakhir yang berhasil -- lebih baik angka sedikit basi
        // daripada halaman kosong, asalkan umurnya dinyatakan.
        if (cache) {
            const umur = Math.round((Date.now() - waktuAmbil) / 1000);
            return res.json({
                success: true,
                data: beriCapWaktu(cache, true, umur),
                catatan: "Penyedia sedang tidak bisa dihubungi; menampilkan data terakhir."
            });
        }
        res.status(502).json({
            success: false,
            message: "Data indeks sedang tidak bisa diambil dari penyedia.",
            detail: String(e.message || e)
        });
    }
}

/**
 * Penyegar latar belakang.
 *
 * Dipanggil sekali saat server mulai. Setelah itu ia mengambil data baru
 * setiap 60 detik tanpa menunggu ada pengunjung. Akibatnya pengunjung
 * hampir selalu mendapat data yang baru diambil, bukan data berumur
 * beberapa menit.
 *
 * Kegagalan tidak menghentikan penyegar: kalau penyedia sedang tidak bisa
 * dihubungi, percobaan berikutnya tetap berjalan 60 detik kemudian.
 */
function mulaiPenyegar() {
    let berjalan = false;

    const segarkan = async () => {
        if (berjalan) return;
        berjalan = true;
        try {
            await ambilDenganCache(true);
        } catch (e) {
            // Diamkan: penyegar tidak boleh menjatuhkan server karena
            // penyedia luar sedang bermasalah.
        } finally {
            berjalan = false;
        }
    };

    // Ambil sekali di awal supaya cache langsung terisi
    segarkan();
    // Lalu ulangi terus-menerus
    const timer = setInterval(segarkan, JEDA_MS);
    // Jangan menahan proses tetap hidup hanya karena timer ini
    if (timer.unref) timer.unref();

    return timer;
}

module.exports = { getIndeksNyata, mulaiPenyegar, JEDA_MS };
