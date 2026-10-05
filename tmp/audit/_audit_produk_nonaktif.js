/* Apakah /api/topup/products (publik) membocorkan produk NONAKTIF?
 *
 * MENGAPA INI PENTING
 *   `source_status` adalah status produk di sisi supplier. Produk dengan
 *   status "inactive" berarti supplier sudah TIDAK menjualnya. Kalau produk
 *   seperti itu tetap muncul di feed publik, pembeli bisa memesan barang
 *   yang tidak ada - pesanan akan gagal di sisi supplier setelah pembeli
 *   membayar.
 *
 *   Handler katalog lain (getPublicCatalog) MENYARING baris ini:
 *       if (p.source_status && p.source_status !== 'active') return;
 *   Pertanyaannya: apakah /api/topup/products melakukan hal yang sama?
 *
 * CARA UKUR
 *   Ambil jawabannya, hitung berapa produk per status, dan berapa di antaranya
 *   masih is_active = true (artinya lolos ke pembeli).
 */
const https = require("https");

function ambil(jalur) {
    return new Promise((resolve) => {
        https.get({ hostname: "nexshop.cloud", path: jalur, timeout: 60000 }, (res) => {
            let b = "";
            res.on("data", (c) => (b += c));
            res.on("end", () => resolve({ status: res.statusCode, body: b }));
        }).on("error", (e) => resolve({ status: 0, body: "", err: String(e) }));
    });
}

(async () => {
    const r = await ambil("/api/topup/products");
    console.log("HTTP", r.status, "|", (r.body.length / 1024 / 1024).toFixed(2), "MB");
    const produk = JSON.parse(r.body);
    console.log("total produk terkirim:", produk.length);

    /* Hitung per source_status. */
    const perStatus = {};
    for (const p of produk) {
        const s = p?.source_status ?? "(tidak ada)";
        perStatus[s] = (perStatus[s] || 0) + 1;
    }
    console.log("\n════ PRODUK PER source_status ════");
    for (const [s, n] of Object.entries(perStatus).sort((a, b) => b[1] - a[1])) {
        console.log(`  ${String(s).padEnd(16)} ${String(n).padStart(6)}`);
    }

    /* Yang paling berbahaya: nonaktif TAPI masih is_active. */
    const nonaktifAktif = produk.filter((p) => p && p.source_status && p.source_status !== "active" && p.is_active === true);
    console.log("\n════ PRODUK NONAKTIF DI SUPPLIER TAPI MASIH AKTIF DI TOKO ════");
    console.log("  jumlah:", nonaktifAktif.length);
    for (const p of nonaktifAktif.slice(0, 10)) {
        console.log(`    ${String(p.kode_produk).padEnd(20)} status=${p.source_status} aktif=${p.is_active}  ${String(p.nama).slice(0, 34)}`);
    }

    /* Bandingkan dengan endpoint yang MENYARING. */
    const r2 = await ambil("/api/topup/public-catalog");
    let katalog = null;
    try { katalog = JSON.parse(r2.body); } catch { /* biarkan null */ }
    if (Array.isArray(katalog)) {
        let total = 0, nonaktif = 0;
        for (const kat of katalog) {
            for (const op of kat.operators || []) {
                for (const p of op.products || []) {
                    total++;
                    if (p.source_status && p.source_status !== "active") nonaktif++;
                }
            }
        }
        console.log("\n════ PEMBANDING: /api/topup/public-catalog (yang menyaring) ════");
        console.log(`  total produk: ${total} | berstatus nonaktif: ${nonaktif}`);
        console.log(`  -> /api/topup/products mengirim ${produk.length} produk, katalog menyaring jadi ${total}`);
    }

    /* Apakah ada harga_beli? Konfirmasi tegas. */
    const adaHargaBeli = produk.some((p) => p && Object.prototype.hasOwnProperty.call(p, "harga_beli"));
    console.log("\n════ HARGA MODAL ════");
    console.log("  harga_beli ada di jawaban?", adaHargaBeli ? "YA - BOCOR" : "tidak (aman)");

    process.exitCode = (nonaktifAktif.length > 0 || adaHargaBeli) ? 1 : 0;
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
