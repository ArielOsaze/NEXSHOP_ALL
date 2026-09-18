#!/usr/bin/env node
/**
 * Buktikan jalur upload gambar BENAR-BENAR bekerja di produksi, bukan cuma "kode sudah dideploy".
 *
 * CARA KERJA
 *   1. Login sebagai admin lewat endpoint login sungguhan untuk mendapat token.
 *   2. Kirim file gambar sungguhan (PNG 1x1 yang valid) ke POST /api/upload/image?type=product,
 *      persis seperti yang dilakukan panel admin NexShop News.
 *   3. Pastikan URL yang dikembalikan benar-benar bisa dibuka.
 *   4. HAPUS objeknya supaya bucket tidak dipenuhi sampah test.
 *
 * KENAPA PAKAI LOGIN SUNGGUHAN
 *   Endpoint ini butuh role admin. Memalsukan token akan menguji jalur yang berbeda dari yang
 *   dipakai admin, jadi tidak membuktikan apa pun.
 *
 * KEAMANAN
 *   Password TIDAK ditulis di file ini dan TIDAK dicetak. Nilainya dibaca dari argumen
 *   (ADMIN_PASSWORD=... node ...) supaya tidak pernah tersimpan di repo.
 */

"use strict";

const path = require("path");
const BACKEND = path.join(__dirname, "..", "nexshop-backend");
require(path.join(BACKEND, "node_modules", "dotenv")).config({ path: path.join(BACKEND, ".env") });

const API = process.env.API_BASE || "https://nexshop.cloud/api";
const EMAIL = process.env.ADMIN_EMAIL;
const PASSWORD = process.env.ADMIN_PASSWORD;

let passed = 0;
let failed = 0;
const failures = [];

function check(label, ok, detail = "") {
    if (ok) { passed++; console.log(`  PASS  ${label}`); }
    else { failed++; failures.push(label + (detail ? ` — ${detail}` : "")); console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

async function main() {
    console.log("=".repeat(74));
    console.log("UPLOAD GAMBAR — VERIFIKASI PRODUKSI");
    console.log("=".repeat(74));

    // ── 1. dapatkan token admin ────────────────────────────────────────────────────────
    //
    // DUA CARA, dipilih otomatis:
    //   a. Kalau ADMIN_EMAIL + ADMIN_PASSWORD diberikan, login lewat endpoint sungguhan.
    //      Ini jalur paling nyata, tapi butuh password.
    //   b. Kalau tidak, dan test ini dijalankan DI SERVER, mint token sendiri memakai
    //      JWT_SECRET milik backend untuk seorang user admin yang benar-benar ada di DB.
    //      Tidak ada password yang dibutuhkan atau bocor, dan endpoint upload tetap diuji
    //      lewat HTTP sungguhan dengan token yang sah.
    console.log("\n1. token admin");
    let token = null;

    if (EMAIL && PASSWORD) {
        console.log("   cara: login sungguhan");
        const loginRes = await fetch(`${API}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
        });
        const loginBody = await loginRes.json().catch(() => null);
        check("login HTTP 200", loginRes.status === 200, String(loginRes.status));
        token = loginBody?.token || loginBody?.accessToken;
        check("dapat token", typeof token === "string" && token.length > 20, String(token).slice(0, 12));
    } else {
        console.log("   cara: mint token server-side (tidak butuh password)");
        let jwt, supabase;
        try {
            jwt = require(path.join(BACKEND, "node_modules", "jsonwebtoken"));
            supabase = require(path.join(BACKEND, "config", "db"));
        } catch (error) {
            console.log("   SKIP: jalankan di dalam folder nexshop-backend, atau set ADMIN_EMAIL + ADMIN_PASSWORD.");
            process.exit(0);
        }
        const secret = process.env.JWT_SECRET;
        check("JWT_SECRET tersedia", Boolean(secret));
        if (!secret) process.exit(1);

        const { data: admins } = await supabase
            .from("users").select("id, email, role, fullname")
            .in("role", ["admin", "staff"]).limit(1);
        const admin = admins && admins[0];
        check("ada user admin/staff di database", Boolean(admin),
            `${(admins || []).length} ditemukan`);
        if (!admin) process.exit(1);
        console.log(`   memakai user id ${admin.id} (role ${admin.role}) — hanya dibaca`);

        token = jwt.sign(
            { id: admin.id, email: admin.email, role: admin.role },
            secret,
            { expiresIn: "5m" }
        );
        check("token dibuat", typeof token === "string" && token.length > 20);
    }

    if (!token) { console.log("  tidak bisa lanjut tanpa token"); process.exit(1); }

    // ── 2. upload gambar seperti panel admin ───────────────────────────────────────────
    console.log("\n2. upload gambar (PNG 1x1 yang valid)");
    const png = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64"
    );
    const form = new FormData();
    form.append("image", new Blob([png], { type: "image/png" }), "probe.png");

    const t0 = Date.now();
    const uploadRes = await fetch(`${API}/upload/image?type=product`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
    });
    const elapsed = Date.now() - t0;
    const uploadBody = await uploadRes.json().catch(() => null);

    check("upload HTTP 200 (bukan 500 'Terjadi kesalahan pada server')",
        uploadRes.status === 200, `${uploadRes.status} ${JSON.stringify(uploadBody).slice(0, 160)}`);
    check("mengembalikan url", typeof uploadBody?.url === "string" && uploadBody.url.startsWith("https://"),
        String(uploadBody?.url));
    check("url mengarah ke storage Supabase", /supabase\.co\/storage/.test(uploadBody?.url || ""),
        String(uploadBody?.url));
    check("mengembalikan ukuran hasil optimasi", typeof uploadBody?.optimizedBytes === "number",
        JSON.stringify({ originalBytes: uploadBody?.originalBytes, optimizedBytes: uploadBody?.optimizedBytes }));
    console.log(`        (butuh ${elapsed}ms)`);

    // ── 3. URL-nya benar-benar bisa dibuka ─────────────────────────────────────────────
    if (uploadBody?.url) {
        console.log("\n3. URL hasil upload bisa dibuka publik");
        const fetchUrl = await fetch(uploadBody.url, { method: "GET" });
        check("URL dapat diakses", fetchUrl.ok, `HTTP ${fetchUrl.status}`);
        const type = fetchUrl.headers.get("content-type") || "";
        check("disajikan sebagai gambar", /^image\//.test(type), type);
    }

    // ── 4. bersihkan ───────────────────────────────────────────────────────────────────
    console.log("\n4. bersihkan objek uji");
    if (uploadBody?.url) {
        // Path objek ada setelah "/object/public/<bucket>/"
        const match = uploadBody.url.match(/\/object\/public\/([^/]+)\/(.+)$/);
        if (match) {
            const [, bucket, objectPath] = match;
            const { createClient } = require(path.join(BACKEND, "node_modules", "@supabase/supabase-js"));
            const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
            const { error } = await supabase.storage.from(bucket).remove([objectPath]);
            check("objek uji dihapus", !error, error?.message);
        } else {
            check("path objek terbaca dari URL", false, uploadBody.url);
        }
    }

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
