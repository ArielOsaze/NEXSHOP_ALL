"use strict";
/**
 * newsPushStore.js
 * Penyimpanan langganan notifikasi Web Push portal berita NexShop.
 *
 * KENAPA BERKAS, BUKAN TABEL
 *   Membuat tabel baru butuh akses DDL ke project Supabase NexShop
 *   (cauklmkpjwsdwqoazqlx). Akses itu TIDAK tersedia dari sisi pengembang:
 *   MCP Supabase terhubung ke project lain, dan token yang ada hanya mencakup
 *   project Lumawall. Supaya fitur ini benar-benar jalan (bukan setengah),
 *   langganan disimpan sebagai berkas JSON di /var/lib/nexshop/ — pola yang
 *   sama dengan net-monitor.js yang sudah dipakai di server ini.
 *
 *   Server NexShop hanya satu instance, jadi tidak ada penulisan bersamaan
 *   dari beberapa proses. Penulisan tetap dilakukan secara ATOMIK
 *   (tulis ke berkas sementara lalu ganti nama) supaya berkas tidak pernah
 *   setengah tertulis kalau proses berhenti mendadak.
 *
 *   Kalau nanti pemilik toko ingin memindahkannya ke tabel Supabase,
 *   berkas ini bisa diimpor apa adanya.
 *
 * PEMAKAIAN
 *   const store = require("../services/newsPushStore");
 *   const data = store.baca();
 *   store.tambahLangganan({ endpoint, keys, name, ua });
 */

const fs = require("fs");
const path = require("path");

// /var/lib/nexshop dipakai net-monitor.js untuk keadaan yang harus bertahan
// melewati deploy (git pull tidak menyentuh direktori ini).
const JALUR_UTAMA = process.env.NEWS_NOTIFY_STORE || "/var/lib/nexshop/news-notify.json";
const JALUR_CADANGAN = path.join(__dirname, "..", "data", "news-notify.json");

const MAKS_LANGGANAN = 10000;

function jalurAktif() {
    try {
        const dir = path.dirname(JALUR_UTAMA);
        fs.mkdirSync(dir, { recursive: true });
        return JALUR_UTAMA;
    } catch (_) {
        // Di komputer pengembang /var/lib mungkin tidak bisa ditulis.
        const dir = path.dirname(JALUR_CADANGAN);
        fs.mkdirSync(dir, { recursive: true });
        return JALUR_CADANGAN;
    }
}

function bentukKosong() {
    return { versi: 1, pushSubscriptions: [], terakhirPush: null, terakhirDigest: null };
}

/** Baca seluruh keadaan. Selalu mengembalikan bentuk yang lengkap. */
function baca() {
    try {
        const isi = fs.readFileSync(jalurAktif(), "utf8");
        const j = JSON.parse(isi);
        return {
            versi: 1,
            pushSubscriptions: Array.isArray(j.pushSubscriptions) ? j.pushSubscriptions : [],
            terakhirPush: j.terakhirPush || null,
            terakhirDigest: j.terakhirDigest || null
        };
    } catch (_) {
        return bentukKosong();
    }
}

/** Tulis seluruh keadaan secara atomik. */
function simpan(data) {
    const jalur = jalurAktif();
    const sementara = jalur + ".tmp";
    fs.writeFileSync(sementara, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(sementara, jalur);
    return data;
}

/** Tambah / perbarui langganan push (kunci unik = endpoint). */
function tambahLangganan({ endpoint, keys, name, ua }) {
    const data = baca();
    const daftar = data.pushSubscriptions;
    const ada = daftar.findIndex((x) => x.endpoint === endpoint);
    const baris = {
        endpoint,
        keys: { p256dh: keys?.p256dh || "", auth: keys?.auth || "" },
        name: String(name || "").slice(0, 80) || null,
        ua: String(ua || "").slice(0, 180) || null,
        created_at: ada >= 0 ? daftar[ada].created_at : new Date().toISOString(),
        updated_at: new Date().toISOString()
    };
    if (ada >= 0) daftar[ada] = baris;
    else {
        if (daftar.length >= MAKS_LANGGANAN) daftar.shift(); // buang yang paling lama
        daftar.push(baris);
    }
    return simpan(data);
}

/** Hapus langganan berdasarkan endpoint. Mengembalikan jumlah yang dihapus. */
function hapusLangganan(endpoint) {
    const data = baca();
    const sebelum = data.pushSubscriptions.length;
    data.pushSubscriptions = data.pushSubscriptions.filter((x) => x.endpoint !== endpoint);
    if (data.pushSubscriptions.length !== sebelum) simpan(data);
    return sebelum - data.pushSubscriptions.length;
}

/** Hapus beberapa endpoint sekaligus (dipakai saat push ditolak: 404/410). */
function hapusBanyak(endpointDaftar) {
    const set = new Set(endpointDaftar || []);
    if (!set.size) return 0;
    const data = baca();
    const sebelum = data.pushSubscriptions.length;
    data.pushSubscriptions = data.pushSubscriptions.filter((x) => !set.has(x.endpoint));
    if (data.pushSubscriptions.length !== sebelum) simpan(data);
    return sebelum - data.pushSubscriptions.length;
}

function catatPush(waktuIso) {
    const data = baca();
    data.terakhirPush = waktuIso;
    return simpan(data);
}

function catatDigest(waktuIso) {
    const data = baca();
    data.terakhirDigest = waktuIso;
    return simpan(data);
}

module.exports = {
    baca,
    simpan,
    tambahLangganan,
    hapusLangganan,
    hapusBanyak,
    catatPush,
    catatDigest,
    jalur: jalurAktif
};
