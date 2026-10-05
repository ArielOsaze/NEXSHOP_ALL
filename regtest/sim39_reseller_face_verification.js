/**
 * REGTEST 39: VERIFIKASI WAJAH (SELFIE + LIVENESS) PENDAFTARAN RESELLER
 *
 * Menjaga fitur yang menutup celah "cuma modal KTP": mengunggah foto KTP
 * saja tidak membuktikan pemohon adalah orang di KTP itu.
 *
 * Yang dijaga:
 *  A. Modul verifikasi wajah ada dan memuat pustaka + model dari berkas
 *     LOKAL (bukan CDN), karena CSP `script-src` hanya mengizinkan domain
 *     tertentu dan model 7 MB sebaiknya tidak diambil dari pihak ketiga.
 *  B. Liveness memakai gerakan yang dipilih ACAK — kalau arahnya tetap,
 *     penyerang bisa menyiapkan satu rekaman gerakan untuk semua percobaan.
 *  C. Backend memvalidasi klaim wajah (rentang skor, referensi selfie,
 *     liveness wajib lolos) dan TIDAK menolak pendaftaran sendiri —
 *     keputusan tetap di admin.
 *  D. Kolom baru bersifat opsional: deployment yang belum menjalankan
 *     migration 037 tetap bisa menerima pendaftaran.
 *  E. Foto selfie ikut terenkripsi lewat jalur yang sama dengan KTP.
 *  F. CSP mengizinkan kamera (Permissions-Policy) dan hash inline-nya
 *     konsisten, karena blok yang hash-nya tidak terdaftar akan diblokir
 *     browser dan fiturnya mati tanpa pesan error yang jelas.
 *
 * Tidak butuh jaringan maupun database.
 * Jalankan: node regtest/sim39_reseller_face_verification.js
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.join(__dirname, "..");
const backend = path.join(root, "nexshop-backend");
const frontend = path.join(root, "nexshop-frontend");

const faceJs = fs.readFileSync(path.join(frontend, "face-verification.js"), "utf8");
const portalHtml = fs.readFileSync(path.join(frontend, "portal-reseller.html"), "utf8");
const adminJs = fs.readFileSync(path.join(frontend, "admin", "js", "reseller.js"), "utf8");
const adminHtml = fs.readFileSync(path.join(frontend, "admin", "dashboard.html"), "utf8");
const resellerCtrl = fs.readFileSync(path.join(backend, "controllers", "resellerController.js"), "utf8");
const migration = fs.readFileSync(path.join(backend, "migrations", "037_add_reseller_face_verification.sql"), "utf8");
const nginx = fs.readFileSync(path.join(root, "nginx-nexshop.conf"), "utf8");
const csp = (nginx.match(/add_header Content-Security-Policy "([^"]+)" always;/) || [])[1] || "";

console.log("===============================================================================");
console.log("  NEXSHOP REGTEST 39: VERIFIKASI WAJAH PENDAFTARAN RESELLER");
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
// A. MODUL & ASET LOKAL
// -----------------------------------------------------------------------------
test("modul verifikasi wajah tersedia dan diekspos ke window", () => {
    assert.ok(faceJs.includes("NexShopFaceVerification"), "harus mengekspos NexShopFaceVerification");
    assert.ok(faceJs.includes("verifikasiWajah"), "harus punya fungsi verifikasiWajah");
});

test("pustaka & model dimuat dari berkas LOKAL, bukan CDN", () => {
    assert.ok(faceJs.includes('LIB_URL = "/vendor/face-api-vlad/face-api.js"'), "pustaka harus dari /vendor");
    assert.ok(faceJs.includes('MODEL_URL = "/vendor/face-api-vlad/models"'), "model harus dari /vendor");
    assert.ok(!/https?:\/\/cdn/.test(faceJs), "tidak boleh memuat dari CDN (CSP script-src membatasinya)");
});

test("aset face-api benar-benar ada di repo (bukan tautan kosong)", () => {
    const lib = path.join(frontend, "vendor", "face-api-vlad", "face-api.js");
    assert.ok(fs.existsSync(lib), "face-api.js (vladmandic) harus ada");
    assert.ok(fs.statSync(lib).size > 100000, "face-api.js harus berisi berkas asli, bukan halaman error");

    const models = path.join(frontend, "vendor", "face-api-vlad", "models");
    const wajib = [
        "tiny_face_detector_model-weights_manifest.json",
        "tiny_face_detector_model.bin",
        "face_landmark_68_model-weights_manifest.json",
        "face_landmark_68_model.bin",
        "face_recognition_model-weights_manifest.json",
        "face_recognition_model.bin"
    ];
    for (const f of wajib) {
        const p = path.join(models, f);
        assert.ok(fs.existsSync(p), `model ${f} harus ada`);
        const size = fs.statSync(p).size;
        // Manifest JSON kecil (beberapa KB); shard bobotnya ratusan KB ke atas.
        const minimal = f.endsWith(".json") ? 1000 : 50000;
        assert.ok(size >= minimal, `${f} terlalu kecil (${size} byte) — kemungkinan halaman error, bukan model asli`);
    }
});

test("model dimuat sekali lalu di-cache (tidak unduh 7 MB berulang)", () => {
    assert.ok(faceJs.includes("if (modelPromise) return modelPromise"), "harus ada cache promise model");
});

// -----------------------------------------------------------------------------
// B. LIVENESS
// -----------------------------------------------------------------------------
test("arah gerakan liveness dipilih ACAK dari beberapa pilihan", () => {
    assert.ok(faceJs.includes("function pilihArahAcak"), "harus ada pemilih arah acak");
    assert.ok(faceJs.includes("Math.random()"), "harus memakai keacakan");
    const jumlahArah = (faceJs.match(/kode: "(kiri|kanan|dekat)"/g) || []).length;
    assert.ok(jumlahArah >= 3, `harus ada minimal 3 arah gerakan, dapat ${jumlahArah}`);
});

test("liveness punya batas waktu supaya pendaftar tidak terjebak", () => {
    assert.ok(faceJs.includes("STEP_TIMEOUT_MS"), "harus ada batas waktu per tahap");
    assert.ok(/liveness_timeout/.test(faceJs), "harus melaporkan kalau liveness kehabisan waktu");
});

test("kamera dihentikan setelah selesai (privasi & baterai)", () => {
    // Penghentian kamera ada di portal (bukan di modul face-verification.js),
    // karena portal yang memegang stream-nya. Diperiksa di kedua berkas supaya
    // tetap tertangkap kalau pemiliknya dipindah.
    const gabungan = faceJs + portalHtml;
    assert.ok(/getTracks\(\)[\s\S]{0,80}?\.stop\(\)/.test(gabungan), "track kamera harus dihentikan");
    assert.ok(portalHtml.includes("faceStopKamera"), "portal harus mematikan kamera setelah selesai");
});

test("hanya menerima satu wajah di frame", () => {
    assert.ok(faceJs.includes("multiple_faces"), "harus menolak kalau ada lebih dari satu wajah");
});

// -----------------------------------------------------------------------------
// C. VALIDASI BACKEND
// -----------------------------------------------------------------------------
test("backend memvalidasi rentang skor wajah", () => {
    assert.ok(resellerCtrl.includes("FACE_SCORE_INVALID"), "skor di luar 0-100 harus ditolak");
    assert.ok(resellerCtrl.includes("face_match_score"), "harus membaca face_match_score");
});

test("backend mewajibkan selfie + liveness saat ada klaim wajah", () => {
    assert.ok(resellerCtrl.includes("SELFIE_REQUIRED"), "selfie wajib ada");
    assert.ok(resellerCtrl.includes("SELFIE_REF_INVALID"), "referensi selfie harus format kyc:");
    assert.ok(resellerCtrl.includes("LIVENESS_REQUIRED"), "liveness wajib lolos");
    assert.ok(resellerCtrl.includes("isDocumentRef(selfieUrl)"), "harus pakai validator referensi dokumen yang sama dengan KTP");
});

test("pendaftaran TIDAK ditolak otomatis karena skor wajah", () => {
    // Skor rendah harus tetap tersimpan supaya admin bisa menilai — wajah di
    // foto KTP sering buram, penolakan otomatis berisiko menolak orang sah.
    assert.ok(
        !/face_match_score\s*[<>]=?\s*(50|60|70)/.test(resellerCtrl),
        "tidak boleh ada ambang skor yang menolak pendaftaran otomatis"
    );
    assert.ok(resellerCtrl.includes("Keputusan tetap di admin"), "niat desain harus terdokumentasi");
});

// -----------------------------------------------------------------------------
// D. KOMPATIBILITAS MIGRASI
// -----------------------------------------------------------------------------
test("migration 037 menambah kolom wajah secara aman (IF NOT EXISTS)", () => {
    for (const kolom of ["face_match_score", "face_liveness_passed", "face_verified_at", "selfie_url"]) {
        assert.ok(migration.includes(kolom), `migration harus menambah ${kolom}`);
    }
    assert.ok(migration.includes("IF NOT EXISTS"), "harus idempoten");
    assert.ok(migration.includes("CHECK (face_match_score"), "skor harus dibatasi di level database");
});

test("pendaftaran tetap jalan walau migration 037 belum dijalankan", () => {
    assert.ok(resellerCtrl.includes('appErr.code === "42703"'), "harus mendeteksi kolom belum ada");
    assert.ok(resellerCtrl.includes("menyimpan tanpa data wajah"), "harus ada fallback simpan tanpa kolom wajah");
});

test("daftar pengajuan tetap tampil walau kolom wajah belum ada", () => {
    assert.ok(resellerCtrl.includes("KOLOM_APP_WAJAH"), "harus punya daftar kolom terpisah");
    assert.ok(/bangunQuery\(KOLOM_APP\)/.test(resellerCtrl), "harus bisa mengulang query tanpa kolom wajah");
});

// -----------------------------------------------------------------------------
// E. FOTO SELFIE IKUT TERLINDUNGI
// -----------------------------------------------------------------------------
test("selfie memakai jalur upload terenkripsi yang sama dengan KTP", () => {
    assert.ok(portalHtml.includes("async function uploadSelfie"), "portal harus mengunggah selfie");
    assert.ok(
        /uploadSelfie[\s\S]{0,5200}?type=kyc/.test(portalHtml),
        "selfie harus diunggah lewat endpoint KYC (terenkripsi, bucket privat)"
    );
});

test("selfie tidak dikirim sebagai base64 di dalam body JSON", () => {
    // Base64 di body akan membengkakkan request, masuk log, dan tidak lewat
    // jalur enkripsi dokumen. Yang dikirim ke server hanya REFERENSInya.
    assert.ok(
        portalHtml.includes("const selfieUrl = await uploadSelfie(faceHasil.selfie)"),
        "selfie harus diunggah terpisah lalu direferensikan"
    );
    assert.ok(portalHtml.includes("selfie_url: selfieUrl"), "payload hanya memuat referensi selfie");
});

// -----------------------------------------------------------------------------
// F. KAMERA & CSP
// -----------------------------------------------------------------------------
test("Permissions-Policy mengizinkan kamera untuk halaman sendiri", () => {
    const pp = (nginx.match(/add_header Permissions-Policy "([^"]+)"/) || [])[1] || "";
    if (!pp) {
        // Kalau header tidak dipasang, kamera memakai default browser
        // (diizinkan untuk origin sendiri) — itu tetap aman.
        return;
    }
    assert.ok(
        /camera=\(self/.test(pp) || !/camera=\(\)/.test(pp),
        "kamera tidak boleh diblokir total (camera=()) karena fitur ini membutuhkannya"
    );
});

test("blok inline portal-reseller punya hash yang terdaftar di CSP", () => {
    const ambil = (tag) => {
        const pola = new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)<\\/${tag}>`, "gi");
        return [...portalHtml.matchAll(pola)]
            .filter((m) => !/\bsrc\s*=/i.test(m[1]) && !/\bhref\s*=/i.test(m[1]) && !/application\/ld\+json/i.test(m[1]) && m[2].trim())
            .map((m) => `sha256-${crypto.createHash("sha256").update(m[2].replace(/\r\n/g, "\n"), "utf8").digest("base64")}`);
    };
    const hash = [...ambil("style"), ...ambil("script")];
    assert.ok(hash.length > 0, "portal-reseller harus punya blok inline");
    for (const h of hash) {
        assert.ok(csp.includes(h), `CSP harus memuat hash ${h} — kalau tidak, bloknya diblokir browser`);
    }
});

test("modul verifikasi dimuat portal lewat berkas eksternal (bukan inline)", () => {
    assert.ok(
        portalHtml.includes('src="/face-verification.js'),
        "harus dimuat sebagai berkas terpisah supaya tidak menambah hash CSP"
    );
});

test("handler tombol kamera terdaftar di csp-legacy-handlers", () => {
    const handlers = fs.readFileSync(path.join(frontend, "csp-legacy-handlers.js"), "utf8");
    assert.ok(handlers.includes("hstartFaceScan"), "handler mulai harus terdaftar");
    assert.ok(handlers.includes("hcancelFaceScan"), "handler batal harus terdaftar");
});

// -----------------------------------------------------------------------------
// G. PANEL ADMIN
// -----------------------------------------------------------------------------
test("tabel pengajuan admin punya kolom Verifikasi Wajah", () => {
    assert.ok(adminHtml.includes("Verifikasi Wajah"), "kolom verifikasi wajah harus ada");
    assert.ok(adminJs.includes("function badgeWajah"), "harus ada perender badge wajah");
});

test("badge wajah membedakan cocok / meragukan / tidak cocok", () => {
    const fn = adminJs.slice(adminJs.indexOf("function badgeWajah"));
    const body = fn.slice(0, fn.indexOf("async function putusanReseller"));
    assert.ok(body.includes("Cocok"), "label cocok harus ada");
    assert.ok(body.includes("Meragukan"), "label meragukan harus ada");
    assert.ok(body.includes("Tidak cocok"), "label tidak cocok harus ada");
    assert.ok(body.includes("Liveness gagal"), "status liveness gagal harus terlihat");
});

test("admin bisa melihat foto selfie pendaftar", () => {
    assert.ok(adminJs.includes("Lihat Selfie"), "harus ada tombol lihat selfie");
    assert.ok(/selfie_url/.test(resellerCtrl), "backend harus mengirim selfie_url ke admin");
});

test("pengajuan lama ditandai belum ada verifikasi wajah, bukan dianggap gagal", () => {
    assert.ok(adminJs.includes("Belum ada verifikasi wajah"), "pengajuan lama harus ditandai jelas");
});

test("jumlah kolom tabel pengajuan konsisten (7 kolom)", () => {
    const i = adminHtml.indexOf('id="resellerAppBody"');
    const head = adminHtml.slice(adminHtml.lastIndexOf("<thead>", i), i);
    const th = (head.match(/<th[^>]*>[\s\S]*?<\/th>/g) || []).length;
    assert.strictEqual(th, 7, `header tabel pengajuan harus 7 kolom, dapat ${th}`);
    const body = adminHtml.slice(i);
    assert.ok(body.slice(0, body.indexOf("</tr>")).includes('colspan="7"'), "placeholder harus colspan 7");
});

// -----------------------------------------------------------------------------
// H. PEMICU DI FORM PENDAFTARAN
// -----------------------------------------------------------------------------
test("pendaftaran ditolak di sisi klien kalau verifikasi wajah belum selesai", () => {
    assert.ok(portalHtml.includes("Verifikasi wajah belum selesai"), "harus ada pesan yang jelas");
    assert.ok(/if \(!faceHasil\)/.test(portalHtml), "harus memeriksa hasil verifikasi sebelum kirim");
});

test("mengganti foto KTP membatalkan hasil verifikasi wajah sebelumnya", () => {
    const jumlah = (portalHtml.match(/resetFaceVerification\(\)/g) || []).length;
    assert.ok(jumlah >= 2, `ganti KTP harus mereset verifikasi (ditemukan ${jumlah} pemanggilan, minimal 2)`);
});

test("portal menjelaskan data wajah disimpan terenkripsi", () => {
    assert.ok(
        /selfie[\s\S]{0,200}terenkripsi/i.test(portalHtml) || /terenkripsi/i.test(portalHtml),
        "pendaftar harus diberi tahu soal penyimpanan selfie"
    );
});

console.log("===============================================================================");
console.log(`  HASIL: ${passed}/${total} test lulus`);
console.log("===============================================================================");

if (passed !== total) process.exitCode = 1;

// -----------------------------------------------------------------------------
// I. PENURUNAN BACKEND & KTP WAJIB KAMERA
// (ditambahkan setelah keluhan "stuck di menyiapkan model" berulang)
// -----------------------------------------------------------------------------
const ktpCam = fs.readFileSync(path.join(frontend, "ktp-camera.js"), "utf8");

console.log("");
console.log("--- Bagian tambahan: backend & kamera KTP ---");

test("backend TensorFlow diturunkan bertingkat (webgl -> wasm -> cpu)", () => {
    // Di sebagian HP, WebGL gagal untuk model besar dan pemuatan model
    // menggantung tanpa error. Tanpa penurunan bertingkat, fitur mati total.
    assert.ok(faceJs.includes('["webgl", "wasm", "cpu"]'), "harus ada urutan backend");
    assert.ok(faceJs.includes("setBackend"), "harus memanggil setBackend");
    assert.ok(faceJs.includes("tf.ready()"), "harus menunggu tf.ready()");
});

test("pemuatan model punya batas waktu (tidak menggantung selamanya)", () => {
    assert.ok(faceJs.includes("MODEL_LOAD_TIMEOUT_MS"), "harus ada batas waktu");
    assert.ok(faceJs.includes("withTimeout"), "harus memakai pembungkus batas waktu");
    assert.ok(
        /MODEL_LOAD_TIMEOUT_MS[\s\S]{0,400}?melebihi batas waktu/i.test(faceJs),
        "pesan batas waktu harus jelas untuk pendaftar"
    );
});

test("faceExpressionNet tidak dimuat (tidak dipakai, hemat unduhan)", () => {
    assert.ok(
        !/nets\.faceExpressionNet\.loadFromUri/.test(faceJs),
        "model ekspresi tidak dipakai fitur ini, jangan dimuat"
    );
});

test("wajah KTP dicoba ulang dengan pemotongan bila deteksi penuh gagal", () => {
    // Penanda cara sekarang memakai awalan jalur deteksi ("cepat:penuh",
    // "potong:cepat:dinormalkan") supaya bisa ditelusuri jalur mana yang
    // berhasil saat ada masalah di perangkat pendaftar.
    assert.ok(/cara:\s*"cepat:/.test(faceJs), "harus mencatat jalur deteksi yang dipakai");
    assert.ok(/cara:\s*"potong:/.test(faceJs), "harus ada upaya potong bagian wajah");
});

test("KTP hanya bisa dipotret lewat kamera, tidak ada input file", () => {
    assert.ok(ktpCam.includes("getUserMedia"), "kamera KTP harus memakai getUserMedia");
    assert.ok(
        !/<input[^>]*type="file"[^>]*id="ktpFile"/.test(portalHtml),
        "tidak boleh ada input file untuk KTP — itu celah memakai KTP orang lain"
    );
    assert.ok(portalHtml.includes("ktpVideo"), "harus ada elemen video kamera KTP");
});

test("kotak panduan KTP memakai rasio ukuran KTP asli", () => {
    assert.ok(ktpCam.includes("85.6 / 53.98"), "rasio harus mengikuti ukuran KTP (85,60 x 53,98 mm)");
    assert.ok(portalHtml.includes("ktp-frame"), "harus ada elemen bingkai panduan");
    assert.ok(portalHtml.includes("ktp-corner"), "bingkai memakai sudut, bukan garis penuh, agar isi kartu tidak tertutup");
});

test("kamera KTP memeriksa kualitas sebelum foto diterima", () => {
    assert.ok(ktpCam.includes("AMBANG_TERANG"), "harus memeriksa kecerahan");
    assert.ok(ktpCam.includes("AMBANG_BUUR"), "harus memeriksa ketajaman");
    assert.ok(ktpCam.includes("adaKartu"), "harus memeriksa keberadaan kartu di bingkai");
});

test("kamera belakang dipakai untuk memotret KTP", () => {
    assert.ok(
        /facingMode:\s*\{\s*ideal:\s*"environment"/.test(ktpCam),
        "KTP paling jelas dibaca kamera belakang"
    );
});

test("kamera KTP dimatikan setelah selesai atau dibatalkan", () => {
    assert.ok(ktpCam.includes("function hentikan"), "harus ada fungsi hentikan");
    assert.ok(/getTracks\(\)[\s\S]{0,520}?\.stop\(\)/.test(ktpCam), "track harus dihentikan");
    assert.ok(portalHtml.includes("NexShopKtpCamera.hentikan()"), "portal harus memanggil hentikan");
});

// -----------------------------------------------------------------------------
// J. FORM DUA LANGKAH
// -----------------------------------------------------------------------------
test("form dipecah dua langkah dengan penanda kemajuan", () => {
    assert.ok(portalHtml.includes('id="regStep1"'), "harus ada panel langkah 1");
    assert.ok(portalHtml.includes('id="regStep2"'), "harus ada panel langkah 2");
    assert.ok(portalHtml.includes('class="reg-steps"'), "harus ada penanda langkah");
    assert.ok(portalHtml.includes('data-step="1"') && portalHtml.includes('data-step="2"'), "kedua langkah harus ditandai");
});

test("perpindahan langkah memvalidasi isian lebih dulu", () => {
    assert.ok(portalHtml.includes("function lanjutStep2"), "harus ada fungsi lanjut");
    // Sebelumnya memakai reportValidity(), tapi fungsi itu TIDAK menampilkan
    // pesan di iOS Safari — tombolnya terasa mati tanpa keterangan. Sekarang
    // memakai pesan sendiri yang ditulis ke bawah tiap field.
    assert.ok(portalHtml.includes("periksaStep1"), "harus ada pemeriksaan isian");
    assert.ok(portalHtml.includes("pesanField"), "kesalahan harus ditunjukkan di field terkait");
    assert.ok(!/\.reportValidity\(\)/.test(portalHtml), "reportValidity() bisu di iOS Safari — jangan dipakai");
});

test("ada tombol kembali dari langkah verifikasi", () => {
    assert.ok(portalHtml.includes("hkembaliStep1"), "harus bisa kembali mengubah data");
});

test("handler tombol langkah & kamera terdaftar di csp-legacy-handlers", () => {
    const handlers = fs.readFileSync(path.join(frontend, "csp-legacy-handlers.js"), "utf8");
    for (const h of ["hlanjutStep2", "hkembaliStep1", "hstartKtpCam", "hambilKtp", "hbatalKtpCam"]) {
        assert.ok(handlers.includes(h), `handler ${h} harus terdaftar`);
    }
});

console.log("===============================================================================");
console.log(`  HASIL AKHIR: ${passed}/${total} test lulus`);
console.log("===============================================================================");
if (passed !== total) process.exitCode = 1;

// -----------------------------------------------------------------------------
// K. MUTU PENGENALAN WAJAH (dari pengukuran, bukan tebakan)
//
// Angka-angka di bawah berasal dari uji dengan set berlabel pasti:
//   obama.jpg + obama2.jpg = orang sama; biden.jpg = orang beda
// termasuk simulasi foto KTP yang buruk (abu-abu, gelap, kecil, kabur).
// -----------------------------------------------------------------------------

console.log("");
console.log("--- Mutu pengenalan wajah ---");

test("ambang jarak diukur, bukan disalin dari tutorial", () => {
    // 0,60 (nilai umum di tutorial) terbukti terlalu longgar: orang berbeda
    // masih bisa lolos di rentang 0,46-0,60.
    const m = faceJs.match(/FACE_DISTANCE_THRESHOLD\s*=\s*([\d.]+)/);
    assert.ok(m, "ambang harus terdefinisi");
    const ambang = Number(m[1]);
    assert.ok(ambang > 0.4 && ambang < 0.6, `ambang harus di rentang 0,4-0,6 (sekarang ${ambang})`);
    assert.ok(faceJs.includes("batas atas"), "alasan pemilihan ambang harus dicatat di kode");
});

test("deteksi bertingkat: cepat -> dinormalkan -> detektor akurat", () => {
    assert.ok(faceJs.includes("deteksiWajahTangguh"), "harus ada jalur deteksi bertingkat");
    assert.ok(faceJs.includes("normalkanGambar"), "gambar harus dinormalkan sebelum deteksi ulang");
    assert.ok(faceJs.includes("ssdMobilenetv1"), "harus ada detektor cadangan yang lebih akurat");
    assert.ok(/cara:\s*"cepat:"/.test(faceJs), "jalur cepat harus dicatat");
    assert.ok(/cara:\s*"ssd"/.test(faceJs), "jalur cadangan harus dicatat");
});

test("detektor cadangan hanya diunduh saat dibutuhkan", () => {
    // 5,6 MB tidak pantas ditanggung semua pendaftar demi kasus jarang.
    const bagian = faceJs.slice(faceJs.indexOf("async function ensureSsd"), faceJs.indexOf("async function deteksiWajahTangguh"));
    assert.ok(!/ensureModels[\s\S]{0,600}?ssdMobilenetv1\.loadFromUri/.test(faceJs.split("async function ensureSsd")[0]),
        "SSD tidak boleh dimuat di jalur utama ensureModels");
    assert.ok(bagian.includes("ssdMobilenetv1.loadFromUri"), "SSD dimuat di fungsi terpisah");
});

test("foto abu-abu hasil fotokopi tetap bisa dibaca", () => {
    // Kasus nyata: KTP difotokopi lalu difoto. Detektor biasa gagal total.
    assert.ok(faceJs.includes("grayscale") || faceJs.includes("contrast(1.18)"), "harus ada penajaman gambar");
    assert.ok(faceJs.includes("dinormalkan"), "harus mencoba ulang pada gambar yang dinormalkan");
});

test("selfie memakai jalur deteksi yang sama dengan KTP", () => {
    const bagian = faceJs.slice(faceJs.indexOf("async function ambilDescriptor"));
    assert.ok(bagian.includes("deteksiWajahTangguh"), "selfie harus memakai deteksi bertingkat juga");
});

console.log("===============================================================================");
console.log(`  HASIL AKHIR: ${passed}/${total} test lulus`);
console.log("===============================================================================");
if (passed !== total) process.exitCode = 1;
