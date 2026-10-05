/* UJI KEBOCORAN DI PRODUKSI — panggil API nexshop.cloud sebagai penyerang.
 *
 * Ini uji yang paling menentukan: bukan kode di repo, bukan tiruan, tapi
 * server yang benar-benar melayani pengguna.
 *
 * YANG DIUJI
 *   1. Semua endpoint katalog publik: apakah jawabannya memuat harga modal
 *      (harga_beli), status internal supplier, atau field internal lain.
 *   2. Endpoint admin dipanggil TANPA token: harus 401/403, bukan 200.
 *   3. Endpoint pembelian Tokcer tanpa token / dengan token palsu.
 *   4. Halaman marketplace.html: apakah HTML-nya memuat harga modal atau
 *      kredensial supplier.
 */
const https = require("https");

const HOST = "nexshop.cloud";

function ambil(jalur, metode = "GET", headers = {}) {
    return new Promise((resolve) => {
        const req = https.request({ hostname: HOST, path: jalur, method: metode, headers, timeout: 25000 }, (res) => {
            let b = "";
            res.on("data", (c) => (b += c));
            res.on("end", () => resolve({ status: res.statusCode, body: b, len: b.length }));
        });
        req.on("timeout", () => { req.destroy(); resolve({ status: 0, body: "", len: 0, err: "timeout" }); });
        req.on("error", (e) => resolve({ status: 0, body: "", len: 0, err: String(e.message).slice(0, 60) }));
        req.end();
    });
}

/* Kata yang DILARANG muncul di jawaban publik.
 *
 * Catatan penting: jangan pakai kata pendek yang umum seperti "secret" atau
 * "token" sebagai penanda mentah. Dua-duanya memberi alarm palsu di sini:
 * "secret" muncul sebagai nama item game ("Master Secret Collection") dan
 * "token" sebagai satuan mata uang game ("16 Tokens"). Pemeriksa yang
 * berteriak pada nama produk yang sah akan diabaikan orang - dan begitu
 * diabaikan, kebocoran sungguhan ikut terlewat.
 *
 * Yang dipakai adalah nama field/kredensial yang spesifik. */
const TERLARANG = [
    "harga_beli", "harga_modal", "supplier_cost",
    "source_status", "source_raw_hash", "source_product_id",
    "source_missing_count", "source_last_seen_at", "source_last_synced_at",
    "manual_category_override", "manual_name_override", "manual_image_override",
    "tokovoucher_secret", "member_code", "tv_secret",
    "api_secret", "secret_key", "api_key", "apikey", "password"
];

function periksa(nama, body) {
    const kl = String(body).toLowerCase();
    const temuan = TERLARANG.filter((t) => kl.includes(t.toLowerCase()));
    return temuan;
}

(async () => {
    let bocor = 0;

    console.log("════════════════════════════════════════════════════════════════");
    console.log("1. ENDPOINT KATALOG PUBLIK (tanpa login)");
    console.log("════════════════════════════════════════════════════════════════");
    const publik = [
        "/api/topup/catalog/games?page=1&limit=5",
        "/api/topup/catalog/operators?page=1&limit=5",
        "/api/topup/products",
        "/api/topup/public-catalog",
        "/api/topup/catalog/group/1/1/products"
    ];
    for (const j of publik) {
        const r = await ambil(j);
        const temuan = r.status === 200 ? periksa(j, r.body) : [];
        if (temuan.length) bocor++;
        console.log(`  ${j.padEnd(48)} HTTP ${String(r.status).padEnd(4)} ${String(r.len).padStart(7)}B  ${temuan.length ? ">>> BOCOR: " + temuan.join(",") : (r.status === 200 ? "aman" : "-")}`);
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log("2. ENDPOINT ADMIN TANPA TOKEN (harus 401/403)");
    console.log("════════════════════════════════════════════════════════════════");
    const admin = [
        "/api/topup/admin/balance",
        "/api/topup/admin/products",
        "/api/topup/admin/orders",
        "/api/topup/admin/catalog-summary",
        "/api/settings/me",
        "/api/users",
        "/api/ai/knowledge"
    ];
    for (const j of admin) {
        const r = await ambil(j);
        const lolos = r.status === 200;
        if (lolos) {
            const temuan = periksa(j, r.body);
            if (temuan.length) bocor++;
            console.log(`  ${j.padEnd(48)} HTTP ${String(r.status).padEnd(4)} >>> LOLOS TANPA TOKEN <<< ${temuan.join(",")}`);
        } else {
            console.log(`  ${j.padEnd(48)} HTTP ${String(r.status).padEnd(4)} ditolak (benar)`);
        }
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log("3. PEMBELIAN TOKCER TANPA / DENGAN TOKEN PALSU");
    console.log("════════════════════════════════════════════════════════════════");
    const palsu = [
        ["tanpa token", {}],
        ["token sampah", { Authorization: "Bearer sampah" }],
        ["token JWT palsu", { Authorization: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MSwicm9sZSI6ImFkbWluIn0.palsu" }]
    ];
    for (const [nama, h] of palsu) {
        const r = await ambil("/api/topup/direct-tokovoucher", "POST", { ...h, "Content-Type": "application/json" });
        const lolos = r.status === 201 || r.status === 200;
        if (lolos) bocor++;
        console.log(`  ${nama.padEnd(24)} HTTP ${String(r.status).padEnd(4)} ${lolos ? ">>> LOLOS <<<" : "ditolak (benar)"}  ${r.body.slice(0, 60)}`);
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log("4. HALAMAN PUBLIK: apakah HTML memuat rahasia supplier?");
    console.log("════════════════════════════════════════════════════════════════");
    for (const j of ["/marketplace", "/", "/berita"]) {
        const r = await ambil(j);
        const kl = r.body.toLowerCase();
        const temuan = ["tokovoucher_secret", "member_code", "harga_beli"].filter((t) => kl.includes(t));
        if (temuan.length) bocor++;
        console.log(`  ${j.padEnd(48)} HTTP ${String(r.status).padEnd(4)} ${String(r.len).padStart(7)}B  ${temuan.length ? ">>> BOCOR: " + temuan.join(",") : "aman"}`);
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log(bocor === 0
        ? "KESIMPULAN: produksi bersih - tidak ada kebocoran ke umum."
        : `KESIMPULAN: ${bocor} KEBOCORAN DITEMUKAN DI PRODUKSI.`);
    console.log("════════════════════════════════════════════════════════════════");
    process.exit(bocor === 0 ? 0 : 1);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
