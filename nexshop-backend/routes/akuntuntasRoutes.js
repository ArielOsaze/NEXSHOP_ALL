// Jembatan pembayaran AkunTuntas.
//
// Server NexShop dipakai sebagai perantara karena alamat IP-nya sudah
// terdaftar di iPaymu. Server ini hanya meneruskan permintaan pembuatan
// transaksi dan pemeriksaan status; seluruh urusan lisensi tetap dipegang
// oleh server AkunTuntas.
//
// Berkas ini berdiri sendiri dan tidak mengubah bagian NexShop yang lain.

const express = require("express");
const crypto = require("crypto");
const https = require("https");
const router = express.Router();

const { getApiKeys } = require("../config/settings");

const RAHASIA_JEMBATAN =
    process.env.AKUNTUNTAS_BRIDGE_SECRET || "ganti-rahasia-ini";

function alamatIpaymu(produksi) {
    return produksi
        ? "https://my.ipaymu.com/api/v2"
        : "https://sandbox.ipaymu.com/api/v2";
}

// Cap waktu iPaymu memakai jam Jakarta, bukan UTC.
function capWaktuJakarta() {
    const sekarang = new Date();
    const wib = new Date(sekarang.getTime() + 7 * 60 * 60 * 1000);
    const p = (n) => String(n).padStart(2, "0");
    return (
        `${wib.getUTCFullYear()}${p(wib.getUTCMonth() + 1)}${p(wib.getUTCDate())}` +
        `${p(wib.getUTCHours())}${p(wib.getUTCMinutes())}${p(wib.getUTCSeconds())}`
    );
}

function tandaTangan(va, apiKey, badan) {
    const hash = crypto
        .createHash("sha256")
        .update(JSON.stringify(badan))
        .digest("hex")
        .toLowerCase();
    const stringToSign = `POST:${va}:${hash}:${apiKey}`;
    return crypto.createHmac("sha256", apiKey).update(stringToSign).digest("hex");
}

function panggilIpaymu(jalur, badan, va, apiKey, produksi, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
        const teks = JSON.stringify(badan);
        const opsi = {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
                va,
                signature: tandaTangan(va, apiKey, badan),
                timestamp: capWaktuJakarta(),
                "Content-Length": Buffer.byteLength(teks),
            },
            timeout: timeoutMs,
            agent: new https.Agent({ family: 4 }),
        };

        const permintaan = https.request(
            `${alamatIpaymu(produksi)}${jalur}`,
            opsi,
            (jawaban) => {
                let isi = "";
                jawaban.on("data", (c) => (isi += c));
                jawaban.on("end", () => {
                    try {
                        resolve(JSON.parse(isi));
                    } catch {
                        reject(new Error(`Jawaban tidak terbaca: ${isi.slice(0, 160)}`));
                    }
                });
            },
        );

        permintaan.on("timeout", () => {
            permintaan.destroy(new Error(`Timeout ${timeoutMs}ms menghubungi iPaymu`));
        });
        permintaan.on("error", reject);
        permintaan.write(teks);
        permintaan.end();
    });
}

function periksaRahasia(req, res, next) {
    const dikirim = req.get("x-jembatan-rahasia") || "";
    const sama =
        dikirim.length === RAHASIA_JEMBATAN.length &&
        crypto.timingSafeEqual(Buffer.from(dikirim), Buffer.from(RAHASIA_JEMBATAN));
    if (!sama) {
        return res.status(401).json({ ok: false, pesan: "Tidak berwenang." });
    }
    next();
}

// Membuat transaksi pembayaran.
router.post("/bayar", periksaRahasia, async (req, res) => {
    try {
        const {
            referenceId, jumlah, namaPaket, nama, email, wa,
            returnUrl, notifyUrl, cancelUrl,
        } = req.body || {};

        if (!referenceId || !jumlah || !nama || !email || !wa) {
            return res.status(400).json({
                ok: false,
                pesan: "Data pembayaran belum lengkap.",
            });
        }

        const kunci = await getApiKeys();
        if (!kunci.ipaymu_va || !kunci.ipaymu_api_key) {
            return res.status(503).json({
                ok: false,
                pesan: "Kunci iPaymu belum diatur.",
            });
        }

        const badan = {
            product: [namaPaket || "Lisensi AkunTuntas"],
            qty: [1],
            price: [Number(jumlah)],
            description: [namaPaket || "Lisensi AkunTuntas"],
            returnUrl,
            notifyUrl,
            cancelUrl,
            referenceId,
            buyerName: nama,
            buyerEmail: email,
            buyerPhone: wa,
        };

        const jawaban = await panggilIpaymu(
            "/payment", badan,
            kunci.ipaymu_va, kunci.ipaymu_api_key, !!kunci.ipaymu_is_production,
        );

        if (Number(jawaban.Status) !== 200 || !jawaban.Data || !jawaban.Data.Url) {
            return res.status(502).json({
                ok: false,
                pesan: jawaban.Message || "iPaymu menolak transaksi.",
            });
        }

        return res.json({
            ok: true,
            sesi: jawaban.Data.SessionID,
            tautan: jawaban.Data.Url,
        });
    } catch (e) {
        return res.status(502).json({
            ok: false,
            pesan: e.message || "Gagal menghubungi iPaymu.",
        });
    }
});

// Memeriksa status satu transaksi.
router.post("/status", periksaRahasia, async (req, res) => {
    try {
        const trxId = (req.body && req.body.trxId) || "";
        if (!trxId) {
            return res.status(400).json({ ok: false, pesan: "Nomor transaksi wajib." });
        }

        const kunci = await getApiKeys();
        const jawaban = await panggilIpaymu(
            "/transaction", { transactionId: String(trxId) },
            kunci.ipaymu_va, kunci.ipaymu_api_key, !!kunci.ipaymu_is_production,
        );

        if (Number(jawaban.Status) !== 200 || !jawaban.Data) {
            return res.status(502).json({
                ok: false,
                pesan: jawaban.Message || "Gagal membaca status transaksi.",
            });
        }

        return res.json({
            ok: true,
            status: jawaban.Data.Status,
            jumlah: jawaban.Data.Amount,
            acuan: jawaban.Data.ReferenceId,
        });
    } catch (e) {
        return res.status(502).json({
            ok: false,
            pesan: e.message || "Gagal menghubungi iPaymu.",
        });
    }
});

// Menyambung panggilan webhook iPaymu: isi panggilan diteruskan ke server
// AkunTuntas, yang lalu memeriksa sendiri ke iPaymu sebelum menerbitkan
// lisensi. Dengan begitu jembatan ini tidak perlu menyimpan data lisensi.
router.post("/webhook", async (req, res) => {
    try {
        const tujuan = process.env.AKUNTUNTAS_NOTIFY_URL || "";
        if (!tujuan) {
            return res.status(503).json({ ok: false, pesan: "Alamat tujuan belum diatur." });
        }

        const badan = JSON.stringify(req.body || {});
        const url = new URL(tujuan);

        const opsi = {
            method: "POST",
            hostname: url.hostname,
            path: url.pathname + url.search,
            headers: {
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(badan),
            },
            timeout: 20000,
        };

        const permintaan = https.request(opsi, (jawaban) => {
            let isi = "";
            jawaban.on("data", (c) => (isi += c));
            jawaban.on("end", () => {
                res.status(jawaban.statusCode || 200).send(isi || "{}");
            });
        });

        permintaan.on("timeout", () => {
            permintaan.destroy(new Error("Timeout meneruskan webhook"));
        });
        permintaan.on("error", (e) => {
            res.status(502).json({ ok: false, pesan: e.message });
        });
        permintaan.write(badan);
        permintaan.end();
    } catch (e) {
        return res.status(500).json({ ok: false, pesan: e.message });
    }
});

module.exports = router;
