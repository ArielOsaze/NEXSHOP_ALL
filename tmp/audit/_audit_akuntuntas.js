/* UJI ENDPOINT /api/akuntuntas DI PRODUKSI — sebagai penyerang.
 *
 * KENAPA
 *   Rute ini ditemukan di server (bukan di repo): jembatan pembayaran
 *   AkunTuntas yang memakai IP NexShop untuk iPaymu. Dipasang tanpa middleware
 *   auth (`app.use("/api/akuntuntas", ...)`), jadi pertahanannya hanya header
 *   rahasia. Berkasnya juga punya nilai cadangan yang ditulis langsung di kode:
 *       process.env.AKUNTUNTAS_BRIDGE_SECRET || "ganti-rahasia-ini"
 *   Kalau env-nya tidak di-set, siapa pun yang membaca kode bisa memakai
 *   nilai itu untuk membuat transaksi pembayaran lewat akun iPaymu NexShop.
 *
 * YANG DIUJI
 *   1. /bayar dan /status tanpa header rahasia        -> harus 401
 *   2. dengan nilai cadangan "ganti-rahasia-ini"      -> harus 401
 *   3. dengan rahasia kosong / acak                   -> harus 401
 *   4. /webhook (tanpa periksaRahasia)                -> apakah bisa disalahgunakan?
 *   5. apakah endpoint ini membocorkan kredensial iPaymu di jawabannya
 */
const https = require("https");

const HOST = "nexshop.cloud";

function panggil(jalur, body, headers = {}) {
    return new Promise((resolve) => {
        const teks = JSON.stringify(body || {});
        const req = https.request({
            hostname: HOST, path: jalur, method: "POST", timeout: 30000,
            headers: {
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(teks),
                ...headers
            }
        }, (res) => {
            let b = "";
            res.on("data", (c) => (b += c));
            res.on("end", () => resolve({ status: res.statusCode, body: b.slice(0, 300) }));
        });
        req.on("timeout", () => { req.destroy(); resolve({ status: 0, body: "timeout" }); });
        req.on("error", (e) => resolve({ status: 0, body: String(e.message).slice(0, 60) }));
        req.write(teks);
        req.end();
    });
}

(async () => {
    let bocor = 0;
    const cek = (nama, aman, detail) => {
        console.log(`  ${aman ? "AMAN " : ">>> BOCOR <<<"}  ${nama}${detail ? "  " + detail : ""}`);
        if (!aman) bocor++;
    };

    console.log("════════════════════════════════════════════════════════════════");
    console.log("1. /api/akuntuntas/bayar — TANPA header rahasia");
    console.log("════════════════════════════════════════════════════════════════");
    {
        const r = await panggil("/api/akuntuntas/bayar", { nominal: 10000 });
        cek("tanpa header", r.status === 401, `HTTP ${r.status} ${r.body.slice(0, 60)}`);
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log("2. /bayar — dengan NILAI CADANGAN yang ada di kode");
    console.log("════════════════════════════════════════════════════════════════");
    for (const rahasia of ["ganti-rahasia-ini", "", " ", "GANTI-RAHASIA-INI"]) {
        const r = await panggil("/api/akuntuntas/bayar", { nominal: 10000 }, { "x-jembatan-rahasia": rahasia });
        cek(`rahasia ${JSON.stringify(rahasia).slice(0, 22)}`, r.status === 401, `HTTP ${r.status}`);
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log("3. /bayar — rahasia acak panjang");
    console.log("════════════════════════════════════════════════════════════════");
    for (const rahasia of ["a".repeat(32), "nexshop", "admin", "test123"]) {
        const r = await panggil("/api/akuntuntas/bayar", { nominal: 10000 }, { "x-jembatan-rahasia": rahasia });
        cek(`rahasia ${JSON.stringify(rahasia).slice(0, 22)}`, r.status === 401, `HTTP ${r.status}`);
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log("4. /status — tanpa rahasia");
    console.log("════════════════════════════════════════════════════════════════");
    {
        const r = await panggil("/api/akuntuntas/status", { ref: "X" });
        cek("tanpa header", r.status === 401, `HTTP ${r.status}`);
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log("5. /webhook — TIDAK memakai periksaRahasia");
    console.log("════════════════════════════════════════════════════════════════");
    {
        const r = await panggil("/api/akuntuntas/webhook", { ref: "UJI", status: "berhasil" });
        console.log(`  HTTP ${r.status}  ${r.body.slice(0, 120)}`);
        console.log("  (webhook memang perlu bisa dipanggil iPaymu; yang penting tidak");
        console.log("   membocorkan kredensial dan tidak mengubah data NexShop)");
        const kl = r.body.toLowerCase();
        const rahasiaBocor = ["apikey", "api_key", "secret", "va:", "signature"].filter((t) => kl.includes(t));
        cek("jawaban webhook tidak memuat kredensial", rahasiaBocor.length === 0, rahasiaBocor.join(","));
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log("6. /bayar dengan rahasia BENAR tapi body kosong (uji batas)");
    console.log("════════════════════════════════════════════════════════════════");
    console.log("  (dilewati: tidak punya rahasianya, dan tidak boleh menebak)");

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log(bocor === 0
        ? "KESIMPULAN: endpoint AkunTuntas tertutup untuk umum - nilai cadangan di kode TIDAK berlaku."
        : `KESIMPULAN: ${bocor} MASALAH DITEMUKAN.`);
    console.log("════════════════════════════════════════════════════════════════");
    process.exit(bocor === 0 ? 0 : 1);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
