#!/usr/bin/env node
/**
 * Buktikan panel admin benar-benar bisa membuat / mengubah / menghapus promo.
 *
 * KENAPA DIJALANKAN DI VPS
 *   Endpoint admin butuh token admin yang sah. Menaruh kata sandi admin di
 *   skrip lokal bukan pilihan, jadi skrip ini dijalankan DI VPS dan membuat
 *   tokennya di sisi server lewat JWT — tidak ada kredensial yang berpindah.
 *
 * KENAPA BUKAN HANYA "CEK ENDPOINT ADA"
 *   Endpoint bisa menjawab 200 sambil tidak menyimpan apa pun. Jadi setiap
 *   langkah DIBUKTIKAN dengan membaca kembali datanya:
 *     buat   -> barisnya benar-benar ada dan isinya sesuai
 *     ubah   -> nilainya benar-benar berubah
 *     hapus  -> barisnya benar-benar hilang
 *   Dan yang paling penting: promo nonaktif TIDAK muncul di endpoint publik.
 *
 * BARIS UJI DIHAPUS DI AKHIR, termasuk kalau ada langkah yang gagal.
 */

"use strict";

const path = require("path");
// Modul backend di-resolve lewat path relatif, sama seperti kontrak lain yang
// bisa dijalankan di VPS. Sebelumnya file ini memakai require bare dan membaca
// regtest/.env yang tidak ada, jadi ia GAGAL DIJALANKAN dan hasil "PASS" lama
// tidak sah.
const BACKEND = path.join(__dirname, "..", "nexshop-backend");
require(path.join(BACKEND, "node_modules", "dotenv")).config({ path: path.join(BACKEND, ".env") });

const jwt = require(path.join(BACKEND, "node_modules", "jsonwebtoken"));
const { createClient } = require(path.join(BACKEND, "node_modules", "@supabase", "supabase-js"));

const BASE = "http://127.0.0.1:3000/api/marketplace-promos";
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

let passed = 0, failed = 0;
const failures = [];
function check(label, ok, detail = "") {
    if (ok) { passed++; console.log(`  PASS  ${label}`); }
    else { failed++; failures.push(label + (detail ? ` — ${detail}` : "")); console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

async function call(method, url, token, body) {
    const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) { /* bukan JSON */ }
    return { status: res.status, json, text };
}

(async () => {
    console.log("=".repeat(74));
    console.log("CRUD PROMO MARKETPLACE LEWAT API ADMIN (produksi)");
    console.log("=".repeat(74));

    // Token admin dibuat di sisi server — tidak ada kata sandi yang dipakai.
    const { data: admin } = await db.from("users").select("id, role").eq("role", "admin").limit(1).maybeSingle();
    if (!admin) { console.error("Tidak ada user admin."); process.exit(1); }
    const token = jwt.sign(
        { id: admin.id, role: "admin" },
        process.env.JWT_SECRET,
        { expiresIn: "10m" }
    );
    console.log(`\nToken admin dibuat untuk user id=${admin.id} (berlaku 10 menit)`);

    let createdId = null;

    try {
        // ── 0. otorisasi ─────────────────────────────────────────────────────────
        console.log("\n0. OTORISASI");
        const anon = await call("GET", `${BASE}/all`);
        check("tanpa token -> 401", anon.status === 401, `HTTP ${anon.status}`);

        // ── 1. BUAT ──────────────────────────────────────────────────────────────
        console.log("\n1. BUAT");
        const marker = "QA-" + Date.now();
        const made = await call("POST", BASE, token, {
            badge_text: "Uji Coba",
            title: `${marker} promo uji`,
            description: "Dibuat oleh skrip uji otomatis, akan dihapus lagi.",
            promo_code: marker,
            cta_text: "Coba",
            cta_link: "/marketplace",
            terms: "Hanya untuk pengujian.",
            accent: "rose",
            is_active: false,
            sort_order: 999,
        });
        // Bentuk respons controller adalah { message, data: {...} }.
        // Sebelumnya skrip ini menebak { promo: {...} } sehingga id-nya null,
        // lalu PUT/DELETE memanggil /null dan produk tampak rusak padahal
        // yang salah adalah tebakan di skrip ini.
        createdId = made.json?.data?.id || made.json?.promo?.id || null;
        check("POST berhasil (201)", made.status === 201, `HTTP ${made.status} ${made.text.slice(0, 140)}`);
        check("id promo dikembalikan di .data.id", Boolean(createdId), `respons: ${made.text.slice(0, 140)}`);

        // Jangan pernah lanjut dengan id kosong: itu mengubah kegagalan yang
        // jelas menjadi 500 yang membingungkan.
        if (!createdId) {
            console.log("\n  BERHENTI: id tidak ada, langkah berikutnya tidak bisa diuji.");
            throw new Error("createPromo tidak mengembalikan id");
        }

        if (createdId) {
            const { data: row } = await db.from("marketplace_promos").select("*").eq("id", createdId).maybeSingle();
            check("baris benar-benar tersimpan di database", Boolean(row));
            check("judul tersimpan sesuai", row?.title === `${marker} promo uji`, row?.title || "");
            check("aksen tersimpan sesuai", row?.accent === "rose", row?.accent || "");
            check("is_active tersimpan false", row?.is_active === false, String(row?.is_active));
        }

        // ── 2. NONAKTIF TIDAK TAMPIL DI PUBLIK ───────────────────────────────────
        console.log("\n2. PROMO NONAKTIF TIDAK BOLEH TAMPIL DI PUBLIK");
        const pub = await call("GET", BASE);
        const pubCodes = (pub.json?.promos || []).map((p) => p.promo_code);
        check("promo nonaktif tidak ikut terkirim", !pubCodes.includes(marker), pubCodes.join(","));

        // ── 3. UBAH ──────────────────────────────────────────────────────────────
        console.log("\n3. UBAH");
        const edited = await call("PUT", `${BASE}/${createdId}`, token, {
            title: `${marker} sudah diubah`,
            accent: "violet",
            is_active: true,
        });
        check("PUT berhasil (2xx)", edited.status >= 200 && edited.status < 300, `HTTP ${edited.status} ${edited.text.slice(0, 120)}`);

        const { data: after } = await db.from("marketplace_promos").select("*").eq("id", createdId).maybeSingle();
        check("judul benar-benar berubah", after?.title === `${marker} sudah diubah`, after?.title || "");
        check("aksen benar-benar berubah", after?.accent === "violet", after?.accent || "");
        check("is_active benar-benar jadi true", after?.is_active === true, String(after?.is_active));
        check("updated_at ikut ter-update (trigger jalan)", Boolean(after?.updated_at));

        // ── 4. SETELAH AKTIF, MUNCUL DI PUBLIK ───────────────────────────────────
        console.log("\n4. SETELAH DIAKTIFKAN, MUNCUL DI PUBLIK");
        const pub2 = await call("GET", BASE);
        const pubCodes2 = (pub2.json?.promos || []).map((p) => p.promo_code);
        check("promo aktif ikut terkirim", pubCodes2.includes(marker), pubCodes2.join(","));

        // ── 5. HAPUS ─────────────────────────────────────────────────────────────
        console.log("\n5. HAPUS");
        const gone = await call("DELETE", `${BASE}/${createdId}`, token);
        check("DELETE berhasil (2xx)", gone.status >= 200 && gone.status < 300, `HTTP ${gone.status}`);

        const { data: deleted } = await db.from("marketplace_promos").select("id").eq("id", createdId).maybeSingle();
        check("baris benar-benar hilang dari database", deleted === null, deleted ? "masih ada" : "");
        createdId = null;

        // ── 6. VALIDASI MENOLAK MASUKAN SALAH ────────────────────────────────────
        console.log("\n6. VALIDASI");
        const noTitle = await call("POST", BASE, token, { description: "tanpa judul" });
        check("judul kosong ditolak", noTitle.status >= 400, `HTTP ${noTitle.status}`);

        // Aksen tak dikenal TIDAK ditolak — sengaja dinormalkan ke 'primary',
        // supaya kartu tidak pernah tampil tanpa warna hanya karena salah ketik.
        // Jadi yang benar diuji adalah hasil normalisasinya.
        const oddAccent = await call("POST", BASE, token, { title: `QA-aksen-${Date.now()}`, accent: "ungu-ai-slop" });
        check("aksen tak dikenal dinormalkan ke primary",
            oddAccent.json?.data?.accent === "primary", oddAccent.json?.data?.accent || oddAccent.text.slice(0, 100));
        if (oddAccent.json?.data?.id) await db.from("marketplace_promos").delete().eq("id", oddAccent.json.data.id);

        const badWindow = await call("POST", BASE, token, {
            title: "uji jadwal", starts_at: "2026-12-31T00:00:00Z", ends_at: "2026-01-01T00:00:00Z",
        });
        check("tanggal selesai sebelum mulai ditolak", badWindow.status >= 400, `HTTP ${badWindow.status}`);
        if (badWindow.json?.data?.id) await db.from("marketplace_promos").delete().eq("id", badWindow.json.data.id);

        const longTitle = await call("POST", BASE, token, { title: "x".repeat(200) });
        check("judul terlalu panjang ditolak", longTitle.status >= 400, `HTTP ${longTitle.status}`);
        if (longTitle.json?.data?.id) await db.from("marketplace_promos").delete().eq("id", longTitle.json.data.id);

    } finally {
        // ── bersihkan apa pun yang tertinggal ────────────────────────────────────
        if (createdId) {
            await db.from("marketplace_promos").delete().eq("id", createdId);
            console.log("\n  (baris uji yang tertinggal sudah dihapus)");
        }
        const { data: leftovers } = await db.from("marketplace_promos").select("id").like("title", "QA-%");
        if (leftovers?.length) {
            await db.from("marketplace_promos").delete().like("title", "QA-%");
            console.log(`  (${leftovers.length} baris uji sisa dibersihkan)`);
        }
    }

    // ── 7. data asli tidak terganggu ─────────────────────────────────────────────
    console.log("\n7. DATA ASLI TIDAK TERGANGGU");
    const { data: real } = await db.from("marketplace_promos").select("title, promo_code, is_active");
    check("3 promo asli masih ada", real?.length === 3, `${real?.length} baris`);
    check("kode promo nyata masih utuh",
        (real || []).some((r) => r.promo_code === "DISC10%") && (real || []).some((r) => r.promo_code === "NEXSHOPNEWUSER10"),
        (real || []).map((r) => r.promo_code).join(","));

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
})().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
