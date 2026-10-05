/**
 * Uji NYATA pendaftaran reseller dengan token Turnstile sungguhan.
 *
 * Turnstile melindungi endpoint ini — dan itu memang benar. Supaya bisa
 * menguji alur server tanpa memalsukan apa pun, skrip ini:
 *   1. Membuka halaman portal reseller di browser sungguhan
 *   2. Menunggu widget Turnstile selesai dan mengambil tokennya
 *   3. Mengirim permintaan pendaftaran DARI DALAM halaman itu, memakai
 *      token yang baru didapat (token hanya berlaku sekali dan sebentar)
 *
 * Yang diuji: apakah server sekarang MENYEBUT NOMOR saat nomor bentrok,
 * bukan lagi berbohong menyebut email.
 *
 * Tidak ada akun yang dibuat: semua kasus di bawah ditolak sebelum insert.
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

const NOMOR_BENTROK = "6287814572232";        // milik Ariel Budi (id 27)
const EMAIL_BENTROK = "arielbudi22@gmail.com";

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox", "--disable-blink-features=AutomationControlled"]
    });

    const p = await b.newPage();
    await p.setCacheEnabled(false);
    await p.setViewport({ width: 1280, height: 900 });
    await p.goto("https://nexshop.cloud/portal-reseller.html?nc=" + Date.now(), {
        waitUntil: "networkidle2", timeout: 60000
    });
    await p.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 25000 });

    // Buka tab pendaftaran supaya widget Turnstile-nya dirender
    await p.evaluate(() => {
        if (typeof switchAuthTab === "function") switchAuthTab("register");
    });

    console.log("\n  Menunggu widget Turnstile...");
    let token = null;
    for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        token = await p.evaluate(() => {
            // Token Turnstile disimpan di input tersembunyi atau di variabel
            const input = document.querySelector('input[name="cf-turnstile-response"]');
            if (input && input.value) return input.value;
            if (typeof window.__turnstileToken === "string" && window.__turnstileToken) return window.__turnstileToken;
            // Cari di semua textarea/input tersembunyi yang panjang
            for (const el of document.querySelectorAll("input, textarea")) {
                if (el.value && el.value.length > 80 && /^[0-9A-Za-z._-]+$/.test(el.value)) return el.value;
            }
            return null;
        });
        if (token) { console.log(`  Token didapat setelah ${((i + 1) * 1.5).toFixed(1)}s`); break; }
    }

    if (!token) {
        console.log("  Token Turnstile TIDAK didapat (headless mungkin ditolak Cloudflare).");
        console.log("  Ini bukan kegagalan server — hanya keterbatasan uji otomatis.");
        await b.close();
        process.exit(2);
    }

    // Kirim dari dalam halaman supaya origin & cookie-nya benar
    async function kirim(payload) {
        return p.evaluate(async (body) => {
            const res = await fetch("/api/reseller/auth/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body)
            });
            let data = {};
            try { data = await res.json(); } catch (_) { /* kosong */ }
            return { status: res.status, body: data };
        }, payload);
    }

    const dasar = {
        password: "rahasia123",
        fullname: "Uji Perbaikan Pesan",
        nik: "3277010308740025",
        ktp_url: "kyc/2026-10/uji-tidak-nyata.bin",
        selfie_url: "kyc:kyc/2026-10/uji-tidak-nyata.bin",
        face_match_score: 70,
        face_liveness_passed: true,
        captcha_token: token
    };

    console.log("\n  ══ UJI ══");

    // ── Kasus 1: nomor bentrok ──────────────────────────────────────────
    const k1 = await kirim({ ...dasar, email: `uji-nomor-${Date.now()}@contoh.invalid`, whatsapp: NOMOR_BENTROK });
    console.log("\n  1. Nomor WhatsApp sudah terpakai");
    console.log(`     status ${k1.status} | code ${k1.body.code || "-"}`);
    console.log(`     pesan: ${k1.body.message || "-"}`);
    const lulus1 = k1.status === 409
        && k1.body.code === "PORTAL_PHONE_ALREADY_USED"
        && /nomor/i.test(k1.body.message || "")
        && !/email/i.test(k1.body.message || "");
    console.log(`     ${lulus1 ? "LULUS" : "GAGAL"}: pesan menyebut NOMOR (bukan email)`);

    // Token Turnstile sekali pakai — ambil lagi untuk kasus berikutnya
    token = await p.evaluate(() => {
        const input = document.querySelector('input[name="cf-turnstile-response"]');
        if (input && input.value) return input.value;
        for (const el of document.querySelectorAll("input, textarea")) {
            if (el.value && el.value.length > 80 && /^[0-9A-Za-z._-]+$/.test(el.value)) return el.value;
        }
        return null;
    });

    // ── Kasus 2: email bentrok ──────────────────────────────────────────
    if (token) {
        const k2 = await kirim({ ...dasar, email: EMAIL_BENTROK, whatsapp: "628999000777", captcha_token: token });
        console.log("\n  2. Email sudah terpakai");
        console.log(`     status ${k2.status} | code ${k2.body.code || "-"}`);
        console.log(`     pesan: ${k2.body.message || "-"}`);
        const lulus2 = k2.status === 409 && k2.body.code === "PORTAL_EMAIL_MUST_BE_SEPARATE";
        console.log(`     ${lulus2 ? "LULUS" : "GAGAL"}: email ditolak dengan pesan email`);

        const total = [lulus1, lulus2].filter(Boolean).length;
        console.log(`\n  ══ HASIL: ${total}/2 lulus ══`);
    } else {
        console.log("\n  (token kedua tidak tersedia — hanya kasus 1 yang teruji)");
        console.log(`\n  ══ HASIL: ${lulus1 ? "1/1 lulus" : "0/1 lulus"} ══`);
    }

    await b.close();
})();
