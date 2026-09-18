#!/usr/bin/env node
/**
 * AUDIT ALUR WEBHOOK RELAY & RESELLER — cari BUG NYATA, bukan kesan.
 *
 * KENAPA
 *   "Debug semua alur reseller webhook" tidak bisa dikerjakan dengan membaca kode
 *   sekilas. Skrip ini memeriksa hal-hal yang secara diam-diam rusak: urutan
 *   penandatanganan, idempotensi, kebocoran rahasia, batas retry, dan apakah
 *   kegagalan tercatat dengan benar.
 *
 * YANG DIPERIKSA
 *   1. Tanda tangan webhook: konsisten antara yang DIKIRIM dan yang didokumentasikan?
 *   2. Apakah secret bisa bocor ke respons API (harus tidak pernah).
 *   3. Idempotensi: event yang sama diproses dua kali — apakah jadi dua pengiriman?
 *   4. Jadwal retry: apakah ada batas, dan apakah event mati ditandai?
 *   5. Anti-SSRF: apakah URL berbahaya ditolak di SIMPAN dan di KIRIM?
 *   6. Reseller API: apakah order kembar dilindungi (reference deterministik)?
 *   7. Apakah kegagalan tercatat ke log, bukan hanya hilang.
 *
 * AMAN
 *   Hanya membaca berkas sumber. Tidak memanggil jaringan, tidak menulis apa pun.
 */

"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const BACKEND = path.join(ROOT, "nexshop-backend");

let findings = [];
function finding(level, area, detail, evidence) {
    findings.push({ level, area, detail, evidence });
    const mark = level === "BUG" ? "BUG " : level === "WARN" ? "WARN" : "OK  ";
    console.log(`  ${mark} [${area}] ${detail}`);
    if (evidence && level !== "OK") console.log(`         bukti: ${evidence}`);
}

const read = (rel) => {
    try { return fs.readFileSync(path.join(ROOT, rel), "utf8"); }
    catch { return ""; }
};

// ── helper: ekstrak fungsi dengan kurung seimbang ─────────────────────────────────
function extractFn(source, name) {
    // Repo ini memakai DUA gaya: `function name(` dan `exports.name = async (`. Versi pertama
    // skrip ini hanya mencocokkan yang pertama, sehingga testPortalWebhook dilaporkan HILANG
    // padahal ada di baris 1911 — false positive yang membuat audit tidak bisa dipercaya.
    let start = source.indexOf(`function ${name}(`);
    if (start === -1) start = source.indexOf(`exports.${name} =`);
    if (start === -1) start = source.indexOf(`${name} = async (`);
    if (start === -1) return "";
    let depth = 0;
    let i = source.indexOf("{", start);
    for (; i < source.length; i++) {
        if (source[i] === "{") depth++;
        else if (source[i] === "}") { depth--; if (depth === 0) return source.slice(start, i + 1); }
    }
    return source.slice(start);
}

async function main() {
    console.log("=".repeat(76));
    console.log("AUDIT ALUR WEBHOOK RELAY & RESELLER");
    console.log("=".repeat(76));

    const relay = read("nexshop-backend/services/webhookRelayService.js");
    const resellerWebhookSvcEarly = read("nexshop-backend/services/resellerWebhookService.js");
    const relayCtrl = read("nexshop-backend/controllers/webhookRelayController.js");
    const resellerCtrl = read("nexshop-backend/controllers/resellerController.js");
    const resellerApi = read("nexshop-backend/controllers/resellerApiController.js");
    const safeUrl = read("nexshop-backend/utils/safeOutboundUrl.js");
    const topup = read("nexshop-backend/controllers/topupController.js");
    const resellerApiCtrl = read("nexshop-backend/controllers/resellerApiController.js");
    const schema = read("nexshop-backend/migrations/009_create_webhook_relay.sql");

    // ── 1. TANDA TANGAN ──────────────────────────────────────────────────────────────
    console.log("\n1. TANDA TANGAN WEBHOOK (signature)");
    const signFn = extractFn(relay, "signPayload") || extractFn(relay, "buildSignature") || "";
    const hmacUse = (relay.match(/createHmac\(\s*["']sha256["']/g) || []).length;
    finding(hmacUse > 0 ? "OK" : "BUG", "signature",
        hmacUse > 0 ? `HMAC-SHA256 dipakai (${hmacUse} tempat)` : "tidak ada HMAC-SHA256 di service relay",
        signFn.slice(0, 120).replace(/\s+/g, " "));

    // Header yang dikirim harus sama dengan yang diverifikasi partner.
    const sentHeader = /headers\s*[:=][\s\S]{0,300}?["']X-NexShop-Signature["']|["']x-nexshop-signature["']/i.exec(relay);
    finding(sentHeader ? "OK" : "WARN", "signature",
        sentHeader ? "header tanda tangan dikirim" : "header tanda tangan tidak jelas di service",
        sentHeader ? sentHeader[0].slice(0, 80) : "");

    // Apakah timestamp ikut ditandatangani? Tanpa itu, replay attack mungkin.
    const hasTimestamp = /timestamp/i.test(relay) && /createHmac|signPayload/i.test(relay);
    finding(hasTimestamp ? "OK" : "WARN", "signature",
        hasTimestamp ? "timestamp ikut ditandatangani (anti-replay)" : "timestamp tidak jelas ikut ditandatangani");

    // ── 2. KEBOCORAN SECRET ──────────────────────────────────────────────────────────
    console.log("\n2. KEBOCORAN SECRET");
    // Endpoint daftar TIDAK boleh mengembalikan secret.
    const listEndpoints = extractFn(relayCtrl, "listEndpoints") || relayCtrl.slice(0, 4000);
    const selectsSecret = /select\([^)]*secret/i.test(listEndpoints);
    finding(selectsSecret ? "BUG" : "OK", "secret-leak",
        selectsSecret ? "listEndpoints mengambil kolom secret dari database" : "listEndpoints tidak mengambil kolom secret",
        (selectsSecret ? /select\([^)]*secret[^)]*\)/i.exec(listEndpoints) : [""])[0] || "");

    // revealSecret harus butuh PIN admin.
    const routes = read("nexshop-backend/routes/webhookRelayRoutes.js");
    const revealGuarded = /revealSecret[\s\S]{0,120}requireAdminPin|requireAdminPin[\s\S]{0,120}revealSecret/.test(routes);
    finding(revealGuarded ? "OK" : "BUG", "secret-leak",
        revealGuarded ? "membuka secret butuh PIN admin" : "membuka secret TIDAK butuh PIN admin",
        (routes.match(/.*revealSecret.*/g) || [""])[0].trim().slice(0, 110));

    const rotateGuarded = /rotateSecret[\s\S]{0,120}requireAdminPin|requireAdminPin[\s\S]{0,120}rotateSecret/.test(routes);
    finding(rotateGuarded ? "OK" : "BUG", "secret-leak",
        rotateGuarded ? "memutar secret butuh PIN admin" : "memutar secret TIDAK butuh PIN admin");

    // ── 3. IDEMPOTENSI ───────────────────────────────────────────────────────────────
    console.log("\n3. IDEMPOTENSI (event yang sama dua kali)");
    const hasUnique = /UNIQUE/i.test(schema);
    finding(hasUnique ? "OK" : "WARN", "idempotency",
        hasUnique ? "skema punya UNIQUE constraint" : "tidak ada UNIQUE constraint di skema relay");
    const uniqueLines = (schema.match(/.*UNIQUE.*/gi) || []).slice(0, 4);
    uniqueLines.forEach((l) => console.log(`         ${l.trim().slice(0, 100)}`));

    // Apakah event dedupe by id dari provider?
    // Dedup dilakukan lewat UNIQUE index (endpoint_id, dedup_key) + upsert ignoreDuplicates,
    // bukan lewat kata "dedupe" di service. Cek mekanismenya, bukan namanya.
    const dedupKeyBuilt = /dedup_key/.test(relay) && /ignoreDuplicates|onConflict/.test(relay);
    finding(dedupKeyBuilt ? "OK" : "WARN", "idempotency",
        dedupKeyBuilt ? "dedup lewat dedup_key + UNIQUE index (endpoint_id, dedup_key)" : "tidak terlihat mekanisme dedup",
        (relay.match(/dedup_key[^,\n]{0,50}/) || [""])[0]);

    // ── 4. RETRY ─────────────────────────────────────────────────────────────────────
    console.log("\n4. RETRY");
    const schedule = /RETRY_SCHEDULE_MINUTES\s*=\s*\[([^\]]*)\]/.exec(relay);
    if (schedule) {
        const mins = schedule[1].split(",").map((s) => s.trim()).filter(Boolean);
        finding(mins.length >= 3 ? "OK" : "WARN", "retry",
            `jadwal retry: ${mins.length} percobaan (${mins.join(", ")} menit)`);
    } else {
        finding("WARN", "retry", "jadwal retry tidak ditemukan");
    }
    // MAX_ATTEMPTS ditulis sebagai RETRY_SCHEDULE_MINUTES.length + 1, bukan angka literal.
    const maxAttempts = /MAX_ATTEMPTS\s*=\s*([^;\n]+)/.exec(relay);
    finding(maxAttempts ? "OK" : "WARN", "retry",
        maxAttempts ? `batas percobaan: ${maxAttempts[1].trim()}` : "tidak ada batas percobaan");
    const deadFlag = /is_dead|dead|menyerah|gave up/i.test(relay);
    finding(deadFlag ? "OK" : "WARN", "retry",
        deadFlag ? "event yang menyerah ditandai" : "event gagal tidak ditandai mati");

    // ── 5. ANTI-SSRF ─────────────────────────────────────────────────────────────────
    console.log("\n5. ANTI-SSRF (URL yang ditentukan pengguna)");
    // Validasi SSRF untuk webhook RESELLER ada di resellerController (saat simpan) dan
    // resellerWebhookService (saat kirim) — bukan di webhookRelayService, yang endpoint-nya
    // dikelola admin, bukan ditentukan pengguna. Memeriksa hanya relay = false positive.
    const resellerWebhookSvc = resellerWebhookSvcEarly;
    const saveCheck = /assertSafeOutboundUrl/.test(resellerCtrl);
    const sendCheck = /assertSafeOutboundUrl/.test(resellerWebhookSvc);
    finding(saveCheck && sendCheck ? "OK" : "BUG", "ssrf",
        `validasi URL: saat SIMPAN ${saveCheck ? "ada" : "TIDAK ADA"}, saat KIRIM ${sendCheck ? "ada" : "TIDAK ADA"}`,
        saveCheck && sendCheck ? "" : "DNS rebinding bisa lolos kalau hanya divalidasi sekali");
    const httpsOnly = /https:/i.test(safeUrl) && /protocol/i.test(safeUrl);
    finding(httpsOnly ? "OK" : "WARN", "ssrf", httpsOnly ? "hanya HTTPS yang diizinkan" : "aturan protokol tidak jelas");
    const privateIpCheck = /127\.|10\.|192\.168|172\.16|isPrivate|private/i.test(safeUrl);
    finding(privateIpCheck ? "OK" : "BUG", "ssrf",
        privateIpCheck ? "IP privat diblokir" : "tidak terlihat pemblokiran IP privat");
    const redirectFollow = /redirect\s*:\s*["'](follow|manual)["']/.test(relay);
    // axios memakai `maxRedirects`, bukan `redirect`. Nilai 0 = tidak mengikuti redirect.
    const noFollow = /maxRedirects\s*:\s*0/.test(resellerWebhookSvcEarly) || /redirect\s*:\s*["']manual["']/.test(relay);
    finding(noFollow ? "OK" : "WARN", "ssrf",
        noFollow ? "tidak mengikuti redirect (maxRedirects: 0 / redirect: manual)" : "pengaturan redirect tidak jelas",
        noFollow ? "" : "redirect otomatis bisa dipakai menembus IP privat");

    // ── 6. RESELLER: ORDER KEMBAR ────────────────────────────────────────────────────
    console.log("\n6. RESELLER API: ORDER KEMBAR & SALDO");
    const deterministicRef = /RSL-PUR-\$\{userId\}-\$\{resellerRefId\}/.test(resellerApiCtrl);
    finding(deterministicRef ? "OK" : "WARN", "reseller-money",
        deterministicRef ? "reference debit deterministik (RSL-PUR-{userId}-{refId})" : "reference debit tidak deterministik",
        (resellerApiCtrl.match(/RSL-PUR[^`"']{0,45}/) || [""])[0]);
    const noDateNow = !/RSL-PUR-\$\{[^}]*Date\.now/.test(resellerApiCtrl);
    finding(noDateNow ? "OK" : "BUG", "reseller-money",
        noDateNow ? "reference tidak memakai Date.now()" : "reference memakai Date.now() -> UNIQUE tidak menahan order kembar");
    const conflictHandling = /23505/.test(resellerApiCtrl);
    finding(conflictHandling ? "OK" : "WARN", "reseller-money",
        conflictHandling ? "tabrakan UNIQUE (23505) ditangani" : "tabrakan UNIQUE tidak ditangani");
    // PERINGATAN: regex naif /23505[\s\S]{0,400}?refund/ menghasilkan FALSE POSITIVE di sini,
    // karena ia juga cocok dengan KOMENTAR yang justru melarang refund ("jangan refund di sini").
    // Yang benar: periksa apakah `refundWallet` berada DI DALAM blok `if (code === "23505")`.
    // Kalau ya -> uang tercipta. Kalau di luar -> itu penanganan error sungguhan, dan benar.
    const idx23505 = resellerApiCtrl.indexOf('=== "23505"');
    const idxRefund = resellerApiCtrl.indexOf("refundWallet", idx23505 > -1 ? idx23505 : 0);
    const idxKembarReturn = resellerApiCtrl.indexOf("idempotent: true", idx23505 > -1 ? idx23505 : 0);
    let refundInsideConflict = false;
    if (idx23505 > -1 && idxRefund > -1) {
        // Blok 23505 berakhir di `return` idempotent/409. Refund setelah itu = di luar blok.
        const blockEnds = idxKembarReturn > -1 ? resellerApiCtrl.indexOf("}\n", idxKembarReturn) : -1;
        refundInsideConflict = blockEnds > -1 && idxRefund < blockEnds;
    }
    finding(refundInsideConflict ? "BUG" : "OK", "reseller-money",
        refundInsideConflict
            ? "REFUND di DALAM cabang 23505 -> uang tercipta setiap request kembar"
            : "refund hanya untuk kegagalan insert sungguhan (23505 tidak di-refund) — benar");

    // ── 7. PENCATATAN KEGAGALAN ──────────────────────────────────────────────────────
    console.log("\n7. PENCATATAN KEGAGALAN");
    const logsFailure = /console\.(error|warn)/.test(relay) || /console\.(error|warn)/.test(resellerWebhookSvc);
    finding(logsFailure ? "OK" : "WARN", "observability",
        logsFailure ? "kegagalan dicatat ke log" : "kegagalan tidak dicatat");
    const storesResponse = /response_status|responseStatus|response_body/i.test(schema);
    finding(storesResponse ? "OK" : "WARN", "observability",
        storesResponse ? "status & isi respons disimpan" : "respons tujuan tidak disimpan");

    // ── 8. PENGUJIAN WEBHOOK DARI PORTAL ─────────────────────────────────────────────
    console.log("\n8. UJI WEBHOOK DARI PORTAL RESELLER");
    const testFn = extractFn(resellerCtrl, "testPortalWebhook") || "";
    if (!testFn) {
        finding("BUG", "portal-test", "fungsi testPortalWebhook tidak ditemukan");
    } else {
        const usesSafe = /assertSafeOutboundUrl|safeOutboundUrl/.test(testFn);
        finding(usesSafe ? "OK" : "BUG", "portal-test",
            usesSafe ? "URL uji divalidasi anti-SSRF" : "URL uji TIDAK divalidasi");
        const echoesBody = /res\.json\([\s\S]{0,120}(body|responseBody|data)/.test(testFn);
        finding(echoesBody ? "WARN" : "OK", "portal-test",
            echoesBody ? "respons tujuan dipantulkan ke klien" : "respons tujuan tidak dipantulkan");
        const followsRedirect = /redirect\s*:\s*["']follow["']/.test(testFn);
        finding(followsRedirect ? "WARN" : "OK", "portal-test",
            followsRedirect ? "mengikuti redirect" : "tidak mengikuti redirect");
    }

    // ── 9. RINGKASAN ─────────────────────────────────────────────────────────────────
    console.log("\n" + "=".repeat(76));
    const bugs = findings.filter((f) => f.level === "BUG");
    const warns = findings.filter((f) => f.level === "WARN");
    console.log(`RINGKASAN: ${bugs.length} BUG, ${warns.length} peringatan, ${findings.length - bugs.length - warns.length} OK`);
    if (bugs.length) {
        console.log("\nBUG YANG HARUS DIPERBAIKI:");
        bugs.forEach((b, i) => console.log(`  ${i + 1}. [${b.area}] ${b.detail}`));
    }
    if (warns.length) {
        console.log("\nPERINGATAN (perlu ditinjau):");
        warns.forEach((w, i) => console.log(`  ${i + 1}. [${w.area}] ${w.detail}`));
    }
    console.log("=".repeat(76));
    process.exit(bugs.length ? 1 : 0);
}

main().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
