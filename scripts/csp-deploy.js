#!/usr/bin/env node
/**
 * Sinkronkan CSP dari repo ke nginx SERVER.
 *
 * MENGAPA SKRIP INI ADA
 * ---------------------
 * Setiap kali blok <script> atau <style> inline pada sebuah halaman
 * diubah, hash SHA-256-nya berubah. `scripts/csp-sync.js` memperbarui
 * nginx-nexshop.conf DI REPO — tapi nginx yang benar-benar melayani
 * situs membaca /etc/nginx/sites-available/nexshop DI SERVER, dan berkas
 * itu TIDAK ikut ter-update saat `git pull`.
 *
 * Akibatnya pernah terjadi: seluruh blok <script> 151.576 karakter di
 * portal-reseller.html DIBLOKIR CSP di produksi — dashboard, grafik,
 * subkategori, dan tingkatan semuanya mati — padahal repo sudah benar.
 * Bug itu tidak terlihat di repo, hanya terlihat di situs nyata.
 *
 * SKRIP INI menyalin HANYA baris Content-Security-Policy dari repo ke
 * berkas nginx server, dengan `sed` presisi. Berkas nginx server TIDAK
 * PERNAH ditimpa utuh — di sana ada blok /wa-gateway/ yang tidak ada
 * di repo, dan menimpanya akan mematikan WA gateway.
 *
 * PEMAKAIAN
 *   node scripts/csp-deploy.js            # periksa saja (tidak mengubah)
 *   node scripts/csp-deploy.js --tulis    # tulis ke server + reload
 */
"use strict";

const { execSync, execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const AKAR = path.resolve(__dirname, "..");
const REPO_CONF = path.join(AKAR, "nginx-nexshop.conf");
const SERVER_CONF = "/etc/nginx/sites-available/nexshop";
const TULIS = process.argv.includes("--tulis");

function jalankan(perintah, opsi = {}) {
    return execSync(perintah, { encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"], ...opsi }).trim();
}

function ssh(perintah) {
    return jalankan(`ssh -o ConnectTimeout=30 -o BatchMode=yes nexshop ${JSON.stringify(perintah)}`);
}

// Ambil CSP dari HEADER YANG BENAR-BENAR DIKIRIM nginx, bukan dari berkasnya.
//
// Membandingkan berkas saja TIDAK CUKUP: berkas bisa sudah benar sementara
// nginx masih melayani versi lama dari memori (kalau berkasnya diubah tanpa
// reload). Itu pernah membuat seluruh JS portal diblokir selama 4 hari tanpa
// terdeteksi. Header yang dikirim adalah SATU-SATUNYA sumber kebenaran.
function headerDikirim() {
    const keluaran = jalankan(
        `curl -sI --max-time 30 "https://nexshop.cloud/portal-reseller" | grep -i "content-security-policy"`
    );
    return keluaran || "";
}

// ── 1. Ambil baris CSP dari repo ─────────────────────────────────────────
if (!fs.existsSync(REPO_CONF)) {
    console.error("  GAGAL: nginx-nexshop.conf tidak ditemukan di repo");
    process.exit(1);
}

const barisRepo = fs.readFileSync(REPO_CONF, "utf-8").split("\n")
    .filter((l) => l.includes("Content-Security-Policy"));

if (barisRepo.length !== 1) {
    console.error(`  GAGAL: diharapkan 1 baris CSP di repo, ditemukan ${barisRepo.length}`);
    process.exit(1);
}

// ── 1b. HITUNG ULANG HASH DARI HTML YANG SEKARANG ────────────────────────
//
// BUG ALAT: `csp-deploy.js` sebelumnya HANYA membandingkan baris CSP di repo
// dengan baris CSP di server. Kalau REPO-NYA SENDIRI sudah basi (HTML berubah
// tapi `csp-sync.js` belum dijalankan), kedua sisi sama-sama basi dan alat
// ini melaporkan "sinkron" -- padahal browser tetap memblokir inline script.
// Itu terjadi: `csp-deploy` bilang "Header sudah memuat semua hash repo"
// sementara konsol browser menampilkan pelanggaran CSP.
//
// Jadi: jalankan `csp-sync.js --tulis` LEBIH DULU supaya baris CSP di repo
// benar-benar cocok dengan HTML yang akan dikirim. Kalau sync mengubah
// sesuatu, kita lanjutkan deploy (tidak keluar lebih awal).
try {
    const hasilSync = execFileSync(process.execPath, [path.join(__dirname, "csp-sync.js"), "--tulis"], {
        encoding: "utf8",
        timeout: 120000
    });
    const basi = (hasilSync.match(/hash BASI yang dibuang:\s*(\d+)/) || [])[1];
    const kurang = (hasilSync.match(/hash KURANG yang ditambahkan:\s*(\d+)/) || [])[1];
    if (Number(basi || 0) > 0 || Number(kurang || 0) > 0) {
        console.log(`  csp-sync: ${kurang || 0} hash ditambahkan, ${basi || 0} hash basi dibuang (repo memang belum sinkron).`);
    }
} catch (e) {
    console.log("  (csp-sync dilewati: " + String(e.message).slice(0, 90) + ")");
}

// Baca ULANG baris CSP repo setelah sync
const barisRepoBaru = fs.readFileSync(REPO_CONF, "utf8")
    .split("\n")
    .filter((l) => l.includes("Content-Security-Policy") && l.includes("default-src"));
if (barisRepoBaru.length) {
    barisRepo[0] = barisRepoBaru[0];
}

const cspRepo = barisRepo[0];
const hashRepo = (cspRepo.match(/'(sha256-[^']+)'/g) || []).length;
console.log(`  CSP repo   : ${cspRepo.length} karakter, ${hashRepo} hash`);

// ── 2. Ambil baris CSP dari server ───────────────────────────────────────
let cspServer;
try {
    cspServer = ssh(`sed -n '/Content-Security-Policy/p' ${SERVER_CONF} | head -1`);
} catch (e) {
    console.error("  GAGAL menghubungi server:", (e.stderr || e.message).toString().slice(0, 200));
    process.exit(1);
}

if (!cspServer) {
    console.error(`  GAGAL: tidak ada baris CSP di ${SERVER_CONF}`);
    process.exit(1);
}

const hashServer = (cspServer.match(/'(sha256-[^']+)'/g) || []).length;
console.log(`  CSP server : ${cspServer.length} karakter, ${hashServer} hash`);

// ── 3. Bandingkan ────────────────────────────────────────────────────────
const himpunan = (t) => new Set((t.match(/'(sha256-[^']+)'/g) || []).map((x) => x.slice(1, -1)));
const hs = himpunan(cspServer);
const hr = himpunan(cspRepo);
const hilang = [...hr].filter((x) => !hs.has(x));
const basi = [...hs].filter((x) => !hr.has(x));

// PENTING: membandingkan HASH saja tidak cukup.
//
// CSP memuat dua hal: daftar hash skrip/style, dan daftar DOMAIN yang
// diizinkan (img-src, connect-src, dan seterusnya). Perubahan domain TIDAK
// mengubah hash sama sekali.
//
// Akibatnya, waktu domain gambar Wikimedia ditambahkan ke img-src, alat ini
// melaporkan "sudah sinkron" padahal nginx di server masih memakai daftar
// domain LAMA -- dan semua foto berita tetap diblokir. Persis kejadian itu
// yang membuat halaman berita menampilkan gambar rusak.
//
// Jadi sekarang: bandingkan ISI baris CSP-nya, bukan cuma hash-nya.
const samaIsi = cspRepo.trim() === cspServer.trim();

if (!hilang.length && !basi.length && samaIsi) {
    // PENTING: JANGAN keluar di sini.
    //
    // Berkas nginx bisa sudah benar sementara nginx MASIH MELAYANI versi
    // lama dari memori -- kalau berkasnya diubah tanpa reload. Itu pernah
    // terjadi: berkas nginx ditulis 7 Okt 00:54, nginx terakhir reload
    // 3 Okt 01:49, jadi selama 4 hari CSP yang dikirim ke browser adalah
    // hash LAMA dan seluruh JS portal diblokir. `csp-deploy` melaporkan
    // "sudah sama" dan keluar tanpa reload, jadi masalahnya tidak pernah
    // terdeteksi.
    //
    // Jadi: verifikasi lewat HEADER YANG BENAR-BENAR DIKIRIM, lalu reload
    // kalau perlu. */
    console.log("\n  Berkas server sudah sama dengan repo. Memeriksa header yang DIKIRIM nginx...");
    const kirim = headerDikirim();
    const hk = himpunan(kirim);
    const kurangKirim = [...hr].filter((x) => !hk.has(x));
    if (!kurangKirim.length) {
        console.log("  Header yang dikirim sudah memuat semua hash repo. Tidak ada yang perlu diubah.");
        process.exit(0);
    }
    console.log(`  BERKAS BENAR tapi HEADER masih kurang ${kurangKirim.length} hash — nginx belum reload.`);
    kurangKirim.forEach((x) => console.log(`    kurang di header : ${x.slice(0, 44)}...`));
    const ujiReload = ssh(`nginx -t 2>&1 | tail -2`);
    if (!/successful|ok/i.test(ujiReload)) {
        console.error("  GAGAL nginx -t:", ujiReload);
        process.exit(1);
    }
    ssh("systemctl reload nginx");
    const kirim2 = headerDikirim();
    const hk2 = himpunan(kirim2);
    const masihKurang = [...hr].filter((x) => !hk2.has(x));
    if (masihKurang.length) {
        console.error(`  GAGAL: setelah reload masih kurang ${masihKurang.length} hash di header.`);
        process.exit(1);
    }
    console.log("  nginx direload. Header yang dikirim sekarang SUDAH memuat semua hash repo.");
    process.exit(0);
}

console.log(`\n  BERBEDA: ${hilang.length} hash hilang di server, ${basi.length} hash basi di server`);
hilang.forEach((x) => console.log(`    hilang : ${x.slice(0, 44)}...`));
basi.forEach((x) => console.log(`    basi   : ${x.slice(0, 44)}...`));
if (!hilang.length && !basi.length && !samaIsi) {
    // Hash sama tapi isi berbeda: biasanya daftar domain di img-src /
    // connect-src. Ini tetap harus dikirim ke server.
    const domainRepo = (cspRepo.match(/https:\/\/[a-z0-9.-]+/gi) || []);
    const domainServer = new Set((cspServer.match(/https:\/\/[a-z0-9.-]+/gi) || []));
    const domainBaru = [...new Set(domainRepo)].filter((d) => !domainServer.has(d));
    console.log(`    isi CSP berbeda walau hash sama (${cspRepo.length} vs ${cspServer.length} karakter)`);
    if (domainBaru.length) console.log(`    domain baru di repo : ${domainBaru.join(", ")}`);
}

if (!hilang.length && !TULIS) {
    console.log("\n  (hanya hash basi — tidak berbahaya, tapi sebaiknya dirapikan)");
}

if (!TULIS) {
    console.log("\n  MODE PERIKSA saja. Jalankan dengan --tulis untuk memperbaiki.");
    process.exit(hilang.length ? 2 : 0);
}

// ── 4. Tulis ke server ───────────────────────────────────────────────────
// Backup dulu, lalu ganti HANYA baris CSP dengan sed presisi.
const stempel = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
console.log(`\n  Backup berkas nginx server...`);
ssh(`cp ${SERVER_CONF} /root/nginx-nexshop.backup-${stempel} && echo ok`);

// Kirim baris baru lewat berkas sementara (aman dari masalah kutip)
const tmpLokal = path.join(AKAR, "tmp", "csp-untuk-server.txt");
fs.mkdirSync(path.dirname(tmpLokal), { recursive: true });
fs.writeFileSync(tmpLokal, cspRepo + "\n", "utf-8");
jalankan(`scp -o ConnectTimeout=30 "${tmpLokal}" nexshop:/tmp/csp-untuk-server.txt`);

console.log("  Ganti baris CSP di server (sed presisi, bukan timpa utuh)...");
// Dua langkah: sisipkan baris baru setelah baris CSP lama, lalu hapus yang lama.
// Pendekatan ini diuji dan lebih andal daripada satu perintah sed dengan blok
// `{}` — kutip bertingkat lewat ssh membuat sed menolak ekspresinya.
const nomorBaris = ssh(`grep -n 'Content-Security-Policy' ${SERVER_CONF} | head -1 | cut -d: -f1`);
if (!/^\d+$/.test(nomorBaris)) {
    console.error(`  GAGAL: nomor baris CSP tidak ditemukan (hasil: "${nomorBaris}")`);
    process.exit(1);
}
ssh(`sed -i '${nomorBaris}r /tmp/csp-untuk-server.txt' ${SERVER_CONF} && sed -i '${nomorBaris}d' ${SERVER_CONF}`);

// ── 5. Verifikasi + reload ───────────────────────────────────────────────
const cspSesudah = ssh(`sed -n '/Content-Security-Policy/p' ${SERVER_CONF} | head -1`);
const hsSesudah = himpunan(cspSesudah);
const masihHilang = [...hr].filter((x) => !hsSesudah.has(x));

if (masihHilang.length) {
    console.error(`  GAGAL: masih ada ${masihHilang.length} hash hilang setelah penulisan`);
    process.exit(1);
}

console.log(`  CSP server sekarang: ${cspSesudah.length} karakter, ${hsSesudah.size} hash — COCOK`);

// Pastikan blok /wa-gateway/ masih utuh
const waAda = ssh(`grep -c 'wa-gateway' ${SERVER_CONF} || echo 0`);
if (Number(waAda) < 1) {
    console.error("  BAHAYA: blok /wa-gateway/ HILANG dari nginx server!");
    console.error(`  Pulihkan dengan: ssh nexshop 'cp /root/nginx-nexshop.backup-${stempel} ${SERVER_CONF}'`);
    process.exit(1);
}
console.log(`  Blok /wa-gateway/ masih utuh (${waAda} kemunculan)`);

console.log("  Uji konfigurasi + reload nginx...");
const uji = ssh(`nginx -t 2>&1 | tail -2`);
if (!/successful|ok/i.test(uji)) {
    console.error("  GAGAL nginx -t:", uji);
    process.exit(1);
}
ssh("systemctl reload nginx");
console.log("  nginx direload. CSP server sudah sinkron dengan repo.");
