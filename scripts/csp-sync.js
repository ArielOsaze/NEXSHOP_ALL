#!/usr/bin/env node
/**
 * SINKRONKAN HASH CSP DENGAN SEMUA HALAMAN
 * =========================================
 *
 * MASALAH YANG DISELESAIKAN
 * -------------------------
 * Ada TIGA jebakan yang membuat perbaikan CSP berulang kali gagal:
 *
 * 1. BATAS NGINX. Nginx menolak parameter lebih dari ~4096 karakter, dan
 *    directive add_header Content-Security-Policy "..." dihitung sebagai
 *    SATU parameter. Kalau daftar hash tumbuh melewatinya:
 *      nginx: [emerg] too long parameter, probably missing terminating """
 *    Akibatnya CSP baru TIDAK BISA dipasang sama sekali.
 *
 * 2. HASH BASI MENUMPUK. Setiap halaman diubah, hash baru ditambahkan tapi
 *    yang lama tidak pernah dibuang. Daftar tumbuh sampai menembus batas,
 *    sementara hash halaman yang sedang dipakai justru bisa hilang.
 *
 * 3. AKHIR BARIS CRLF vs LF — ini yang paling berbahaya dan paling sulit
 *    terlihat. Hash CSP dihitung dari byte mentah isi blok. Git di Windows
 *    (core.autocrlf=true) menyimpan berkas lokal dengan CRLF, tapi server
 *    Linux menyajikannya dengan LF. Blok yang sama menghasilkan hash
 *    BERBEDA, jadi hash yang dihitung di Windows SELALU salah di server
 *    dan blok inline tetap diblokir walaupun hash-nya "sudah ditambahkan".
 *
 *    Karena itu script ini menormalkan akhir baris ke LF sebelum menghitung
 *    — persis seperti yang disajikan server. Itu sebabnya perhitungannya
 *    TIDAK memakai berkas lokal apa adanya.
 *
 * PEMAKAIAN
 * ---------
 *   node scripts/csp-sync.js            # periksa saja (tidak mengubah berkas)
 *   node scripts/csp-sync.js --tulis    # tulis hasilnya ke nginx-nexshop.conf
 */

"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const AKAR = path.resolve(__dirname, "..");
const FRONTEND = path.join(AKAR, "nexshop-frontend");
const CONF = path.join(AKAR, "nginx-nexshop.conf");

// Batas nginx: satu parameter maksimum ~4096 byte. Sisakan margin supaya
// perubahan directive lain tidak langsung menabrak batas.
const BATAS_NGINX = 4096;
const MARGIN = 200;

/**
 * Baca berkas HTML dan normalkan akhir baris ke LF.
 *
 * WAJIB: hash CSP dihitung dari byte mentah. Git di Windows menyimpan CRLF
 * sementara server Linux menyajikan LF, sehingga blok yang sama menghasilkan
 * hash berbeda. Tanpa normalisasi ini, hash yang dihitung di Windows SELALU
 * salah di server — blok inline tetap diblokir walaupun hash sudah ditambah.
 */
function bacaHtml(berkas) {
    // Dipisah memakai kode karakter supaya baris-baru tidak pernah
    // masuk ke dalam berkas ini dan merusak sintaksnya.
    const CRLF = String.fromCharCode(13, 10);
    const LF = String.fromCharCode(10);
    return fs.readFileSync(berkas, "utf8").split(CRLF).join(LF);
}

function cariHtml(dir, keluar = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (["node_modules", ".git", "vendor", "tmp"].includes(e.name)) continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) cariHtml(p, keluar);
        else if (e.name.endsWith(".html")) keluar.push(p);
    }
    return keluar;
}

/** Hitung hash tiap blok <script>/<style> inline di sebuah berkas HTML. */
function hashDariHalaman(berkas) {
    const isi = bacaHtml(berkas);
    const hasil = new Set();
    // Hanya blok TANPA atribut src/href — blok eksternal tidak butuh hash.
    const re = /<(script|style)(?![^>]*\ssrc=)(?![^>]*\shref=)[^>]*>([\s\S]*?)<\/\1>/gi;
    let m;
    while ((m = re.exec(isi))) {
        // Blok kosong tidak dijalankan peramban, jadi tidak butuh hash.
        if (!m[2].trim()) continue;
        // Tanda kutip tunggal WAJIB: CSP mensyaratkan 'sha256-...'.
        // Tanpa kutip, peramban mengabaikan sumbernya dan blok tetap diblokir.
        hasil.add("sha256-" + crypto.createHash("sha256").update(m[2], "utf8").digest("base64"));
    }
    return hasil;
}

function utama() {
    const tulis = process.argv.includes("--tulis");

    // 1. Kumpulkan hash yang benar-benar dibutuhkan, beserta asalnya.
    const butuh = new Map(); // hash -> Set(nama berkas)
    for (const berkas of cariHtml(FRONTEND)) {
        for (const h of hashDariHalaman(berkas)) {
            if (!butuh.has(h)) butuh.set(h, new Set());
            butuh.get(h).add(path.relative(FRONTEND, berkas));
        }
    }

    // 2. Baca CSP yang ada sekarang.
    const conf = fs.readFileSync(CONF, "utf8");
    const mCsp = conf.match(/add_header Content-Security-Policy "([^"]+)" always;/);
    if (!mCsp) {
        console.error("CSP tidak ditemukan di " + CONF);
        process.exitCode = 1;
        return;
    }
    const cspLama = mCsp[1];

    // Hash bisa ada di script-src (blok <script>) atau style-src-elem
    // (blok <style>). Keduanya dikumpulkan supaya tidak tertukar.
    // Kenali hash dengan maupun tanpa kutip: berkas lama bisa berisi
    // campuran keduanya, dan perbandingan harus tetap benar.
    const ambilHash = (teks) => (teks.match(/'?sha256-[A-Za-z0-9+/=]+'?/g) || []).map((h) => h.replace(/'/g, ""));
    const hashSkripAda = new Set(ambilHash(cspLama.match(/script-src [^;]*/)[0]));
    const hashGayaAda = new Set(ambilHash(cspLama.match(/style-src-elem [^;]*/)[0]));

    // Tentukan tiap hash termasuk gaya atau skrip dengan membaca ulang
    // halaman: hash dari <style> masuk style-src-elem, sisanya script-src.
    const gayaButuh = new Set();
    const skripButuh = new Set();
    for (const berkas of cariHtml(FRONTEND)) {
        const isi = bacaHtml(berkas);
        for (const jenis of ["script", "style"]) {
            const re = new RegExp("<" + jenis + "(?![^>]*\\ssrc=)[^>]*>([\\s\\S]*?)<\\/" + jenis + ">", "gi");
            let m;
            while ((m = re.exec(isi))) {
                if (!m[1].trim()) continue;
                const h = "sha256-" + crypto.createHash("sha256").update(m[1], "utf8").digest("base64");
                (jenis === "style" ? gayaButuh : skripButuh).add(h);
            }
        }
    }

    const basiSkrip = [...hashSkripAda].filter((h) => !skripButuh.has(h));
    const basiGaya = [...hashGayaAda].filter((h) => !gayaButuh.has(h));
    const kurangSkrip = [...skripButuh].filter((h) => !hashSkripAda.has(h));
    const kurangGaya = [...gayaButuh].filter((h) => !hashGayaAda.has(h));

    console.log("  halaman diperiksa : " + cariHtml(FRONTEND).length);
    console.log("  hash dibutuhkan   : " + skripButuh.size + " skrip, " + gayaButuh.size + " gaya");
    console.log("  hash basi         : " + (basiSkrip.length + basiGaya.length) +
        " (" + basiSkrip.length + " skrip, " + basiGaya.length + " gaya)");
    console.log("  hash kurang       : " + (kurangSkrip.length + kurangGaya.length) +
        " (" + kurangSkrip.length + " skrip, " + kurangGaya.length + " gaya)");

    // Hash yang tidak dibungkus kutip diabaikan peramban. Berkas lama bisa
    // berisi campuran, jadi ini kesalahan yang wajib diperbaiki walaupun
    // daftar hash-nya sudah "lengkap".
    const tanpaKutip = [
        ...(cspLama.match(/script-src [^;]*/)[0].match(/(?<!')sha256-[A-Za-z0-9+/=]+/g) || []),
        ...(cspLama.match(/style-src-elem [^;]*/)[0].match(/(?<!')sha256-[A-Za-z0-9+/=]+/g) || [])
    ];

    if (!basiSkrip.length && !basiGaya.length && !kurangSkrip.length && !kurangGaya.length && !tanpaKutip.length) {
        console.log("\n  CSP sudah sinkron. Panjang: " + cspLama.length + " / " + BATAS_NGINX + " karakter.");
        return;
    }
    if (tanpaKutip.length) {
        console.log("\n  " + tanpaKutip.length + " hash TANPA kutip — peramban mengabaikannya, blok tetap diblokir");
    }

    if (kurangSkrip.length || kurangGaya.length) {
        console.log("\n  hash yang DITAMBAHKAN (halaman ini sebelumnya diblokir):");
        kurangSkrip.forEach((h) => console.log("    + " + h + "  <- " + [...butuh.get(h)].join(", ")));
        kurangGaya.forEach((h) => console.log("    + " + h + "  <- " + [...butuh.get(h)].join(", ")));
    }
    if (basiSkrip.length || basiGaya.length) {
        console.log("\n  hash BASI yang dibuang: " + (basiSkrip.length + basiGaya.length) + " buah");
    }

    // 3. Susun CSP baru: urutan direktif dipertahankan, hanya daftar hash
    //    di script-src dan style-src-elem yang diganti.
    //
    //    PENTING: memakai fungsi pengganti, BUKAN string. Kalau memakai
    //    string, karakter "$" di dalamnya (mis. "$&") diperlakukan sebagai
    //    pola khusus oleh String.replace dan hasilnya rusak.
    const gantiDaftar = (csp, direktif, daftar) => {
        const re = new RegExp(direktif + " ([^;]*)");
        const m = csp.match(re);
        if (!m) return csp;
        const nonHash = m[1].replace(/\s*'?sha256-[A-Za-z0-9+/=]+'?/g, " ").replace(/\s+/g, " ").trim();
        // Buang sisa tanda kutip tunggal yang menggantung (bekas hash kosong).
        const bersih = nonHash.split(" ").filter((x) => x && x !== "''" && x !== "'").join(" ");
        // CSP mensyaratkan setiap hash dibungkus tanda kutip tunggal.
        const berkutip = daftar.map((h) => "'" + h.replace(/'/g, "") + "'");
        const hasil = direktif + " " + bersih + (berkutip.length ? " " + berkutip.join(" ") : "");
        return csp.replace(re, () => hasil);
    };

    let cspBaru = cspLama;
    cspBaru = gantiDaftar(cspBaru, "script-src", [...skripButuh]);
    cspBaru = gantiDaftar(cspBaru, "style-src-elem", [...gayaButuh]);

    // Jaring pengaman: jangan pernah menulis CSP yang rusak.
    const rusak = [
        ["kutip ganda", /''/],
        ["hash kosong", /sha256-\s/],
        ["direktif kosong", /;\s*;/],
        ["spasi ganda", /\s{2,}/]
    ].filter(([, re]) => re.test(cspBaru)).map(([nama]) => nama);
    if (rusak.length) {
        console.error("\n  CSP hasil tidak valid (" + rusak.join(", ") + ") — TIDAK ditulis.");
        process.exitCode = 1;
        return;
    }

    console.log("\n  panjang CSP lama  : " + cspLama.length);
    console.log("  panjang CSP baru  : " + cspBaru.length + " / " + BATAS_NGINX +
        (cspBaru.length <= BATAS_NGINX - MARGIN ? "  (aman)" : "  TERLALU PANJANG"));

    if (cspBaru.length > BATAS_NGINX - MARGIN) {
        console.error("\n  MASIH TERLALU PANJANG. Pindahkan blok inline terbesar ke berkas eksternal,");
        console.error("  lalu jalankan ulang script ini.");
        process.exitCode = 1;
        return;
    }

    if (!tulis) {
        console.log("\n  (periksa saja — jalankan dengan --tulis untuk menerapkan)");
        return;
    }

    fs.writeFileSync(CONF, conf.replace(mCsp[0], 'add_header Content-Security-Policy "' + cspBaru + '" always;'), "utf8");
    console.log("\n  nginx-nexshop.conf diperbarui.");
    console.log("  Salin ke server lalu reload nginx:");
    console.log("    nginx -t && systemctl reload nginx");
}

utama();
