/**
 * Buktikan retry benar-benar TERPASANG di jalur upload — bukan cuma ada sebagai helper.
 *
 * KENAPA TEST INI PERLU
 *   `qa_storage_retry.js` membuktikan helper-nya benar. Test itu TIDAK membuktikan
 *   `uploadController.js` benar-benar memanggilnya. Kalau seseorang menghapus pembungkusnya
 *   besok, test helper tetap hijau sementara upload kembali rapuh. Jadi di sini controller
 *   sungguhan dipanggil, dengan Supabase Storage yang gagal SEKALI lalu berhasil — persis
 *   gangguan yang menimpa admin.
 *
 * CARA KERJA
 *   Modul supabase di-stub SEBELUM controller dimuat, jadi tidak ada jaringan dan tidak ada
 *   bucket sungguhan yang tersentuh. Yang diuji hanya perilaku controller terhadap kegagalan.
 *
 * YANG DIJAGA
 *   - kegagalan sementara -> dicoba ulang, akhirnya 200
 *   - kegagalan permanen (400) -> TIDAK dicoba ulang, langsung error
 *   - kegagalan jaringan yang tak kunjung pulih -> 503 STORAGE_UNREACHABLE, bukan 500
 */

"use strict";

const path = require("path");
const Module = require("module");

const BACKEND = path.join(__dirname, "..", "nexshop-backend");
require(path.join(BACKEND, "node_modules", "dotenv")).config({ path: path.join(BACKEND, ".env") });

let passed = 0;
let failed = 0;
const failures = [];

function check(label, ok, detail = "") {
    if (ok) { passed++; console.log(`  PASS  ${label}`); }
    else { failed++; failures.push(label + (detail ? ` — ${detail}` : "")); console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

/** Error seperti yang dikirim Supabase Storage saat koneksinya timeout. */
function connectTimeoutError() {
    const cause = new Error("Connect Timeout Error (attempted addresses: 104.18.38.10:443, timeout: 10000ms)");
    cause.code = "UND_ERR_CONNECT_TIMEOUT";
    const fetchFailed = new TypeError("fetch failed");
    fetchFailed.cause = cause;
    const error = new Error("fetch failed");
    error.cause = fetchFailed;
    error.originalError = fetchFailed;
    return error;
}

function bucketMissingError() {
    const error = new Error("Bucket not found");
    error.status = 400;
    error.statusCode = "404";
    return error;
}

/** Muat uploadController dengan supabase yang di-stub. */
function loadControllerWith({ uploadBehaviour }) {
    const dbPath = require.resolve(path.join(BACKEND, "config", "db.js"));
    const controllerPath = require.resolve(path.join(BACKEND, "controllers", "uploadController.js"));

    // Bersihkan cache supaya tiap skenario memuat controller yang segar.
    delete require.cache[controllerPath];
    delete require.cache[dbPath];

    const uploads = [];
    const stub = {
        storage: {
            from(bucket) {
                return {
                    async upload(name, buffer, options) {
                        uploads.push({ name, bytes: buffer?.length, options });
                        return uploadBehaviour(uploads.length);
                    },
                    // Controller memanggil ini SETELAH upload berhasil. Tanpa stub ini,
                    // jalur sukses melempar TypeError dan test melaporkan kegagalan palsu.
                    getPublicUrl(name) {
                        return { data: { publicUrl: `https://stub.supabase.co/storage/v1/object/public/${bucket}/${name}` } };
                    },
                };
            },
        },
    };

    const originalLoad = Module._load;
    Module._load = function (request, parent, isMain) {
        if (request === "../config/db" && parent && /uploadController\.js$/.test(parent.filename || "")) {
            return stub;
        }
        return originalLoad.apply(this, arguments);
    };
    try {
        const controller = require(controllerPath);
        return { controller, uploads };
    } finally {
        Module._load = originalLoad;
    }
}

// PNG 1x1 yang BENAR-BENAR valid. Versi pertama test ini memakai Buffer.from("fake-image-bytes"),
// dan sharp menolaknya ("Input buffer contains unsupported image format") SEBELUM storage
// sempat dipanggil — sehingga 11 assertion gagal karena test-nya, bukan karena produknya.
const VALID_PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64"
);

/** req/res palsu yang merekam apa yang dikirim controller. */
function fakeReqRes(mimetype = "image/png", buffer = VALID_PNG) {
    const res = {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; },
    };
    const req = {
        query: { type: "product" },
        user: { id: 1, role: "admin" },
        file: { mimetype, buffer, size: buffer.length },
    };
    return { req, res };
}

async function main() {
    console.log("=".repeat(74));
    console.log("RETRY TERPASANG DI JALUR UPLOAD");
    console.log("=".repeat(74));

    // ── 1. gagal sekali karena jaringan, lalu berhasil ────────────────────────────────
    console.log("\n1. gangguan jaringan sekali -> harus pulih sendiri");
    {
        const { controller, uploads } = loadControllerWith({
            uploadBehaviour: (attempt) => {
                if (attempt === 1) return { error: connectTimeoutError() };
                return { error: null };
            },
        });
        const { req, res } = fakeReqRes();
        await controller.uploadImage(req, res);

        check("dipanggil ulang ke storage", uploads.length === 2, `${uploads.length} percobaan`);
        check("akhirnya sukses (200)", res.statusCode === 200, `${res.statusCode} ${JSON.stringify(res.body).slice(0, 120)}`);
        check("mengembalikan url gambar", typeof res.body?.url === "string", String(res.body?.url).slice(0, 80));
        check("nama objek sama di kedua percobaan (tidak bikin file ganda)",
            uploads.length === 2 && uploads[0].name === uploads[1].name,
            uploads.map((u) => u.name).join(" vs "));
    }

    // ── 2. gagal terus karena jaringan -> 503, bukan 500 ──────────────────────────────
    console.log("\n2. jaringan mati terus -> 503 yang jujur, bukan 500");
    {
        const { controller, uploads } = loadControllerWith({
            uploadBehaviour: () => ({ error: connectTimeoutError() }),
        });
        const { req, res } = fakeReqRes();
        await controller.uploadImage(req, res);

        check("dicoba ulang sampai jadwal habis", uploads.length === 3, `${uploads.length} percobaan`);
        check("status 503, bukan 500", res.statusCode === 503, String(res.statusCode));
        check("kode STORAGE_UNREACHABLE", res.body?.code === "STORAGE_UNREACHABLE", JSON.stringify(res.body));
        check("pesannya menyuruh coba lagi, bukan menyalahkan server",
            /coba unggah lagi/i.test(res.body?.message || ""), String(res.body?.message));
    }

    // ── 3. error permanen -> JANGAN diulang ───────────────────────────────────────────
    console.log("\n3. bucket salah (400) -> langsung gagal, jangan bikin admin menunggu");
    {
        const { controller, uploads } = loadControllerWith({
            uploadBehaviour: () => ({ error: bucketMissingError() }),
        });
        const { req, res } = fakeReqRes();
        await controller.uploadImage(req, res);

        check("hanya 1 percobaan", uploads.length === 1, `${uploads.length} percobaan`);
        check("status 500 (bukan 503 — ini bukan masalah jaringan)", res.statusCode === 500, String(res.statusCode));
        check("bukan kode STORAGE_UNREACHABLE", res.body?.code !== "STORAGE_UNREACHABLE", JSON.stringify(res.body));
    }

    // ── 4. sukses pertama -> tidak ada percobaan tambahan ─────────────────────────────
    console.log("\n4. sukses langsung -> tidak ada percobaan tambahan");
    {
        const { controller, uploads } = loadControllerWith({
            uploadBehaviour: () => ({ error: null }),
        });
        const { req, res } = fakeReqRes();
        await controller.uploadImage(req, res);

        check("tepat 1 percobaan", uploads.length === 1, `${uploads.length} percobaan`);
        check("sukses", res.statusCode === 200, String(res.statusCode));
    }

    // ── 5. gambar tidak valid tetap ditolak sebelum menyentuh storage ─────────────────
    console.log("\n5. file non-gambar ditolak sebelum menyentuh storage");
    {
        const { controller, uploads } = loadControllerWith({
            uploadBehaviour: () => ({ error: null }),
        });
        const { req, res } = fakeReqRes("application/pdf");
        await controller.uploadImage(req, res);

        check("status 400", res.statusCode === 400, String(res.statusCode));
        check("storage tidak pernah dipanggil", uploads.length === 0, `${uploads.length} percobaan`);
    }

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
}

main().catch((error) => {
    console.error("\nUNCAUGHT:", error && error.stack ? error.stack : error);
    process.exit(1);
});
