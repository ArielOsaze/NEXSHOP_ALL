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

const { execSync } = require("child_process");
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

if (!hilang.length && !basi.length) {
    console.log("\n  CSP server SUDAH SAMA dengan repo. Tidak ada yang perlu diubah.");
    process.exit(0);
}

console.log(`\n  BERBEDA: ${hilang.length} hash hilang di server, ${basi.length} hash basi di server`);
hilang.forEach((x) => console.log(`    hilang : ${x.slice(0, 44)}...`));
basi.forEach((x) => console.log(`    basi   : ${x.slice(0, 44)}...`));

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
