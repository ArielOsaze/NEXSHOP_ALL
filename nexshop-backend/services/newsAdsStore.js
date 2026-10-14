"use strict";
/**
 * newsAdsStore.js
 * Penyimpanan iklan portal berita NexShop News + permintaan pemasangan iklan.
 *
 * ARAHAN PEMILIK TOKO (verbatim):
 *   "bagusin lagi tambahkan fitur fitur berita lagi biar proper trs
 *    tambahkan siapa tau ada pihak yg mau isi iklan"
 *
 * KENAPA BERKAS, BUKAN TABEL
 *   Sama seperti newsPushStore: membuat tabel baru butuh akses DDL ke
 *   project Supabase NexShop yang tidak tersedia dari sisi pengembang.
 *   Berkas disimpan di /var/lib/nexshop/ (bertahan melewati deploy) dan
 *   bisa diimpor ke tabel kapan saja.
 *
 * ISI BERKAS
 *   iklan[]     -- daftar iklan: slot, gambar, tautan, periode, statistik
 *   permintaan[] -- permintaan pemasangan dari halaman /pasang-iklan
 *
 * SLOT YANG TERSEDIA
 *   header      -- banner lebar di bawah menu portal
 *   sidebar     -- kotak di kolom kanan
 *   dalam-artikel -- sisipan di tengah isi artikel
 *   footer      -- banner di atas footer portal
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const JALUR_UTAMA = process.env.NEWS_ADS_STORE || "/var/lib/nexshop/news-ads.json";
const JALUR_CADANGAN = path.join(__dirname, "..", "data", "news-ads.json");

/* Slot iklan yang sah.
   "dalam-daftar" = sisipan di antara kartu berita pada daftar artikel.
   Slot ini penting: pembaca yang menggulir daftar berita melewati banyak
   kartu, jadi iklan di tengah daftar terbaca tanpa mengganggu. */
const SLOT_SAH = ["header", "sidebar", "dalam-artikel", "dalam-daftar", "footer"];
const MAKS_IKLAN = 500;
const MAKS_PERMINTAAN = 2000;

function jalurAktif() {
    try {
        fs.mkdirSync(path.dirname(JALUR_UTAMA), { recursive: true });
        return JALUR_UTAMA;
    } catch (_) {
        fs.mkdirSync(path.dirname(JALUR_CADANGAN), { recursive: true });
        return JALUR_CADANGAN;
    }
}

function bentukKosong() {
    return { versi: 1, iklan: [], permintaan: [] };
}

function baca() {
    try {
        const j = JSON.parse(fs.readFileSync(jalurAktif(), "utf8"));
        return {
            versi: 1,
            iklan: Array.isArray(j.iklan) ? j.iklan : [],
            permintaan: Array.isArray(j.permintaan) ? j.permintaan : []
        };
    } catch (_) {
        return bentukKosong();
    }
}

function simpan(data) {
    const jalur = jalurAktif();
    const sementara = jalur + ".tmp";
    fs.writeFileSync(sementara, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(sementara, jalur);
    return data;
}

/* ── Iklan ─────────────────────────────────────────────────────────────── */

function rapikanIklan(masukan, lama = {}) {
    const sekarang = new Date().toISOString();
    const slot = SLOT_SAH.includes(masukan.slot) ? masukan.slot : (lama.slot || "sidebar");
    return {
        id: lama.id || ("ad_" + crypto.randomBytes(6).toString("hex")),
        slot,
        pemasang: String(masukan.pemasang || lama.pemasang || "").trim().slice(0, 80),
        judul: String(masukan.judul || lama.judul || "").trim().slice(0, 120),
        teks: String(masukan.teks || lama.teks || "").trim().slice(0, 200),
        gambar_url: String(masukan.gambar_url || lama.gambar_url || "").trim().slice(0, 500),
        link_url: String(masukan.link_url || lama.link_url || "").trim().slice(0, 500),
        mulai: masukan.mulai || lama.mulai || sekarang,
        selesai: masukan.selesai || lama.selesai || null,
        aktif: masukan.aktif === undefined ? (lama.aktif === undefined ? true : lama.aktif) : Boolean(masukan.aktif),
        tayang: Number(lama.tayang || 0),
        klik: Number(lama.klik || 0),
        dibuat: lama.dibuat || sekarang,
        diubah: sekarang
    };
}

/** Apakah iklan sedang tayang (aktif + dalam periode)? */
function sedangTayang(iklan, sekarang = new Date()) {
    if (!iklan || !iklan.aktif) return false;
    const kini = sekarang.getTime();
    if (iklan.mulai && new Date(iklan.mulai).getTime() > kini) return false;
    if (iklan.selesai && new Date(iklan.selesai).getTime() < kini) return false;
    return true;
}

/** Iklan yang layak tayang pada satu slot (urut terbaru dulu). */
function iklanAktif(slot) {
    const data = baca();
    return data.iklan
        .filter((x) => x.slot === slot && sedangTayang(x))
        .sort((a, b) => String(b.dibuat).localeCompare(String(a.dibuat)));
}

function tambahIklan(masukan) {
    const data = baca();
    if (data.iklan.length >= MAKS_IKLAN) data.iklan.shift();
    const baru = rapikanIklan(masukan);
    data.iklan.push(baru);
    simpan(data);
    return baru;
}

function ubahIklan(id, masukan) {
    const data = baca();
    const i = data.iklan.findIndex((x) => x.id === id);
    if (i < 0) return null;
    data.iklan[i] = rapikanIklan(masukan, data.iklan[i]);
    simpan(data);
    return data.iklan[i];
}

function hapusIklan(id) {
    const data = baca();
    const sebelum = data.iklan.length;
    data.iklan = data.iklan.filter((x) => x.id !== id);
    if (data.iklan.length !== sebelum) simpan(data);
    return sebelum - data.iklan.length;
}

/** Hitung satu tayangan (dipanggil saat iklan dikirim ke halaman). */
function catatTayang(id, jumlah = 1) {
    const data = baca();
    const x = data.iklan.find((i) => i.id === id);
    if (!x) return false;
    x.tayang = Number(x.tayang || 0) + jumlah;
    simpan(data);
    return true;
}

/** Hitung satu klik + kembalikan tautan tujuannya. */
function catatKlik(id) {
    const data = baca();
    const x = data.iklan.find((i) => i.id === id);
    if (!x) return null;
    x.klik = Number(x.klik || 0) + 1;
    simpan(data);
    return x.link_url || null;
}

/* ── Permintaan pemasangan iklan ───────────────────────────────────────── */

function tambahPermintaan(masukan) {
    const data = baca();
    if (data.permintaan.length >= MAKS_PERMINTAAN) data.permintaan.shift();
    const baris = {
        id: "req_" + crypto.randomBytes(6).toString("hex"),
        nama: String(masukan.nama || "").trim().slice(0, 80),
        kontak: String(masukan.kontak || "").trim().slice(0, 120),
        usaha: String(masukan.usaha || "").trim().slice(0, 120),
        slot: SLOT_SAH.includes(masukan.slot) ? masukan.slot : "",
        pesan: String(masukan.pesan || "").trim().slice(0, 1000),
        status: "baru",
        dibuat: new Date().toISOString()
    };
    data.permintaan.push(baris);
    simpan(data);
    return baris;
}

function ubahStatusPermintaan(id, status) {
    const data = baca();
    const x = data.permintaan.find((p) => p.id === id);
    if (!x) return null;
    x.status = ["baru", "dihubungi", "selesai", "ditolak"].includes(status) ? status : x.status;
    x.diubah = new Date().toISOString();
    simpan(data);
    return x;
}

/** Ringkasan untuk halaman admin. */
function ringkasan() {
    const data = baca();
    const kini = new Date();
    return {
        total: data.iklan.length,
        tayang: data.iklan.filter((x) => sedangTayang(x, kini)).length,
        tayangHitung: data.iklan.reduce((s, x) => s + Number(x.tayang || 0), 0),
        klikHitung: data.iklan.reduce((s, x) => s + Number(x.klik || 0), 0),
        permintaanBaru: data.permintaan.filter((p) => p.status === "baru").length
    };
}

module.exports = {
    baca, simpan,
    iklanAktif, tambahIklan, ubahIklan, hapusIklan, catatTayang, catatKlik,
    tambahPermintaan, ubahStatusPermintaan,
    ringkasan, sedangTayang, SLOT_SAH,
    jalur: jalurAktif
};
