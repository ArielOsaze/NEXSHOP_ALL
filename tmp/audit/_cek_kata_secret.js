/* Di mana tepatnya kata "secret" muncul di /api/topup/products?
 *
 * Setelah kolom internal dibersihkan, ukuran turun 4,80 MB -> 1,73 MB dan
 * source_status/manual_* sudah hilang. Tapi pencari kata masih menemukan
 * "secret". Perlu dipastikan apakah itu:
 *   (a) kredensial sungguhan yang bocor, atau
 *   (b) bagian dari kata lain / nama produk / deskripsi.
 *
 * Skrip ini mencari konteks di sekitarnya, bukan sekadar keberadaannya.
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
    const body = r.body;
    console.log("HTTP", r.status, "|", (body.length / 1024 / 1024).toFixed(2), "MB");

    /* Cari semua kemunculan "secret" beserta konteksnya. */
    const kl = body.toLowerCase();
    const konteks = [];
    let i = kl.indexOf("secret");
    while (i >= 0 && konteks.length < 12) {
        konteks.push(body.slice(Math.max(0, i - 70), i + 70).replace(/\s+/g, " "));
        i = kl.indexOf("secret", i + 1);
    }

    console.log("\n════ KEMUNCULAN 'secret' (" + konteks.length + " contoh) ════");
    if (!konteks.length) console.log("  (tidak ada)");
    for (const k of konteks) console.log("  ..." + k + "...");

    /* Kredensial supplier yang sesungguhnya berbahaya. */
    const bahaya = ["tokovoucher_secret", "member_code", "tv_secret", "api_secret",
        "secret_key", "apikey", "api_key", "password", "token"];
    console.log("\n════ KREDENSIAL SUNGGUHAN ════");
    for (const b of bahaya) {
        const n = kl.split(b.toLowerCase()).length - 1;
        console.log(`  ${b.padEnd(20)} ${n === 0 ? "tidak ada" : n + " kemunculan  <<< PERIKSA"}`);
    }

    /* Konfirmasi produk nonaktif sudah hilang. */
    let produk = null;
    try { produk = JSON.parse(body); } catch { /* biarkan */ }
    if (Array.isArray(produk)) {
        console.log("\n════ PRODUK ════");
        console.log("  total dikirim:", produk.length, "(sebelumnya 2159)");
        const kunci = new Set();
        produk.forEach((p) => Object.keys(p || {}).forEach((k) => kunci.add(k)));
        console.log("  kolom per produk:", kunci.size, "(sebelumnya 35)");
        console.log("  kolom:", [...kunci].sort().join(", "));
        const adaSource = produk.some((p) => p && (p.source_status !== undefined || p.source_raw_hash !== undefined));
        console.log("  masih ada kolom source_*?", adaSource ? "YA" : "tidak (bersih)");
    }
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
