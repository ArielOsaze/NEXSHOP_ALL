/**
 * UJI DENGAN CACHE PANAS — meniru browser pengguna nyata.
 *
 * Semua pengujian sebelumnya SELALU LOLOS karena browser headless memulai
 * sesi dengan cache kosong. Itu tidak menangkap bug "browser memakai berkas
 * lama". Di sini profil browser DIPAKAI ULANG, jadi cache benar-benar panas
 * seperti di perangkat pengguna.
 */
"use strict";
const path = require("path");
const fs = require("fs");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const PROFIL = path.join(__dirname, "profil-cache-uji");

(async () => {
    // PENTING: profil yang sama dipakai dua kali supaya cache benar-benar panas
    const jalankan = async (label) => {
        const b = await puppeteer.launch({
            executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
            headless: "new",
            userDataDir: PROFIL,
            args: ["--no-sandbox", "--disable-dev-shm-usage"]
        });
        const p = await b.newPage();
        await p.setViewport({ width: 393, height: 851, isMobile: true, hasTouch: true });

        // Muat halaman PERTAMA kali (mengisi cache)
        await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
        await new Promise((r) => setTimeout(r, 1500));

        // Kunjungan kedua — inilah yang dialami pengguna yang sudah pernah buka
        await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
        await p.evaluate(() => {
            [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
            const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
            if (d) d.click();
        });
        await new Promise((r) => setTimeout(r, 1800));

        // Apakah berkas yang BENAR-BENAR dipakai browser punya handler baru?
        const berkas = await p.evaluate(async () => {
            const src = [...document.querySelectorAll("script[src]")].map((s) => s.src)
                .find((s) => /csp-legacy-handlers/.test(s));
            if (!src) return { ada: false };
            const t = await fetch(src, { cache: "force-cache" }).then((r) => r.text());
            return {
                ada: true,
                url: src,
                punyaLanjut: /"hlanjutStep2"/.test(t),
                punyaToggle: /"htogglePassword"/.test(t),
                punyaChannel: /"hpilihChannel"/.test(t),
                ukuran: t.length
            };
        });

        // Apakah tombol benar-benar bekerja?
        const tombol = await p.evaluate(() => ({
            handlerAda: typeof window.hlanjutStep2 === "function",
            toggleAda: typeof window.htogglePassword === "function",
            channelAda: typeof window.hpilihChannel === "function"
        }));

        console.log(`\n  [${label}]`);
        console.log(`    berkas dipakai : ${berkas.ada ? berkas.url.split("?")[1] || "(tanpa versi)" : "TIDAK ADA"} (${berkas.ukuran || 0} byte)`);
        console.log(`    isi berkas     : lanjut=${berkas.punyaLanjut} toggle=${berkas.punyaToggle} channel=${berkas.punyaChannel}`);
        console.log(`    handler hidup  : lanjut=${tombol.handlerAda} toggle=${tombol.toggleAda} channel=${tombol.channelAda}`);

        // Uji klik sungguhan
        await p.evaluate(() => {
            const isi = (id, v) => { const el = document.getElementById(id); if (el) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } };
            isi("regEmail", "a@b.com"); isi("regPassword", "rahasia123"); isi("regPassword2", "rahasia123");
            isi("regFullname", "Budi"); isi("regWhatsapp", "081234567890"); isi("regNik", "3374110602050001");
            document.querySelector(".channel-card")?.click();
        });
        await new Promise((r) => setTimeout(r, 500));
        const t = await p.$("#btnLanjutStep2");
        const k = await t.boundingBox();
        await p.evaluate((y) => window.scrollTo(0, y - 300), k.y);
        await new Promise((r) => setTimeout(r, 400));
        await (await p.$("#btnLanjutStep2")).click();
        await new Promise((r) => setTimeout(r, 1200));
        const hasil = await p.evaluate(() => ({
            pindah: !document.getElementById("regStep2")?.hidden,
            // show password
            tipeSebelum: document.getElementById("regPassword").type
        }));
        await p.evaluate(() => document.querySelector('.pw-toggle[data-pw="regPassword"]')?.click());
        const tipe = await p.evaluate(() => document.getElementById("regPassword").type);

        console.log(`    KLIK Lanjut    : ${hasil.pindah ? "PINDAH (benar)" : "TIDAK PINDAH (bug)"}`);
        console.log(`    show password  : ${tipe === "text" ? "BERFUNGSI" : "TIDAK BERFUNGSI"}`);

        await b.close();
        return { berkas, tombol, hasil, tipe };
    };

    // Bersihkan profil supaya uji pertama benar-benar dari nol
    fs.rmSync(PROFIL, { recursive: true, force: true });
    const r1 = await jalankan("kunjungan 1 - cache kosong");
    const r2 = await jalankan("kunjungan 2 - CACHE PANAS (seperti browser pengguna)");

    const ok = r2.tombol.handlerAda && r2.hasil.pindah && r2.tipe === "text";
    console.log(`\n=== ${ok ? "LULUS" : "GAGAL"} — dengan cache panas: Lanjut ${r2.hasil.pindah ? "jalan" : "MATI"}, show password ${r2.tipe === "text" ? "jalan" : "MATI"} ===`);
    process.exitCode = ok ? 0 : 1;
})().catch((e) => { console.error("Uji gagal:", e.message); process.exitCode = 1; });
