/**
 * Uji rantai middleware yang sebenarnya: apakah tanda tangan SayBot diterima, dan apakah yang
 * dipalsukan ditolak?
 *
 * ── KENAPA UJI INI PERLU ────────────────────────────────────────────────────────────────────────
 *
 * Dua hal bisa membuat fitur ini tampak benar padahal tidak:
 *
 *   1. `verify` dipanggil body-parser SEBELUM router tahu rutenya. Kalau `req.path` belum terisi di
 *      titik itu, `req.rawBody` tidak pernah disalin, tanda tangan selalu dihitung atas string kosong,
 *      dan SETIAP permintaan SayBot ditolak — tanpa satu pun pesan yang menjelaskan kenapa.
 *   2. Kalau `express.json()` global berjalan lebih dulu, middleware yang membaca stream sendiri tidak
 *      akan menerima data dan request-nya menggantung.
 *
 * Jadi yang diuji di sini adalah urutan middleware yang SAMA dengan `server.js`, memakai modul
 * tanda tangan yang ASLI — bukan salinannya.
 *
 * Jalankan: node regtest/saybot_internal_signature_contract.js
 */

const express = require("express");
const crypto = require("crypto");

const SECRET = "test-secret-that-is-long-enough-for-the-contract-32";
process.env.SAYBOT_INTERNAL_SECRET = SECRET;

const {
    sign,
    verify,
    requireInternalSignature,
    readIdentityAssertion,
} = require("../utils/saybotInternalSignature");

let failures = 0;
const check = (label, ok, detail) => {
    console.log(`  ${ok ? "ok  " : "FAIL"} ${label}${detail ? "  — " + detail : ""}`);
    if (!ok) failures++;
};

// ── bagian murni: tanda tangan ────────────────────────────────────────────────────────────────────
console.log("saybot_internal_signature_contract: apakah kanal internal SayBot bisa dipercaya?\n");
console.log("── 1. tanda tangan dan verifikasinya ──");

const body = JSON.stringify({ phone: "628123456789", otp: "123456", name: "Budi", email: "budi@example.com" });
/**
 * `sign(timestampSeconds, rawBody)` — urutannya timestamp dulu.
 *
 * Versi pertama kontrak ini memanggil `sign(body)` dengan satu argumen, sehingga `body` dibaca sebagai
 * timestamp dan `rawBody` menjadi `undefined`; tanda tangannya dihitung atas string "undefined" dan
 * SETIAP pemeriksaan ikut gagal. Empat kegagalan lain waktu itu hanya efek berantai dari satu
 * kesalahan pemanggilan ini, bukan bug di modulnya.
 */
const header = sign(Math.floor(Date.now() / 1000), body);

check("tanda tangan punya bentuk t=<unix>,v1=<hex>", /^t=\d+,v1=[0-9a-f]{64}$/.test(header), header.slice(0, 22) + "...");
check("tanda tangan yang benar diterima", verify(header, body).ok === true);
check("body yang diubah ditolak", verify(header, body.replace("123456", "999999")).ok === false,
    "attacker mengganti kode OTP di tengah jalan");
check("tanda tangan tanpa timestamp ditolak", verify(`v1=${header.split("v1=")[1]}`, body).ok === false);
check("header kosong ditolak", verify(undefined, body).ok === false);
check("tanda tangan yang dipotong ditolak", verify(header.slice(0, -4), body).ok === false);

// timestamp basi: 10 menit lalu, di luar jendela 5 menit
const oldTimestamp = Math.floor(Date.now() / 1000) - 600;
const oldHeader = sign(oldTimestamp, body);
const stale = verify(oldHeader, body);
check("request lama ditolak walau tanda tangannya benar", stale.ok === false, `reason=${stale.reason}`);
check("alasannya 'stale', bukan 'mismatch'", stale.reason === "stale",
    "penting: membedakan replay dari pemalsuan");

// timestamp di masa depan juga di luar jendela
const future = verify(sign(Math.floor(Date.now() / 1000) + 600, body), body);
check("timestamp jauh di masa depan ditolak", future.ok === false, `reason=${future.reason}`);

// ── pernyataan identitas ──────────────────────────────────────────────────────────────────────────
console.log("\n── 2. pernyataan identitas yang ditandatangani ──");

const { buildIdentityAssertion } = (() => {
    // modul dashboard ditulis TypeScript; di sini bentuk isinya direplikasi persis
    const now = Math.floor(Date.now() / 1000);
    return {
        buildIdentityAssertion: ({ email, phone, name }) =>
            Buffer.from(JSON.stringify({ email: email.trim().toLowerCase(), phone, name, iat: now, exp: now + 120 }), "utf8").toString("base64url"),
    };
})();

const assertion = buildIdentityAssertion({ email: "Budi@Example.com", phone: "628123456789", name: "Budi" });
const identity = readIdentityAssertion(assertion);
check("pernyataan bisa dibaca", identity !== null);
check("email dinormalkan ke huruf kecil", identity && identity.email === "budi@example.com");
check("nomor telepon ikut terbawa", identity && identity.phone === "628123456789");

const expired = Buffer.from(JSON.stringify({ email: "a@b.com", iat: Math.floor(Date.now() / 1000) - 300, exp: Math.floor(Date.now() / 1000) - 60 }), "utf8").toString("base64url");
check("pernyataan kedaluwarsa ditolak", readIdentityAssertion(expired) === null);

const futureIat = Buffer.from(JSON.stringify({ email: "a@b.com", iat: Math.floor(Date.now() / 1000) + 600, exp: Math.floor(Date.now() / 1000) + 900 }), "utf8").toString("base64url");
check("pernyataan dengan iat di masa depan ditolak", readIdentityAssertion(futureIat) === null);
check("sampah ditolak tanpa melempar", readIdentityAssertion("not-base64-json") === null);

// ── rantai middleware yang sebenarnya ─────────────────────────────────────────────────────────────
console.log("\n── 3. rantai middleware yang sama dengan server.js ──");

const app = express();

/**
 * Urutannya SENGAJA sama dengan `server.js`: `express.json()` global lebih dulu, dengan opsi `verify`
 * yang menyalin body mentah hanya untuk rute /api/saybot/*.
 */
function captureRawBody(req, _res, buf) {
    if (req.path.startsWith("/api/saybot/") && buf && buf.length) {
        req.rawBody = buf.toString("utf8");
    }
}
app.use(express.json({ limit: "100kb", verify: captureRawBody }));
app.use(express.urlencoded({ extended: false, limit: "100kb" }));

const echoRouter = express.Router();
echoRouter.post("/otp", requireInternalSignature, (req, res) => {
    res.json({ success: true, sawOtp: req.body?.otp, rawBodyLength: String(req.rawBody || "").length });
});
app.use("/api/saybot", echoRouter);

const server = app.listen(0);
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

(async () => {
    const post = async (path, raw, signature) => {
        const response = await fetch(`${base}${path}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...(signature ? { "X-Saybot-Signature": signature } : {}),
            },
            body: raw,
        });
        return { status: response.status, payload: await response.json().catch(() => ({})) };
    };

    const signed = await post("/api/saybot/otp", body, sign(Math.floor(Date.now() / 1000), body));
    check("permintaan bertanda tangan diterima (200)", signed.status === 200, `status=${signed.status}`);
    check("req.rawBody benar-benar terisi", signed.payload.rawBodyLength === body.length,
        `rawBody=${signed.payload.rawBodyLength} vs body=${body.length}`);
    check("body tetap ter-parse untuk handler", signed.payload.sawOtp === "123456");

    const unsigned = await post("/api/saybot/otp", body, "");
    check("permintaan tanpa tanda tangan ditolak (401)", unsigned.status === 401, `status=${unsigned.status}`);
    check("kodenya jelas", unsigned.payload.code === "INTERNAL_MALFORMED", unsigned.payload.code);

    const tampered = await post("/api/saybot/otp", body.replace("123456", "999999"), sign(Math.floor(Date.now() / 1000), body));
    check("body yang diubah ditolak", tampered.status === 401, `status=${tampered.status}`);

    /**
     * Yang paling penting: rute NON-SayBot tidak boleh menyimpan salinan body mentah. Kalau lupa,
     * setiap request biasa menahan salinan body di memori tanpa alasan.
     */
    const otherRouter = express.Router();
    let otherRaw = "(not set)";
    otherRouter.post("/thing", (req, res) => {
        otherRaw = typeof req.rawBody === "string" ? "SET" : "NOT SET";
        res.json({ ok: true });
    });
    app.use("/api/other", otherRouter);
    await fetch(`${base}/api/other/thing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ a: 1 }),
    });
    check("rute lain tidak menyimpan rawBody", otherRaw === "NOT SET", otherRaw);

    /**
     * `server.close()` lalu `process.exit()` langsung memicu assertion libuv di Windows
     * (`!(handle->flags & UV_HANDLE_CLOSING)`), sama seperti yang terjadi di kontrak SayBot. Menutup
     * dengan callback dan membiarkan Node keluar sendiri membuat exit code-nya bersih — penting karena
     * gate menilai kontrak dari exit code, dan exit code 3221226505 terbaca sebagai kegagalan
     * walaupun seluruh pemeriksaan lulus.
     */
    await new Promise((resolve) => server.close(resolve));
    console.log(failures === 0
        ? "\nsaybot_internal_signature_contract: PASS"
        : `\nsaybot_internal_signature_contract: ${failures} FAILURE(S)`);
    process.exitCode = failures === 0 ? 0 : 1;
})();
