/**
 * REGTEST 38: RESELLER — KYC SETELAH DISETUJUI & KABAR WA KEPUTUSAN
 *
 * Menjaga tiga hal yang dulu rusak di panel Reseller admin:
 *
 *  A. Data KYC (nomor WhatsApp, NIK, foto KTP) tetap bisa dilihat admin
 *     SETELAH pengajuan disetujui. Dulu data itu hanya ada di panel
 *     Pengajuan yang defaultnya menyaring "pending", jadi begitu di-acc
 *     barisnya hilang dan identitas pendaftar tidak bisa ditinjau lagi.
 *  B. Daftar reseller terdaftar membawa data KYC itu (bukan cuma nama+email).
 *  C. Pemohon dikabari lewat WhatsApp begitu pengajuannya diputuskan.
 *
 * Juga menjaga penyebab teknis yang membuat foto KTP tidak bisa dilihat
 * langsung: CSP nginx harus mengizinkan `blob:` di img-src, karena preview
 * KTP memakai URL.createObjectURL (blob) — tanpa itu gambarnya diblokir
 * browser dan yang jalan cuma tombol download.
 *
 * Tidak butuh jaringan maupun database.
 * Jalankan: node regtest/sim38_reseller_kyc_after_approval.js
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const backend = path.join(root, "nexshop-backend");
const frontend = path.join(root, "nexshop-frontend");

const resellerController = fs.readFileSync(path.join(backend, "controllers/resellerController.js"), "utf8");
const adminResellerJs = fs.readFileSync(path.join(frontend, "admin", "js", "reseller.js"), "utf8");
const adminDashboardHtml = fs.readFileSync(path.join(frontend, "admin", "dashboard.html"), "utf8");
const nginx = fs.readFileSync(path.join(root, "nginx-nexshop.conf"), "utf8");

console.log("===============================================================================");
console.log("  NEXSHOP REGTEST 38: RESELLER — KYC SETELAH DISETUJUI & KABAR WA");
console.log("===============================================================================\n");

let passed = 0;
let total = 0;

function test(name, fn) {
    total++;
    try {
        fn();
        console.log("  [PASS] " + name);
        passed++;
    } catch (err) {
        console.error("  [FAIL] " + name);
        console.error("         " + err.message + "\n");
        process.exitCode = 1;
    }
}

// -----------------------------------------------------------------------------
// A. DATA KYC IKUT DI DAFTAR RESELLER TERDAFTAR
// -----------------------------------------------------------------------------
test("listResellers mengambil data KYC dari reseller_applications", () => {
    const fn = resellerController.slice(resellerController.indexOf("exports.listResellers"));
    const body = fn.slice(0, fn.indexOf("exports.updateResellerUser"));
    assert.ok(
        body.includes('from("reseller_applications")'),
        "listResellers harus membaca reseller_applications supaya WA/NIK/KTP tetap tersedia setelah disetujui"
    );
    assert.ok(body.includes("whatsapp"), "nomor WhatsApp harus ikut diambil");
    assert.ok(body.includes("nik"), "NIK harus ikut diambil");
    assert.ok(body.includes("ktp_url"), "referensi foto KTP harus ikut diambil");
});

test("daftar reseller mengembalikan objek kyc terpisah", () => {
    const fn = resellerController.slice(resellerController.indexOf("exports.listResellers"));
    const body = fn.slice(0, fn.indexOf("exports.updateResellerUser"));
    assert.ok(/kyc:\s*kyc\s*\?/.test(body), "respons harus menyertakan field kyc");
    for (const field of ["fullname", "whatsapp", "nik", "ktp_url", "status", "reviewed_at"]) {
        assert.ok(body.includes(field), `field kyc.${field} harus ada`);
    }
});

test("pengajuan DISETUJUI yang dipakai saat satu user punya beberapa pengajuan", () => {
    const fn = resellerController.slice(resellerController.indexOf("exports.listResellers"));
    const body = fn.slice(0, fn.indexOf("exports.updateResellerUser"));
    // Satu user bisa pernah ditolak lalu mengajukan lagi. Yang harus dipakai
    // adalah pengajuan yang disetujui, bukan yang terbaru secara buta.
    assert.ok(body.includes('"approved"'), "harus memprioritaskan pengajuan berstatus approved");
    assert.ok(body.includes("kycMap"), "harus ada pemetaan per user");
});

test("kegagalan membaca data KYC tidak menjatuhkan daftar reseller", () => {
    const fn = resellerController.slice(resellerController.indexOf("exports.listResellers"));
    const body = fn.slice(0, fn.indexOf("exports.updateResellerUser"));
    assert.ok(body.includes("try {") && body.includes("catch"), "pembacaan KYC harus dibungkus try/catch");
    assert.ok(
        body.includes("res.json"),
        "respons tetap harus dikirim walau data KYC gagal dibaca"
    );
});

// -----------------------------------------------------------------------------
// B. PANEL ADMIN MENAMPILKAN KYC DI DAFTAR RESELLER
// -----------------------------------------------------------------------------
test("tabel reseller terdaftar punya kolom Kontak & KYC", () => {
    assert.ok(
        /Kontak\s*&amp;\s*KYC/.test(adminDashboardHtml),
        "header kolom Kontak & KYC harus ada di dashboard admin"
    );
    const resellerTable = adminDashboardHtml.slice(adminDashboardHtml.indexOf('id="resellerListBody"') - 1500);
    assert.ok(
        resellerTable.includes('id="resellerListBody"'),
        "tabel reseller terdaftar harus punya tbody resellerListBody"
    );
});

test("daftar reseller merender WhatsApp, NIK, dan tombol Lihat KTP", () => {
    assert.ok(adminResellerJs.includes("function kolomKontakKyc"), "harus ada fungsi kolomKontakKyc");
    const fn = adminResellerJs.slice(adminResellerJs.indexOf("function kolomKontakKyc"));
    const body = fn.slice(0, fn.indexOf("async function simpanTierReseller"));
    assert.ok(body.includes("wa.me"), "nomor WA harus bisa diklik ke WhatsApp");
    assert.ok(body.includes("NIK") || body.includes("nik"), "NIK harus ditampilkan");
    assert.ok(body.includes("Lihat KTP"), "harus ada tombol Lihat KTP");
});

test("jumlah kolom tabel reseller konsisten (7 kolom)", () => {
    const thead = adminDashboardHtml.slice(adminDashboardHtml.indexOf("Reseller Terdaftar"));
    const head = thead.slice(0, thead.indexOf("</thead>"));
    // Hati-hati: pola /<th/ juga cocok dengan "<thead>", jadi yang dihitung
    // harus tag <th> yang benar-benar punya penutup </th>.
    const thCount = (head.match(/<th[^>]*>[\s\S]*?<\/th>/g) || []).length;
    assert.strictEqual(thCount, 7, `header tabel reseller harus 7 kolom, dapat ${thCount}`);

    const tbody = adminDashboardHtml.slice(adminDashboardHtml.indexOf('id="resellerListBody"'));
    const placeholder = tbody.slice(0, tbody.indexOf("</tr>"));
    assert.ok(placeholder.includes('colspan="7"'), "placeholder harus colspan 7 agar sejajar header");
});

// -----------------------------------------------------------------------------
// C. KABAR WA KE PEMOHON SAAT DIPUTUSKAN
// -----------------------------------------------------------------------------
test("ada fungsi pengirim kabar keputusan reseller", () => {
    assert.ok(
        resellerController.includes("kirimKabarKeputusanReseller"),
        "harus ada fungsi kirimKabarKeputusanReseller"
    );
    const fn = resellerController.slice(resellerController.indexOf("async function kirimKabarKeputusanReseller"));
    const body = fn.slice(0, fn.indexOf("async function requireResellerHumanVerification"));
    assert.ok(body.includes("sendUserSecurityWhatsApp"), "kabar harus dikirim lewat jalur WA");
    assert.ok(body.includes("DISETUJUI"), "pesan persetujuan harus jelas");
    assert.ok(body.includes("BELUM BISA KAMI SETUJUI"), "pesan penolakan harus jelas");
});

test("kabar WA dipanggil saat keputusan diproses", () => {
    const fn = resellerController.slice(resellerController.indexOf("exports.decideApplication"));
    const body = fn.slice(0, fn.indexOf("exports.listResellers"));
    assert.ok(body.includes("kirimKabarKeputusanReseller("), "decideApplication harus memanggil pengirim kabar");
    assert.ok(body.includes("approved: action ==="), "harus membedakan disetujui vs ditolak");
});

test("kegagalan kirim WA tidak membatalkan keputusan admin", () => {
    const fn = resellerController.slice(resellerController.indexOf("exports.decideApplication"));
    const body = fn.slice(0, fn.indexOf("exports.listResellers"));
    // Keputusan sudah tersimpan di database sebelum WA dikirim; kalau WA gagal,
    // admin tetap harus menerima respons sukses.
    assert.ok(
        /kirimKabarKeputusanReseller\(\{[\s\S]*?\}\)\s*\.catch\(/.test(body),
        "pemanggilan kabar WA harus pakai .catch() supaya tidak menjatuhkan request"
    );
    const idxKabar = body.indexOf("kirimKabarKeputusanReseller(");
    const idxRes = body.indexOf("res.json({");
    assert.ok(idxKabar < idxRes, "kabar dikirim sebelum respons dikembalikan");
});

test("pesan persetujuan memuat tingkatan, diskon, dan tautan portal", () => {
    const fn = resellerController.slice(resellerController.indexOf("async function kirimKabarKeputusanReseller"));
    const body = fn.slice(0, fn.indexOf("async function requireResellerHumanVerification"));
    assert.ok(body.includes("tier?.name") || body.includes("namaTier"), "nama tingkatan harus disebut");
    assert.ok(body.includes("discount_percent"), "besaran diskon harus disebut");
    assert.ok(body.includes("portal-reseller"), "tautan Portal Reseller harus disertakan");
});

// -----------------------------------------------------------------------------
// D. CSP MENGIZINKAN PREVIEW KTP (blob:)
//
// Preview foto KTP memakai URL.createObjectURL() yang menghasilkan URL
// "blob:". Kalau img-src tidak mengizinkan blob:, browser memblokir
// gambarnya — admin hanya bisa mengunduh, tidak bisa melihat langsung.
// -----------------------------------------------------------------------------
test("CSP img-src mengizinkan blob: untuk preview KTP", () => {
    const csp = (nginx.match(/add_header Content-Security-Policy "([^"]+)" always;/) || [])[1];
    assert.ok(csp, "nginx harus mendefinisikan CSP");
    const imgSrc = (csp.match(/img-src([^;]*)/) || [])[1] || "";
    assert.ok(
        imgSrc.includes("blob:"),
        "img-src harus memuat blob: — tanpa itu foto KTP tidak bisa dipratinjau, hanya bisa diunduh"
    );
});

test("CSP tetap menolak unsafe-inline & unsafe-eval (tidak dilonggarkan berlebihan)", () => {
    const csp = (nginx.match(/add_header Content-Security-Policy "([^"]+)" always;/) || [])[1];
    assert.ok(!csp.includes("unsafe-inline"), "blob: tidak boleh dibarengi pelonggaran unsafe-inline");
    assert.ok(!csp.includes("unsafe-eval"), "blob: tidak boleh dibarengi pelonggaran unsafe-eval");
    assert.ok(!/img-src[^;]*\shttps:\s/.test(csp), "img-src tidak boleh membuka seluruh skema https:");
});

// -----------------------------------------------------------------------------
// E. TOMBOL LIHAT KTP TIDAK RAPUH TERHADAP NAMA BER-APOSTROF
// -----------------------------------------------------------------------------
test("tombol Lihat KTP memakai kunci cache, bukan data mentah di atribut", () => {
    assert.ok(adminResellerJs.includes("function showKtpCached"), "harus ada showKtpCached");
    assert.ok(adminResellerJs.includes("simpanKtpKeCache"), "harus ada penyimpan cache KTP");
    assert.ok(
        adminResellerJs.includes("showKtpCached('${escapeHtml(ktpKey)}')"),
        "tombol harus memanggil showKtpCached dengan kunci, bukan menempel path+nama di onclick"
    );
});

test("showKtpCached diekspos ke window (dipanggil dari atribut data-csp-onclick)", () => {
    assert.ok(
        adminResellerJs.includes("window.showKtpCached = showKtpCached"),
        "showKtpCached harus diekspos ke window supaya handler CSP bisa memanggilnya"
    );
});

test("modal KTP tetap menyediakan jalur unduh sebagai cadangan", () => {
    assert.ok(adminDashboardHtml.includes("modalKtpDownload"), "tombol unduh tetap harus ada");
    assert.ok(adminDashboardHtml.includes("modalKtpImg"), "elemen gambar pratinjau harus ada");
});

console.log("===============================================================================");
console.log(`  HASIL: ${passed}/${total} test lulus`);
console.log("===============================================================================");

if (passed !== total) process.exitCode = 1;
