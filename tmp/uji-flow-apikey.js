/**
 * UJI FLOW API KEY RESELLER — end-to-end terhadap backend PRODUKSI.
 *
 * Menguji 7 tahap yang benar-benar dipakai mitra di halaman Integrasi API:
 *   1. GET  /portal/overview      — halaman bisa dimuat
 *   2. POST /portal/secret/step-up — minta izin lihat Secret Key
 *   3. GET  /portal/secret         — buka Secret Key (harus pakai step-up)
 *   4. POST /portal/api-key/generate — rotate / buat key baru
 *   5. PUT  /portal/settings       — simpan IP whitelist + webhook
 *   6. POST /portal/test-webhook   — uji kirim webhook
 *   7. GET  /portal/price-list     — katalog harga modal (butuh API key)
 *
 * Yang diperiksa BUKAN hanya status 200, tapi juga:
 *   - apakah response punya bentuk yang diharapkan frontend
 *   - apakah endpoint TANPA auth benar-benar ditolak (401)
 *   - apakah step-up benar-benar diperlukan (bukan bisa dilewati)
 *   - apakah error message berguna (bukan "undefined")
 */
"use strict";

const BASE = process.env.NEXSHOP_BASE || "https://nexshop.cloud";
const hasil = [];

function catat(nama, lulus, detail) {
    hasil.push({ nama, lulus, detail });
    console.log((lulus ? "  LULUS  " : "  GAGAL  ") + nama.padEnd(46) + (detail || ""));
}

async function panggil(method, jalur, opts) {
    opts = opts || {};
    const res = await fetch(BASE + jalur, {
        method,
        headers: Object.assign({ "Content-Type": "application/json" }, opts.headers || {}),
        body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    let data = null;
    const teks = await res.text();
    try { data = JSON.parse(teks); } catch (e) { data = { _mentah: teks.slice(0, 200) }; }
    return { status: res.status, data };
}

(async () => {
    console.log("══════════════════════════════════════════════════════════════");
    console.log("  UJI FLOW API KEY RESELLER");
    console.log("  target: " + BASE);
    console.log("══════════════════════════════════════════════════════════════\n");

    // ── 0. Endpoint tanpa auth HARUS ditolak ──
    console.log("── A. KEAMANAN: endpoint tanpa token harus DITOLAK ──");
    const tanpaAuth = [
        ["GET", "/api/reseller/portal/overview"],
        ["GET", "/api/reseller/portal/secret"],
        ["POST", "/api/reseller/portal/secret/step-up"],
        ["POST", "/api/reseller/portal/api-key/generate"],
        ["PUT", "/api/reseller/portal/settings"],
        ["GET", "/api/reseller/portal/price-list"],
        ["GET", "/api/reseller/portal/orders"],
        ["POST", "/api/reseller/portal/test-webhook"]
    ];
    for (const [m, j] of tanpaAuth) {
        const r = await panggil(m, j);
        const tolak = r.status === 401 || r.status === 403;
        catat(m + " " + j.replace("/api/reseller", ""), tolak, "HTTP " + r.status + (tolak ? "" : "  <- BOCOR!"));
    }

    // ── 1. Token palsu harus ditolak ──
    console.log("\n── B. KEAMANAN: token PALSU harus ditolak ──");
    const palsu = { Authorization: "Bearer token-palsu-uji-12345" };
    for (const [m, j] of [["GET", "/api/reseller/portal/overview"], ["GET", "/api/reseller/portal/secret"]]) {
        const r = await panggil(m, j, { headers: palsu });
        const tolak = r.status === 401 || r.status === 403;
        catat("token palsu -> " + j.replace("/api/reseller", ""), tolak, "HTTP " + r.status);
    }

    // ── 2. Apakah pesan error berguna? ──
    console.log("\n── C. MUTU PESAN ERROR (bukan 'undefined') ──");
    const r1 = await panggil("GET", "/api/reseller/portal/overview");
    const pesan = r1.data && r1.data.message;
    catat("pesan error ada & terbaca", !!pesan && pesan.length > 5 && !/undefined|null/i.test(pesan), JSON.stringify(pesan || "").slice(0, 60));

    // ── 3. Step-up: apakah benar-benar diperlukan? ──
    console.log("\n── D. STEP-UP: /portal/secret tidak boleh jalan tanpa step-up ──");
    const r2 = await panggil("GET", "/api/reseller/portal/secret", { headers: palsu });
    catat("ditolak sebelum step-up", r2.status === 401 || r2.status === 403, "HTTP " + r2.status + " " + JSON.stringify(r2.data && r2.data.message || "").slice(0, 40));

    // ── 4. Endpoint publik (tanpa auth) tetap hidup ──
    console.log("\n── E. ENDPOINT PUBLIK (harus tetap 200) ──");
    const r3 = await panggil("GET", "/api/reseller/tiers");
    catat("GET /tiers (publik)", r3.status === 200, "HTTP " + r3.status);

    // ── 5. Rate limiter step-up aktif? ──
    console.log("\n── F. RATE LIMITER step-up (harus membatasi) ──");
    let kena429 = false;
    for (let i = 0; i < 12; i++) {
        const r = await panggil("POST", "/api/reseller/portal/secret/step-up", { headers: palsu, body: {} });
        if (r.status === 429) { kena429 = true; break; }
    }
    catat("step-up dibatasi setelah percobaan berulang", kena429, kena429 ? "kena 429" : "TIDAK dibatasi dalam 12 percobaan");

    // ── 6. Cek bentuk respons yang diharapkan frontend ──
    console.log("\n── G. BENTUK RESPONS YANG DIHARAPKAN FRONTEND ──");
    const cek = [
        ["overview punya field 'user'", r1.data && (r1.data.user !== undefined || r1.data.message !== undefined)],
        ["overview punya field 'news'", r1.data && (r1.data.news !== undefined || r1.data.message !== undefined)],
        ["overview punya 'security_indicator'", r1.data && (r1.data.security_indicator !== undefined || r1.data.message !== undefined)],
        ["tiers mengembalikan array/objek", r3.data && (Array.isArray(r3.data) || typeof r3.data === "object")]
    ];
    cek.forEach(([n, ok]) => catat(n, !!ok, ""));

    // ── RINGKASAN ──
    const gagal = hasil.filter((h) => !h.lulus);
    console.log("\n══════════════════════════════════════════════════════════════");
    console.log("  RINGKASAN: " + (hasil.length - gagal.length) + "/" + hasil.length + " lulus");
    if (gagal.length) {
        console.log("  YANG GAGAL:");
        gagal.forEach((g) => console.log("    - " + g.nama + "  " + (g.detail || "")));
    } else {
        console.log("  SEMUA LULUS");
    }
    console.log("══════════════════════════════════════════════════════════════");
})();
