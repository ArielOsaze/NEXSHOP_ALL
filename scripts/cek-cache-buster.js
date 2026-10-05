#!/usr/bin/env node
/**
 * PERIKSA CACHE-BUSTER ASET
 * =========================
 *
 * MASALAH YANG DISELESAIKAN
 * -------------------------
 * Berkas JS/CSS dikirim dengan header:
 *
 *   Cache-Control: public, max-age=2592000, immutable
 *
 * `immutable` artinya browser TIDAK AKAN meminta ulang berkas itu selama
 * 30 hari — bahkan saat pengguna menekan reload. Itu aman HANYA kalau URL-nya
 * berubah setiap berkas berubah (?v=...).
 *
 * Kalau berkas diubah tapi `?v=` di HTML tidak ikut diubah, browser terus
 * memakai versi lama selama 30 hari. Gejalanya sangat menyesatkan:
 *
 *   - Server sudah menyajikan kode baru (dicek dengan curl: benar)
 *   - Halaman tetap HTTP 200, tidak ada error di server
 *   - Tapi tombol tidak bereaksi, karena handler di berkas lama tidak ada
 *
 * Uji dengan browser headless SELALU lolos, karena setiap sesi baru mulai
 * dengan cache kosong — jadi bug ini tidak pernah tertangkap pengujian.
 * Yang mengalaminya hanya pengguna nyata dengan cache panas.
 *
 * Script ini membandingkan versi di HTML dengan waktu commit terakhir tiap
 * berkas. Kalau berkas diubah setelah versinya terakhir diperbarui, itu
 * dilaporkan sebagai BASI.
 *
 * PEMAKAIAN
 * ---------
 *   node scripts/cek-cache-buster.js          # periksa (exit 1 kalau basi)
 *   node scripts/cek-cache-buster.js --perbaiki   # perbarui otomatis
 */

"use strict";

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const AKAR = path.resolve(__dirname, "..");
const FRONTEND = path.join(AKAR, "nexshop-frontend");

function git(args) {
    try {
        return execSync("git " + args, { cwd: AKAR, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch (_) {
        return "";
    }
}

/** Kapan berkas terakhir berubah menurut git (epoch detik). */
function waktuCommitTerakhir(berkasRelatif) {
    const t = git('log -1 --format=%ct -- "' + berkasRelatif + '"');
    return t ? Number(t) : 0;
}

/** Semua aset yang direferensikan dengan ?v= di berkas HTML. */
function kumpulkanAset() {
    const hasil = [];
    for (const berkas of fs.readdirSync(FRONTEND).filter((f) => f.endsWith(".html"))) {
        const isi = fs.readFileSync(path.join(FRONTEND, berkas), "utf8");
        const re = /(?:src|href)="\/([a-zA-Z0-9._\/-]+\.(?:js|css))\?v=([^"&]+)"/g;
        let m;
        while ((m = re.exec(isi))) {
            hasil.push({ html: berkas, aset: m[1], versi: m[2], cocokPenuh: m[0] });
        }
    }
    return hasil;
}

/**
 * Perkirakan tanggal dari versi berbentuk 20261005-... supaya bisa
 * dibandingkan dengan waktu commit.
 */
function tanggalDariVersi(versi) {
    const m = versi.match(/^(\d{4})(\d{2})(\d{2})/);
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 1000;
}

function utama() {
    const perbaiki = process.argv.includes("--perbaiki");
    const aset = kumpulkanAset();

    // Kelompokkan per aset: versi mana yang dipakai di HTML mana
    const perAset = new Map();
    for (const a of aset) {
        if (!perAset.has(a.aset)) perAset.set(a.aset, []);
        perAset.get(a.aset).push(a);
    }

    console.log("  aset diperiksa: " + perAset.size + "\n");

    const basi = [];
    const tanpaVersiTanggal = [];

    for (const [nama, daftar] of perAset) {
        const berkasLokal = path.join(FRONTEND, nama);
        if (!fs.existsSync(berkasLokal)) continue;

        const waktuUbah = waktuCommitTerakhir("nexshop-frontend/" + nama);
        if (!waktuUbah) continue;

        for (const a of daftar) {
            const tanggalVersi = tanggalDariVersi(a.versi);
            if (tanggalVersi === null) {
                // Versi tanpa tanggal (mis. "20260825-no-float" punya tanggal;
                // yang benar-benar tanpa tanggal tidak bisa diperiksa)
                if (!/^\d{8}/.test(a.versi)) tanpaVersiTanggal.push(a);
                continue;
            }
            // Berkas diubah SETELAH tanggal di versi -> versi basi.
            // Toleransi 1 hari karena tanggal commit dan tanggal versi
            // sering ditulis di hari yang sama.
            if (waktuUbah > tanggalVersi + 86400) {
                basi.push({ ...a, waktuUbah: new Date(waktuUbah * 1000).toISOString().slice(0, 10) });
            }
        }
    }

    if (basi.length) {
        console.log("  CACHE-BUSTER BASI (" + basi.length + ") — browser akan memakai versi lama:");
        const unik = new Map();
        for (const b of basi) unik.set(b.aset, b);
        for (const [nama, b] of unik) {
            console.log("    " + nama);
            console.log("       versi di " + b.html + ": " + b.versi + "  (berkas berubah " + b.waktuUbah + ")");
        }
        console.log("");
    } else {
        console.log("  semua cache-buster masih baru\n");
    }

    if (tanpaVersiTanggal.length) {
        console.log("  versi tanpa tanggal (tidak bisa diperiksa otomatis): " + tanpaVersiTanggal.length);
        const unik = new Set(tanpaVersiTanggal.map((a) => a.aset + " -> " + a.versi));
        [...unik].slice(0, 5).forEach((x) => console.log("    " + x));
        console.log("");
    }

    if (!basi.length) {
        console.log("  Tidak ada yang perlu diperbaiki.");
        return;
    }

    if (!perbaiki) {
        console.log("  Jalankan dengan --perbaiki untuk memperbarui versinya.");
        process.exitCode = 1;
        return;
    }

    // Perbarui: ganti bagian versi dengan tanggal hari ini + penanda
    const stempel = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    let jumlah = 0;
    for (const berkas of fs.readdirSync(FRONTEND).filter((f) => f.endsWith(".html"))) {
        const jalur = path.join(FRONTEND, berkas);
        let isi = fs.readFileSync(jalur, "utf8");
        let berubah = false;
        for (const b of basi) {
            if (b.html !== berkas) continue;
            const baru = b.cocokPenuh.replace("?v=" + b.versi, "?v=" + stempel + "-cachefix-1");
            if (isi.includes(b.cocokPenuh)) {
                isi = isi.split(b.cocokPenuh).join(baru);
                berubah = true;
                jumlah++;
            }
        }
        if (berubah) fs.writeFileSync(jalur, isi, "utf8");
    }
    console.log("  " + jumlah + " referensi diperbarui ke versi " + stempel + "-cachefix-1");
    console.log("  Jangan lupa: perubahan HTML berarti hash CSP perlu disinkronkan");
    console.log("  -> node scripts/csp-sync.js --tulis");
}

utama();
