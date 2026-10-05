/**
 * UJI FINAL — SEMUA PERMINTAAN USER, DI HP, DENGAN CACHE PANAS
 * ============================================================
 *
 * Daftar yang diminta:
 *   1. Lanjut ke verifikasi jalan (tidak stuck)
 *   2. Show password berfungsi
 *   3. Verifikasi password dua kali
 *   4. Popup/kartu pilih cara jual bukan dropdown basic
 *   5. Warna & font benar-benar berubah (bukan versi lama dari cache)
 *
 * Dijalankan dengan PROFIL BROWSER YANG DIPAKAI ULANG, supaya cache benar-
 * benar panas seperti di perangkat pengguna. Semua uji sebelumnya lolos
 * palsu karena selalu mulai dari cache kosong.
 */

"use strict";

const path = require("path");
const fs = require("fs");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const PROFIL = path.join(__dirname, "profil-final-" + Date.now());
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const hasil = [];
const catat = (nama, lulus, detail) => {
    hasil.push({ nama, lulus });
    console.log(`  ${lulus ? "LULUS" : "GAGAL"}  ${nama}${detail ? " — " + detail : ""}`);
};

async function buka() {
    const b = await puppeteer.launch({
        executablePath: CHROME, headless: "new", userDataDir: PROFIL,
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"]
    });
    const p = await b.newPage();
    await p.setViewport({ width: 393, height: 851, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    return { b, p };
}

async function keForm(p) {
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 1200));
    await p.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 1500));
}

(async () => {
    fs.rmSync(PROFIL, { recursive: true, force: true });

    // ---- Kunjungan 1: mengisi cache ----
    console.log("\n=== Kunjungan 1 (mengisi cache) ===");
    {
        const { b, p } = await buka();
        await keForm(p);
        await b.close();
    }

    // ---- Kunjungan 2: cache PANAS, seperti pengguna nyata ----
    console.log("\n=== Kunjungan 2 (CACHE PANAS — kondisi pengguna nyata) ===");
    const { b, p } = await buka();
    const err = [];
    p.on("pageerror", (e) => err.push(e.message));
    await keForm(p);

    // 1. Berkas yang benar-benar dipakai browser sudah versi baru?
    const berkas = await p.evaluate(async () => {
        const src = [...document.querySelectorAll("script[src]")].map((s) => s.src).find((s) => /csp-legacy-handlers/.test(s));
        const t = await fetch(src, { cache: "force-cache" }).then((r) => r.text());
        return { versi: src.split("?")[1], lanjut: /"hlanjutStep2"/.test(t), toggle: /"htogglePassword"/.test(t), channel: /"hpilihChannel"/.test(t) };
    });
    catat("browser memakai berkas JS versi baru (bukan cache lama)",
        berkas.lanjut && berkas.toggle && berkas.channel, berkas.versi);

    // 2. Handler hidup
    const h = await p.evaluate(() => ({
        lanjut: typeof window.hlanjutStep2 === "function",
        sakelar: !!document.querySelector(".pr-switch"),
        channel: typeof window.hpilihChannel === "function"
    }));
    catat("semua handler hidup (sakelar password + langkah + kartu)", h.lanjut && h.sakelar && h.channel, JSON.stringify(h));

    // 3. Isi semua field
    await p.evaluate(() => {
        const isi = (id, v) => { const el = document.getElementById(id); if (el) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } };
        isi("regEmail", "budi.santoso@gmail.com");
        isi("regPassword", "Rahasia123!");
        isi("regPassword2", "Rahasia123!");
        isi("regFullname", "Budi Santoso");
        isi("regWhatsapp", "081234567890");
        isi("regNik", "3374110602050001");
        document.querySelector(".channel-card")?.click();
    });
    await new Promise((r) => setTimeout(r, 600));

    // 4. KLIK SUNGGUHAN tombol Lanjut
    const t = await p.$("#btnLanjutStep2");
    const k = await t.boundingBox();
    await p.evaluate((y) => window.scrollTo(0, y - 250), k.y);
    await new Promise((r) => setTimeout(r, 500));
    await (await p.$("#btnLanjutStep2")).click();
    await new Promise((r) => setTimeout(r, 1500));
    const pindah = await p.evaluate(() => ({
        step2: !document.getElementById("regStep2")?.hidden,
        step1Tersembunyi: !!document.getElementById("regStep1")?.hidden
    }));
    catat("KLIK Lanjut -> masuk ke langkah verifikasi", pindah.step2 && pindah.step1Tersembunyi);

    // 5. Langkah 2 benar-benar berisi KTP + wajah
    const step2 = await p.evaluate(() => ({
        ktp: !!document.getElementById("ktpVideo"),
        bingkai: !!document.querySelector(".ktp-frame"),
        wajah: !!document.querySelector("[data-csp-onclick='hstartFaceScan']"),
        adaInputFile: !!document.querySelector('#formResellerRegister input[type="file"]')
    }));
    catat("langkah 2 berisi kamera KTP + verifikasi wajah", step2.ktp && step2.bingkai && step2.wajah);
    catat("KTP tetap wajib kamera (tidak ada input file)", !step2.adaInputFile);

    // 6. Show password — kembali ke langkah 1
    await p.evaluate(() => { document.getElementById("regStep1").hidden = false; document.getElementById("regStep2").hidden = true; });
    const pw = await p.evaluate(() => {
        const input = document.getElementById("regPassword");
        const sakelar = document.getElementById("sakelarPassword1");
        const a = input.type;
        sakelar.click();
        const c = input.type;
        sakelar.click();
        return { a, c, d: input.type, pressed: sakelar.getAttribute("aria-pressed") };
    });
    catat("sakelar password berfungsi (password -> text -> password)",
        pw.a === "password" && pw.c === "text" && pw.d === "password", `${pw.a} -> ${pw.c} -> ${pw.d}`);

    // 7. Konfirmasi password
    const konf = await p.evaluate(() => {
        const a = document.getElementById("regPassword");
        const b2 = document.getElementById("regPassword2");
        a.value = "rahasia123"; a.dispatchEvent(new Event("input", { bubbles: true }));
        b2.value = "beda456"; b2.dispatchEvent(new Event("input", { bubbles: true }));
        const hint = document.getElementById("pwMatchHint");
        const beda = hint.textContent;
        b2.value = "rahasia123"; b2.dispatchEvent(new Event("input", { bubbles: true }));
        return { saatBeda: beda, saatSama: hint.textContent };
    });
    catat("konfirmasi password memberi kabar saat beda & saat sama",
        /Belum sama/i.test(konf.saatBeda) && /sudah sama/i.test(konf.saatSama),
        `beda: "${konf.saatBeda}" | sama: "${konf.saatSama}"`);

    // 8. Kartu cara jual (bukan dropdown)
    const ch = await p.evaluate(() => {
        const kartu = [...document.querySelectorAll(".channel-card")];
        kartu[1].click();
        const svg = kartu[1].querySelector("svg");
        const select = document.getElementById("regChannel");
        const gayaKartu = getComputedStyle(kartu[1]);
        return {
            jumlah: kartu.length,
            adaSvg: !!svg,
            selectBerubah: select.value,
            warnaAksen: gayaKartu.borderColor
        };
    });
    catat("cara jual pakai kartu berikon SVG (bukan dropdown)",
        ch.jumlah === 4 && ch.adaSvg && /WhatsApp/.test(ch.selectBerubah),
        `${ch.jumlah} kartu, nilai terkirim: ${ch.selectBerubah}`);

    // 9. Warna & font benar-benar berubah
    //
    // PENTING: tunggu transisi selesai dulu. CSS memakai transition
    // 160ms; membaca warna langsung setelah klik menghasilkan nilai
    // ANTARA, dan uji melaporkan "warna tidak berubah" padahal sudah.
    await new Promise((r) => setTimeout(r, 800));
    const tampilan = await p.evaluate(() => {
        const kartuAktif = document.querySelector(".channel-card.is-aktif");
        const label = document.querySelector("#formResellerRegister .form-label");
        const step = document.querySelector(".reg-step.is-active");
        const s = (e) => e ? getComputedStyle(e) : null;
        return {
            warnaAksenKartu: s(kartuAktif)?.borderColor || "-",
            labelKapital: s(label)?.textTransform || "-",
            labelSpasi: s(label)?.letterSpacing || "-",
            warnaStep: s(step)?.backgroundColor || "-",
            fontForm: s(label)?.fontFamily?.split(",")[0] || "-"
        };
    });
    // Palet yang benar adalah cyan NexShop (34, 211, 238) — warna brand
    // yang sudah dipakai di seluruh situs. Ungu sudah dibuang seluruhnya.
    // Warna aksen yang benar: cyan NexShop. Di light mode dipakai #00c2e8
    // (warna merek) dan #0891b2 (versi gelap untuk teks) — keduanya cyan.
    // Yang dilarang adalah ungu, bukan nomor RGB tertentu.
    const aksen = tampilan.warnaAksenKartu || "";
    const cyan = /0, 194, 232|34, 211, 238|8, 145, 178/i.test(aksen);
    const ungu = /124, 108, 245|94, 106, 210|113, 112, 255|99, 102, 241/i.test(aksen);
    catat("warna aksen cyan NexShop, bukan ungu", cyan && !ungu, aksen);
    catat("label memakai huruf kapital kecil + jarak huruf",
        tampilan.labelKapital === "uppercase" && tampilan.labelSpasi !== "normal",
        `${tampilan.labelKapital}, jarak ${tampilan.labelSpasi}`);
    catat("font kustom benar-benar terpakai", /Jakarta|Sora/i.test(tampilan.fontForm), tampilan.fontForm);

    // 10. Tidak ada error halaman
    catat("tidak ada error JavaScript", err.length === 0, err.slice(0, 2).join(" | "));

    await p.screenshot({ path: path.join(__dirname, "final-hp.png"), fullPage: true });
    await b.close();

    const lulus = hasil.filter((x) => x.lulus).length;
    console.log(`\n${"=".repeat(72)}`);
    console.log(`  HASIL: ${lulus}/${hasil.length} uji lulus`);
    console.log("=".repeat(72));
    if (lulus !== hasil.length) {
        console.log("\n  Yang gagal:");
        hasil.filter((x) => !x.lulus).forEach((x) => console.log("   - " + x.nama));
    }
    process.exitCode = lulus === hasil.length ? 0 : 1;
})().catch((e) => { console.error("Uji gagal:", e.message); process.exitCode = 1; });
