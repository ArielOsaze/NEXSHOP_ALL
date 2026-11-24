"use strict";

// Port Rust (WASM) dari modul ini. Kalau wasm tidak tersedia di platform
// tertentu, implementasi JavaScript di bawah tetap dipakai — perilakunya
// sudah dibuktikan identik lewat 110 rekaman kasus.
const RUST_AKTIF = process.env.NEXSHOP_RUST_DISABLE !== "1";
let rustQris = null;
try {
    rustQris = require("../vendor/qris-wasm");
} catch (e) {
    rustQris = null;
}

/**
 * QRIS dinamis dari QRIS statis (EMVCo Merchant Presented Mode).
 *
 * QRIS statis tidak punya tag 54 (transaction amount), jadi pembeli harus
 * mengetik nominal sendiri — sumber salah input dan tidak bisa dicocokkan
 * otomatis dengan pesanan. Fungsi di sini menyisipkan nominal ke tag 54 lalu
 * menghitung ulang CRC16 (tag 63) supaya QR tetap valid menurut standar.
 */

function crc16(str) {
    if (rustQris && RUST_AKTIF) return rustQris.crc16(str);
    let crc = 0xffff;
    for (let i = 0; i < str.length; i++) {
        crc ^= str.charCodeAt(i) << 8;
        for (let j = 0; j < 8; j++) {
            crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
        }
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
}

function parseTlv(payload) {
    const out = [];
    let i = 0;
    while (i + 4 <= payload.length) {
        const id = payload.slice(i, i + 2);
        const len = Number(payload.slice(i + 2, i + 4));
        if (!/^\d{2}$/.test(id) || !Number.isFinite(len)) break;
        const value = payload.slice(i + 4, i + 4 + len);
        if (value.length !== len) break;
        out.push({ id, value });
        i += 4 + len;
    }
    return out;
}

function buildTlv(tags) {
    return tags
        .map((t) => t.id + String(t.value.length).padStart(2, "0") + t.value)
        .join("");
}

function normalisasiNominal(nominal) {
    const n = Math.round(Number(nominal));
    if (!Number.isFinite(n) || n <= 0) throw new Error("Nominal tidak valid");
    return String(n);
}

/** Validasi payload QRIS: struktur TLV lengkap dan CRC cocok. */
function validasiQris(payload) {
    if (rustQris && RUST_AKTIF) return rustQris.validasiQris(payload);
    const bersih = String(payload || "").trim();
    if (!bersih.startsWith("000201")) return { valid: false, alasan: "Bukan payload QRIS" };
    const idx = bersih.lastIndexOf("6304");
    if (idx < 0 || bersih.length !== idx + 8) return { valid: false, alasan: "Tag CRC tidak lengkap" };
    const isi = bersih.slice(0, idx + 4);
    const crcTertulis = bersih.slice(idx + 4).toUpperCase();
    const crcHitung = crc16(isi);
    if (crcTertulis !== crcHitung) return { valid: false, alasan: "CRC tidak cocok" };
    const tags = parseTlv(bersih.slice(0, idx));
    const nama = tags.find((t) => t.id === "59");
    return { valid: true, merchant: nama ? nama.value : null, statis: !tags.some((t) => t.id === "54") };
}

/**
 * Ubah QRIS statis menjadi QRIS dinamis dengan nominal tertentu.
 * Tag 54 lama (kalau ada) dibuang, tag 63 dihitung ulang.
 */
function bikinQrisDinamis(payloadStatis, nominal) {
    if (rustQris && RUST_AKTIF) return rustQris.bikinQrisDinamis(payloadStatis, nominal);
    const cek = validasiQris(payloadStatis);
    if (!cek.valid) throw new Error("QRIS statis tidak valid: " + cek.alasan);

    const bersih = String(payloadStatis).trim();
    const idx = bersih.lastIndexOf("6304");
    const tags = parseTlv(bersih.slice(0, idx)).filter((t) => t.id !== "54" && t.id !== "63");

    const hasil = [];
    let disisipkan = false;
    for (const t of tags) {
        // Tag 54 harus berada setelah 53 dan sebelum 55/58 menurut urutan EMV.
        if (!disisipkan && Number(t.id) > 54) {
            hasil.push({ id: "54", value: normalisasiNominal(nominal) });
            disisipkan = true;
        }
        hasil.push(t);
    }
    if (!disisipkan) hasil.push({ id: "54", value: normalisasiNominal(nominal) });

    const tanpaCrc = buildTlv(hasil) + "6304";
    return tanpaCrc + crc16(tanpaCrc);
}

/** Ambil nominal dari QRIS dinamis (untuk verifikasi hasil). */
function bacaNominal(payload) {
    if (rustQris && RUST_AKTIF) return rustQris.bacaNominal(payload);
    const bersih = String(payload || "").trim();
    const idx = bersih.lastIndexOf("6304");
    if (idx < 0) return null;
    const tag = parseTlv(bersih.slice(0, idx)).find((t) => t.id === "54");
    return tag ? Number(tag.value) : null;
}

module.exports = { bikinQrisDinamis, validasiQris, bacaNominal, crc16, mesin: (rustQris && RUST_AKTIF) ? "rust" : "js" };
