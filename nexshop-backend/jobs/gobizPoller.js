"use strict";

// Poller riwayat transaksi GoBiz: alternatif tanpa HP untuk mencocokkan
// pembayaran QRIS ke order pending. Hanya jalan kalau sesi GoBiz sudah ada.
const gobiz = require("../services/gobizService");

const INTERVAL_MS = 30 * 1000;

async function sekali() {
    if (!(await gobiz.bacaSesi())) return;
    try {
        const hasil = await gobiz.cocokkanPembayaran({ menit: 90 });
        if (hasil.dicocokkan) console.log("[gobiz] order lunas dicocokkan:", hasil.dicocokkan);
    } catch (e) {
        console.log("[gobiz] poll gagal:", e.message);
    }
}

function startGobizPoller() {
    setInterval(sekali, INTERVAL_MS);
    console.log("⏱️  GoBiz poller aktif (30 detik) — hanya jika sesi tersedia");
}

module.exports = { startGobizPoller, sekali };
