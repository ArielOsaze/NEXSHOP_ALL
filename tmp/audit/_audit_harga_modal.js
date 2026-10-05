/* Sisa permukaan publik: pastikan TIDAK ADA endpoint yang membocorkan
 * harga modal (harga_beli) ke pengunjung biasa.
 *
 * KENAPA HARGA MODAL PALING PENTING
 *   harga_beli adalah harga yang NexShop bayar ke supplier. Kalau pesaing
 *   tahu angka itu, mereka tahu persis margin NexShop di setiap produk dan
 *   bisa menjual di bawah harga NexShop sambil tetap untung.
 *
 *   Handler katalog yang berbeda bisa berperilaku berbeda: getPublicCatalog
 *   menghapusnya, getProducts menghapusnya. Tapi ada endpoint lain
 *   (grup produk, pencarian, promo) yang belum tentu. Jadi SEMUA endpoint
 *   yang bisa dipanggil tanpa login diperiksa satu per satu.
 */
const https = require("https");

const HOST = "nexshop.cloud";

function ambil(jalur) {
    return new Promise((resolve) => {
        https.get({ hostname: HOST, path: jalur, timeout: 45000 }, (res) => {
            let b = "";
            res.on("data", (c) => (b += c));
            res.on("end", () => resolve({ status: res.statusCode, body: b, len: b.length }));
        }).on("error", (e) => resolve({ status: 0, body: "", len: 0, err: String(e).slice(0, 50) }));
    });
}

/* Endpoint yang bisa dipanggil tanpa login. */
const PUBLIK = [
    "/api/topup/products",
    "/api/topup/public-catalog",
    "/api/topup/catalog/games?page=1&limit=10",
    "/api/topup/catalog/operators?page=1&limit=10",
    "/api/topup/catalog/group/1/1/products",
    "/api/topup/products?kategori=Gaming",
    "/api/topup/products?search=ML",
    "/api/promos",
    "/api/settings/store",
    "/api/settings/public"
];

(async () => {
    let bocor = 0;
    console.log("════════════════════════════════════════════════════════════════");
    console.log("HARGA MODAL (harga_beli) DI ENDPOINT PUBLIK");
    console.log("════════════════════════════════════════════════════════════════");

    for (const j of PUBLIK) {
        const r = await ambil(j);
        const kl = r.body.toLowerCase();
        const adaBeli = kl.includes("harga_beli");
        const adaModal = kl.includes("harga_modal");
        if (adaBeli || adaModal) bocor++;
        const tanda = (adaBeli || adaModal) ? ">>> BOCOR <<<" : (r.status === 200 ? "aman" : `HTTP ${r.status}`);
        console.log(`  ${j.padEnd(46)} ${String(r.len).padStart(8)}B  ${tanda}`);
    }

    /* Periksa juga apakah ada yang mengirim margin/supplier secara terbuka. */
    console.log("\n════════════════════════════════════════════════════════════════");
    console.log("PEMERIKSAAN TAMBAHAN: apakah ada angka modal yang bisa diturunkan?");
    console.log("════════════════════════════════════════════════════════════════");
    const r = await ambil("/api/topup/products");
    let produk = null;
    try { produk = JSON.parse(r.body); } catch { /* biarkan */ }
    if (Array.isArray(produk) && produk.length) {
        const kunci = new Set();
        produk.forEach((p) => Object.keys(p || {}).forEach((k) => kunci.add(k)));
        const mencurigakan = [...kunci].filter((k) => /beli|modal|cost|margin|profit|supplier|hpp/i.test(k));
        console.log("  kolom yang mencurigakan:", mencurigakan.length ? mencurigakan.join(", ") : "tidak ada");
        console.log("  total kolom:", kunci.size);
        console.log("  kolom:", [...kunci].sort().join(", "));
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log(bocor === 0
        ? "KESIMPULAN: harga modal TIDAK bocor di endpoint publik mana pun."
        : `KESIMPULAN: harga modal BOCOR di ${bocor} endpoint.`);
    console.log("════════════════════════════════════════════════════════════════");
    process.exit(bocor === 0 ? 0 : 1);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
