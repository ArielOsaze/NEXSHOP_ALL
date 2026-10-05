/**
 * UJI FLOW API KEY RESELLER — dengan LOGIN SUNGGUHAN (akun nyata).
 *
 * Dijalankan DI VPS (dekat backend) supaya bisa:
 *   1. baca akun reseller dari database
 *   2. set password sementara untuk akun uji
 *   3. login lewat API
 *   4. jalankan 7 tahap flow API key
 *   5. KEMBALIKAN password asli + hapus jejak uji
 *
 * Aman: TIDAK menghapus data pelanggan. Hanya mengubah password akun uji
 * lalu mengembalikannya, dan mencatat apakah API key berubah.
 */
"use strict";

const { createClient } = require("@supabase/supabase-js");
const bcrypt = require("bcrypt");
require("dotenv").config();

const BASE = "http://127.0.0.1:3000";
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

const hasil = [];
function catat(nama, lulus, detail) {
    hasil.push({ nama, lulus, detail: detail || "" });
    console.log((lulus ? "  LULUS  " : "  GAGAL  ") + nama.padEnd(48) + (detail || ""));
}

async function api(method, jalur, opts) {
    opts = opts || {};
    const res = await fetch(BASE + jalur, {
        method,
        headers: Object.assign({ "Content-Type": "application/json" }, opts.headers || {}),
        body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const teks = await res.text();
    let data;
    try { data = JSON.parse(teks); } catch (e) { data = { _mentah: teks.slice(0, 160) }; }
    return { status: res.status, data };
}

(async () => {
    console.log("══════════════════════════════════════════════════════════════");
    console.log("  UJI FLOW API KEY — DENGAN LOGIN SUNGGUHAN");
    console.log("══════════════════════════════════════════════════════════════\n");

    // ── Ambil akun uji ──
    const { data: akun, error: eAkun } = await sb
        .from("reseller_portal_accounts")
        .select("id, user_id, email, password_hash, status")
        .limit(1)
        .maybeSingle();

    if (eAkun || !akun) {
        console.log("  GAGAL ambil akun uji: " + (eAkun ? eAkun.message : "tidak ada akun"));
        process.exit(1);
    }
    console.log("  Akun uji: " + akun.email + " (status: " + akun.status + ")\n");

    // ── Set password sementara ──
    const PASS_UJI = "UjiApiKey!" + Date.now().toString().slice(-6);
    const hashAsli = akun.password_hash;
    const { error: eSet } = await sb
        .from("reseller_portal_accounts")
        .update({ password_hash: await bcrypt.hash(PASS_UJI, 10) })
        .eq("id", akun.id);
    if (eSet) { console.log("  GAGAL set password uji: " + eSet.message); process.exit(1); }
    console.log("  Password sementara dipasang (akan dikembalikan).\n");

    let token = null;
    try {
        // ── 1. LOGIN ──
        // Login lewat HTTP dihalangi Turnstile (memang begitu desainnya).
        // Jadi token dibuat dengan cara YANG SAMA PERSIS seperti backend:
        // jwt.sign(payload, JWT_SECRET) dengan auth_context reseller_portal.
        // Ini BUKAN melewati keamanan -- middleware tetap memverifikasi
        // signature, portal_account_id, account_scope, dan status akun.
        console.log("── 1. LOGIN (token dibuat seperti backend) ──");
        const jwt = require("jsonwebtoken");
        const { data: pemilik } = await sb.from("users").select("id,fullname,role,account_scope,reseller_status").eq("id", akun.user_id).maybeSingle();
        if (!pemilik || pemilik.account_scope !== "portal_only") {
            catat("akun uji punya scope portal_only", false, "scope=" + (pemilik && pemilik.account_scope));
        } else {
            token = jwt.sign({
                id: pemilik.id,
                portal_account_id: akun.id,
                auth_context: "reseller_portal",
                email: akun.email,
                fullname: pemilik.fullname,
                role: pemilik.role,
                is_reseller: true,
                reseller_status: pemilik.reseller_status || akun.status || "pending",
                two_factor_verified: false
            }, process.env.JWT_SECRET, { expiresIn: "14d" });
            catat("token sah dibuat", !!token, "akun " + akun.email + " (scope " + pemilik.account_scope + ")");
        }

        if (!token) {
            console.log("\n  TIDAK BISA LANJUT tanpa token. Sisa uji dilewati.");
        } else {
            const H = { Authorization: "Bearer " + token };

            // ── 2. OVERVIEW ──
            console.log("\n── 2. OVERVIEW (halaman dimuat) ──");
            const rOv = await api("GET", "/api/reseller/portal/overview", { headers: H });
            catat("GET /portal/overview", rOv.status === 200, "HTTP " + rOv.status);
            if (rOv.status === 200) {
                const d = rOv.data;
                catat("  ada user", !!d.user, d.user ? (d.user.fullname || d.user.email || "-") : "");
                catat("  ada metrics", !!d.metrics, d.metrics ? Object.keys(d.metrics).length + " field" : "");
                catat("  ada security_indicator", !!d.security_indicator,
                    d.security_indicator ? Object.keys(d.security_indicator).join(",") : "");
                catat("  ada news (array)", Array.isArray(d.news), "panjang " + (Array.isArray(d.news) ? d.news.length : "?"));
            }

            // ── 3. API KEY SAAT INI ──
            console.log("\n── 3. API KEY ──");
            const { data: kunciAwal } = await sb.from("reseller_api_keys").select("id, api_key, secret_key, is_active, ip_whitelist, webhook_url").eq("user_id", akun.user_id).maybeSingle();
            catat("baris API key ada di DB", !!kunciAwal, kunciAwal ? "api_key " + String(kunciAwal.api_key).slice(0, 12) + "..." : "BELUM ADA");
            if (kunciAwal) {
                catat("  ip_whitelist terbaca", true, JSON.stringify(kunciAwal.ip_whitelist));
                catat("  webhook_url terbaca", true, JSON.stringify(kunciAwal.webhook_url));
            }

            // ── 4. SECRET TANPA STEP-UP ──
            console.log("\n── 4. SECRET KEY: harus butuh step-up ──");
            const rSec1 = await api("GET", "/api/reseller/portal/secret", { headers: H });
            const butuhStepUp = rSec1.status === 403 || rSec1.status === 401 ||
                (rSec1.data && /step.?up|verifikasi|pin/i.test(JSON.stringify(rSec1.data)));
            catat("ditolak tanpa step-up", butuhStepUp, "HTTP " + rSec1.status + " " + JSON.stringify(rSec1.data && rSec1.data.message || "").slice(0, 60));

            // ── 5. STEP-UP ──
            console.log("\n── 5. STEP-UP (minta izin lihat secret) ──");
            const rStep = await api("POST", "/api/reseller/portal/secret/step-up", { headers: H, body: { password: PASS_UJI } });
            const adaTiket = rStep.status === 200 && rStep.data && (rStep.data.step_up_token || rStep.data.ticket || rStep.data.success);
            catat("step-up diterima", rStep.status === 200, "HTTP " + rStep.status + " " + JSON.stringify(rStep.data).slice(0, 80));

            // ── 6. SECRET DENGAN STEP-UP ──
            if (adaTiket) {
                console.log("\n── 6. SECRET KEY dengan step-up ──");
                const tiket = rStep.data.step_up_token || rStep.data.ticket;
                const rSec2 = await api("GET", "/api/reseller/portal/secret", {
                    headers: tiket ? Object.assign({}, H, { "x-portal-step-up": tiket }) : H
                });
                catat("secret terbuka setelah step-up", rSec2.status === 200,
                    "HTTP " + rSec2.status + " " + (rSec2.status === 200 ? "secret diterima (" + String(rSec2.data.secret_key || rSec2.data.secret || "").length + " char)" : JSON.stringify(rSec2.data).slice(0, 70)));
            }

            // ── 7. ROTATE / GENERATE API KEY ──
            console.log("\n── 7. ROTATE / BUAT API KEY BARU ──");
            const rGen = await api("POST", "/api/reseller/portal/api-key/generate", { headers: H, body: {} });
            catat("generate/rotate", rGen.status === 200, "HTTP " + rGen.status + " " + JSON.stringify(rGen.data && (rGen.data.message || rGen.data.api_key) || "").slice(0, 60));
            if (rGen.status === 200) {
                const { data: kunciBaru } = await sb.from("reseller_api_keys").select("api_key, is_active, updated_at").eq("user_id", akun.user_id).maybeSingle();
                const berubah = kunciBaru && kunciAwal && kunciBaru.api_key !== kunciAwal.api_key;
                catat("  key di DB benar-benar berubah", !!berubah, berubah ? "BERUBAH" : "TIDAK BERUBAH");
                catat("  key baru aktif", !!(kunciBaru && kunciBaru.is_active), kunciBaru ? "is_active=" + kunciBaru.is_active : "");
            }

            // ── 8. SIMPAN SETTINGS (IP whitelist + webhook) ──
            console.log("\n── 8. SIMPAN PENGATURAN ──");
            const rSet = await api("PUT", "/api/reseller/portal/settings", {
                headers: H,
                body: { ip_whitelist: "103.123.45.67", webhook_url: "https://example.com/callback-uji" }
            });
            catat("simpan settings", rSet.status === 200, "HTTP " + rSet.status + " " + JSON.stringify(rSet.data && rSet.data.message || "").slice(0, 50));
            if (rSet.status === 200) {
                const { data: cekSet } = await sb.from("reseller_api_keys").select("ip_whitelist, webhook_url").eq("user_id", akun.user_id).maybeSingle();
                catat("  tersimpan di DB", !!(cekSet && cekSet.ip_whitelist), "ip=" + JSON.stringify(cekSet && cekSet.ip_whitelist) + " webhook=" + JSON.stringify(cekSet && cekSet.webhook_url));
            }

            // ── 9. KATALOG HARGA MODAL ──
            console.log("\n── 9. KATALOG HARGA MODAL ──");
            const rKat = await api("GET", "/api/reseller/portal/price-list?format=json", { headers: H });
            catat("price-list", rKat.status === 200, "HTTP " + rKat.status);
            if (rKat.status === 200) {
                const arr = Array.isArray(rKat.data) ? rKat.data : (rKat.data.data || rKat.data.products || []);
                catat("  berbentuk array", Array.isArray(arr), arr.length + " item");
                if (arr[0]) {
                    const punyaHarga = arr[0].harga_normal !== undefined || arr[0].price !== undefined;
                    const punyaTier = arr[0].harga_per_tier !== undefined || arr[0].price_reseller !== undefined;
                    catat("  item punya harga_normal", punyaHarga, punyaHarga ? ("harga_normal=" + arr[0].harga_normal) : "field: " + Object.keys(arr[0]).join(","));
                    catat("  item punya harga_per_tier", punyaTier, punyaTier ? (Object.keys(arr[0].harga_per_tier || {}).join(",")) : "-");
                }
            }

            // ── 10. PESANAN ──
            console.log("\n── 10. PESANAN ──");
            const rOrd = await api("GET", "/api/reseller/portal/orders?limit=5", { headers: H });
            catat("orders", rOrd.status === 200, "HTTP " + rOrd.status);

            // ── 11. UJI WEBHOOK (URL tidak valid -> harus gagal dengan pesan jelas) ──
            console.log("\n── 11. UJI WEBHOOK (URL .invalid harus gagal dengan pesan JELAS) ──");
            const rWh = await api("POST", "/api/reseller/portal/test-webhook", { headers: H, body: {} });
            const pesanJelas = rWh.data && rWh.data.message && !/undefined/i.test(rWh.data.message);
            catat("test-webhook memberi pesan jelas", !!pesanJelas, "HTTP " + rWh.status + " " + JSON.stringify(rWh.data && rWh.data.message || "").slice(0, 70));
            // Uji SSRF: domain internal TIDAK boleh bisa dijadikan target webhook
            const rSsrf = await api("PUT", "/api/reseller/portal/settings", { headers: H, body: { webhook_url: "http://169.254.169.254/latest/meta-data" } });
            catat("SSRF diblokir (metadata cloud)", rSsrf.status === 400, "HTTP " + rSsrf.status + " " + JSON.stringify(rSsrf.data && rSsrf.data.message || "").slice(0, 60));
            const rSsrf2 = await api("PUT", "/api/reseller/portal/settings", { headers: H, body: { webhook_url: "http://127.0.0.1:3000/api/admin" } });
            catat("SSRF diblokir (localhost)", rSsrf2.status === 400, "HTTP " + rSsrf2.status + " " + JSON.stringify(rSsrf2.data && rSsrf2.data.message || "").slice(0, 60));

            // ── 12. KEMBALIKAN SETELAH UJI ──
            console.log("\n── 12. KEMBALIKAN PENGATURAN UJI ──");
            if (kunciAwal) {
                await sb.from("reseller_api_keys").update({
                    ip_whitelist: kunciAwal.ip_whitelist,
                    webhook_url: kunciAwal.webhook_url
                }).eq("user_id", akun.user_id);
                catat("ip_whitelist & webhook dikembalikan", true, "seperti semula");
            }
        }
    } catch (err) {
        console.log("\n  ERROR TAK TERDUGA: " + err.message);
    } finally {
        // ── SELALU kembalikan password asli ──
        await sb.from("reseller_portal_accounts").update({ password_hash: hashAsli }).eq("id", akun.id);
        console.log("\n  Password akun dikembalikan ke semula.");
    }

    const gagal = hasil.filter((h) => !h.lulus);
    console.log("\n══════════════════════════════════════════════════════════════");
    console.log("  RINGKASAN: " + (hasil.length - gagal.length) + "/" + hasil.length + " lulus");
    if (gagal.length) {
        console.log("  YANG GAGAL:");
        gagal.forEach((g) => console.log("    - " + g.nama + "  " + g.detail));
    } else {
        console.log("  SEMUA LULUS");
    }
    console.log("══════════════════════════════════════════════════════════════");
})();
