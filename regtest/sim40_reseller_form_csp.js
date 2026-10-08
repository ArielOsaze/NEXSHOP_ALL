/**
 * REGTEST: form pendaftaran reseller + sinkronisasi CSP
 *
 * Mengunci perbaikan dari keluhan nyata:
 *   - tombol "Lanjut" tidak bereaksi
 *   - tidak ada show password & konfirmasi password
 *   - pilihan cara jual masih dropdown biasa
 *   - input dipaksa putih di halaman bertema gelap
 *
 * Plus: memastikan hash CSP sinkron, karena ketidakcocokan hash membuat
 * SELURUH blok inline diblokir peramban — halaman tetap HTTP 200, tidak ada
 * error di server, tapi tombol tidak bereaksi sama sekali.
 */

"use strict";

const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const crypto = require("crypto");

const AKAR = path.resolve(__dirname, "..");
const FRONTEND = path.join(AKAR, "nexshop-frontend");

// ── Gabungan SEMUA CSS portal yang BENAR-BENAR dimuat halaman ─────────────
// Regtest lama membaca satu berkas (portal-reseller.css) yang sudah dihapus
// bersama desain lama. Membaca gabungan dari <link> di HTML membuat uji ini
// tidak bergantung pada nama berkas tertentu, dan tetap menguji hal yang
// sama: apakah aturannya ADA di CSS yang dikirim ke browser.
function __bacaCssPortal() {
    const html = fs.readFileSync(path.join(__dirname, "..", "nexshop-frontend", "portal-reseller.html"), "utf8");
    const berkas = [...html.matchAll(/href="([^"]*portal-reseller[^"]*\.css)[^"]*"/g)]
        .map((m) => m[1].replace(/^\//, ""))
        .filter((v, i, a) => a.indexOf(v) === i);
    return berkas
        .map((f) => {
            const p = path.join(__dirname, "..", "nexshop-frontend", f);
            return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
        })
        .join("\n");
}


let lulus = 0, total = 0;
const gagal = [];
function test(nama, fn) {
    total++;
    try {
        const hasil = fn();
        if (hasil === false) throw new Error("dinyatakan gagal");
        lulus++;
        console.log("  [LULUS] " + nama);
    } catch (e) {
        gagal.push(nama + " — " + e.message);
        console.log("  [GAGAL] " + nama);
        console.log("          " + e.message);
    }
}

const html = fs.readFileSync(path.join(FRONTEND, "portal-reseller.html"), "utf8");
const css = __bacaCssPortal();
const handlers = fs.readFileSync(path.join(FRONTEND, "csp-legacy-handlers.js"), "utf8");
const cspPenuh = fs.readFileSync(path.join(AKAR, "nginx-nexshop.conf"), "utf8")
    .match(/Content-Security-Policy "([^"]+)"/)[1];

console.log("\n=== Bagian A: password (show/hide + konfirmasi) ===");

test("ada field konfirmasi password yang wajib diisi", () => {
    if (!/id="regPassword2"[^>]*required/.test(html)) throw new Error("field regPassword2 wajib tidak ada");
});

test("setiap field password punya tombol tampilkan", () => {
    for (const id of ["regPassword", "regPassword2"]) {
        const re = new RegExp("data-csp-onclick=\"htogglePassword\"[^>]*data-pw=\"" + id + "\"|data-pw=\"" + id + "\"[^>]*data-csp-onclick=\"htogglePassword\"");
        if (!re.test(html)) throw new Error("tombol mata untuk " + id + " tidak ada");
    }
});

test("tombol mata mengubah tipe input, bukan menyalin nilai", () => {
    // Menyalin nilai ke field teks akan membuat password terlihat di DOM
    // dan bisa terbaca skrip lain. Yang benar: ubah atribut type.
    if (!/input\.type = tampil \? "text" : "password"/.test(html)) {
        throw new Error("harus mengubah input.type, bukan menyalin nilai");
    }
});

test("ada indikator kekuatan password", () => {
    if (!html.includes("pw-strength") || !html.includes("nilaiKekuatan")) throw new Error("indikator kekuatan tidak ada");
});

test("konfirmasi password diperiksa di klien", () => {
    if (!html.includes("Password dan ulanginya belum sama")) throw new Error("pesan ketidakcocokan tidak ada");
    if (!/password: document\.getElementById\("regPassword"\)\.value/.test(html)) {
        throw new Error("submit harus memakai field regPassword");
    }
});

console.log("\n=== Bagian B: validasi langkah 1 ===");

test("TIDAK memakai reportValidity (bisu di iOS Safari)", () => {
    if (/\.reportValidity\(\)/.test(html)) {
        throw new Error("reportValidity() tidak menampilkan pesan di iOS Safari — pakai pesan sendiri");
    }
});

test("pesan kesalahan ditulis dalam bahasa Indonesia", () => {
    for (const p of ["belum diisi", "Format email belum benar", "Password minimal 8 karakter", "NIK harus 16 angka"]) {
        if (!html.includes(p)) throw new Error("pesan '" + p + "' tidak ada");
    }
});

test("SEMUA isian salah ditandai sekaligus, bukan satu per satu", () => {
    // Kalau hanya yang pertama ditandai, pendaftar memperbaiki satu per satu
    // lalu ditolak lagi — pengalaman yang melelahkan.
    if (!/salah\.forEach\(\(\[id, pesan\]\)/.test(html)) throw new Error("tidak menandai semua kesalahan sekaligus");
});

test("submit memeriksa ulang langkah 1", () => {
    // Pendaftar bisa kembali ke langkah 1 lalu mengosongkan field.
    if (!html.includes("Ada isian di langkah 1 yang perlu diperbaiki")) {
        throw new Error("submit tidak memeriksa ulang langkah 1");
    }
});

test("tanda merah hilang saat isian diperbaiki", () => {
    if (!/addEventListener\("input", \(\) => pesanField\(id, ""\)\)/.test(html)) {
        throw new Error("tanda merah tidak dibersihkan saat mengetik");
    }
});

console.log("\n=== Bagian C: pilihan cara jual ===");

test("cara jual dipilih lewat kartu, bukan dropdown", () => {
    const kartu = (html.match(/class="channel-card"/g) || []).length;
    if (kartu < 4) throw new Error("hanya " + kartu + " kartu, harusnya 4");
    if (!html.includes('role="radiogroup"')) throw new Error("harus punya peran radiogroup untuk pembaca layar");
});

test("kartu memakai <button> supaya bisa diakses keyboard", () => {
    // <div> dengan onclick tidak bisa dijangkau Tab dan tidak bisa ditekan Enter.
    if (!/<button[^>]*class="channel-card"/.test(html)) throw new Error("kartu harus <button>, bukan <div>");
});

test("nilai tetap dikirim lewat select tersembunyi", () => {
    if (!html.includes('id="regChannel"') || !html.includes("reg-hidden-select")) {
        throw new Error("select tersembunyi tidak ada — kode pengiriman data akan rusak");
    }
});

test("cara jual wajib dipilih", () => {
    if (!html.includes("Pilih salah satu cara jualan dulu")) throw new Error("validasi cara jual tidak ada");
});

console.log("\n=== Bagian D: tema gelap ===");

test("input TIDAK dipaksa berlatar putih", () => {
    // Sisa desain terang: background #fff !important di halaman gelap
    // menghasilkan kotak putih menyala yang terlihat seperti elemen asing.
    const pos = css.indexOf(".rs-portal-page input.form-control");
    const blok = css.slice(pos, pos + 900);
    if (/background:\s*#fff\s*!important/.test(blok)) {
        throw new Error("masih ada background #fff !important pada input");
    }
});

test("daftar pilihan <option> ikut gelap", () => {
    if (!/select option\s*\{[^}]*background:\s*#0f172a/.test(css)) {
        throw new Error("option masih berlatar putih — dropdown akan menyala saat dibuka");
    }
});

test("isian otomatis peramban (autofill) ikut gelap", () => {
    // Autofill memaksa latar putih sendiri; tanpa penanganan, email &
    // password yang diisi otomatis tampak kotak putih.
    if (!/-webkit-autofill[\s\S]{0,400}?0 0 0 1000px #0f172a inset/.test(css)) {
        throw new Error("autofill masih putih");
    }
});

console.log("\n=== Bagian E: hash CSP (penyebab tombol tidak bereaksi) ===");

/** Hitung hash dari byte seperti yang disajikan server (akhir baris LF). */
function hashSepertiServer(berkas) {
    const isi = fs.readFileSync(berkas, "utf8").split("\r\n").join("\n");
    const skrip = new Set(), gaya = new Set();
    for (const jenis of ["script", "style"]) {
        const re = new RegExp("<" + jenis + "(?![^>]*\\ssrc=)[^>]*>([\\s\\S]*?)<\\/" + jenis + ">", "gi");
        let m;
        while ((m = re.exec(isi))) {
            if (!m[1].trim()) continue;
            const h = "sha256-" + crypto.createHash("sha256").update(m[1], "utf8").digest("base64");
            (jenis === "style" ? gaya : skrip).add(h);
        }
    }
    return { skrip, gaya };
}

test("hash dihitung dari byte server (LF), bukan berkas lokal (CRLF)", () => {
    // Ini akar masalahnya: hash CSP dihitung dari byte mentah. Git di Windows
    // menyimpan CRLF, server menyajikan LF -> hash berbeda -> blok diblokir.
    const crlf = fs.readFileSync(path.join(FRONTEND, "portal-reseller.html"), "utf8");
    const lf = crlf.split("\r\n").join("\n");
    if (crlf === lf) {
        console.log("          (catatan: berkas lokal sudah LF, perbedaan tidak terlihat di sini)");
    }
    const { skrip } = hashSepertiServer(path.join(FRONTEND, "portal-reseller.html"));
    if (!skrip.size) throw new Error("tidak ada blok script inline terdeteksi");
});

test("semua hash yang dibutuhkan ADA di CSP nginx", () => {
    const adaSkrip = new Set((cspPenuh.match(/script-src [^;]*/)[0].match(/'sha256-[A-Za-z0-9+/=]+'/g) || []).map((h) => h.replace(/'/g, "")));
    const adaGaya = new Set((cspPenuh.match(/style-src-elem [^;]*/)[0].match(/'sha256-[A-Za-z0-9+/=]+'/g) || []).map((h) => h.replace(/'/g, "")));

    const kurang = [];
    for (const berkas of fs.readdirSync(FRONTEND).filter((f) => f.endsWith(".html"))) {
        const { skrip, gaya } = hashSepertiServer(path.join(FRONTEND, berkas));
        for (const h of skrip) if (!adaSkrip.has(h)) kurang.push(berkas + " (script)");
        for (const h of gaya) if (!adaGaya.has(h)) kurang.push(berkas + " (style)");
    }
    if (kurang.length) throw new Error("hash hilang -> halaman ini DIBLOKIR: " + [...new Set(kurang)].join(", "));
});

test("hash di CSP memakai tanda kutip (tanpa kutip = diabaikan peramban)", () => {
    const tanpaKutip = cspPenuh.match(/(?<!')sha256-[A-Za-z0-9+/=]+/g) || [];
    if (tanpaKutip.length) throw new Error(tanpaKutip.length + " hash tanpa kutip — peramban mengabaikannya");
});

test("CSP masih di bawah batas nginx (4096 karakter)", () => {
    if (cspPenuh.length > 3896) throw new Error("CSP " + cspPenuh.length + " karakter, mendekati/menembus batas 4096");
});

test("keamanan tidak dilonggarkan", () => {
    for (const bahaya of ["unsafe-inline", "unsafe-eval"]) {
        if (cspPenuh.includes(bahaya)) throw new Error(bahaya + " ADA — keamanan dilonggarkan");
    }
    for (const wajib of ["script-src-attr 'none'", "style-src-attr 'none'", "object-src 'none'", "frame-ancestors 'none'"]) {
        if (!cspPenuh.includes(wajib)) throw new Error(wajib + " hilang");
    }
});

test("tidak ada hash basi menumpuk", () => {
    const diCsp = new Set(cspPenuh.match(/sha256-[A-Za-z0-9+/=]+/g) || []);
    const butuh = new Set();
    for (const berkas of fs.readdirSync(FRONTEND).filter((f) => f.endsWith(".html"))) {
        const { skrip, gaya } = hashSepertiServer(path.join(FRONTEND, berkas));
        skrip.forEach((h) => butuh.add(h));
        gaya.forEach((h) => butuh.add(h));
    }
    const basi = [...diCsp].filter((h) => !butuh.has(h));
    if (basi.length > 2) throw new Error(basi.length + " hash basi — jalankan scripts/csp-sync.js");
});

test("handler CSP baru terdaftar", () => {
    for (const h of ["htogglePassword", "hpilihChannel"]) {
        if (!handlers.includes(h)) throw new Error("handler " + h + " tidak terdaftar");
    }
});

console.log("\n" + "=".repeat(79));
console.log("  HASIL: " + lulus + "/" + total + " test lulus");
console.log("=".repeat(79));
if (gagal.length) {
    console.log("\n  Yang gagal:");
    gagal.forEach((g) => console.log("   - " + g));
    process.exitCode = 1;
}
