"use strict";
/**
 * newsNotifyPoller.js
 * Penjadwal notifikasi berita NexShop News.
 *
 * Tugasnya: memeriksa apakah ada berita baru, lalu memanggil
 * newsNotifyService untuk mengirim notifikasi Web Push (dan digest
 * WhatsApp/email kalau ada pelanggan yang mengisi nomornya).
 *
 * Mengapa penjadwal, bukan menempel di fungsi "publish"?
 *   Artikel bisa masuk lewat beberapa jalan: dashboard admin, skrip redaksi
 *   (editorial/*.js), atau artikel terjadwal. Kalau notifikasi ditempel di
 *   salah satu jalan saja, berita dari jalan lain tidak pernah
 *   diberitakan. Penjadwal memeriksa tabel berita langsung, jadi semua
 *   jalan tertangkap.
 *
 * Interval 5 menit; jeda kirim sebenarnya diatur di newsNotifyService
 * (push 30 menit, WhatsApp/email 3 jam).
 */

const { kirimNotifikasiBerita } = require("../services/newsNotifyService");

const POLL_INTERVAL_MS = Math.max(2 * 60 * 1000, Number(process.env.NEWS_NOTIFY_POLL_INTERVAL_MS || 5 * 60 * 1000));
const FIRST_RUN_DELAY_MS = 90 * 1000; // beri waktu server selesai start

let _mulai = false;

async function jalankanSekali() {
    try {
        const hasil = await kirimNotifikasiBerita();
        const p = hasil.push || {};
        const d = hasil.digest || {};
        if (p.dikirim || d.waTerkirim || d.emailTerkirim) {
            console.log(`[notif-berita] push=${p.dikirim || 0} wa=${d.waTerkirim || 0} email=${d.emailTerkirim || 0}`);
        }
        return hasil;
    } catch (err) {
        console.error("[notif-berita] error:", err && err.message);
        return { error: String(err && err.message) };
    }
}

function mulaiPollerNotifikasiBerita() {
    if (_mulai) return;
    _mulai = true;
    setTimeout(() => {
        jalankanSekali();
        setInterval(jalankanSekali, POLL_INTERVAL_MS).unref();
    }, FIRST_RUN_DELAY_MS).unref();
    console.log(`⏱️  Notifikasi berita aktif (cek tiap ${Math.round(POLL_INTERVAL_MS / 60000)} menit)`);
}

module.exports = { mulaiPollerNotifikasiBerita, jalankanSekali };
