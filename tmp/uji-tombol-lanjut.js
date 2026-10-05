/**
 * UJI TOMBOL LANJUT — apakah benar-benar bekerja sekarang?
 * Memakai klik SUNGGUHAN di posisi tombol, seperti yang dilakukan pengguna.
 */
"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
const hasil = [];
const catat = (n, l, d) => { hasil.push(l); console.log(`  ${l ? "LULUS" : "GAGAL"}  ${n}${d ? " — " + d : ""}`); };

(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.setViewport({ width: 393, height: 851, isMobile: true, hasTouch: true });
    const err = [], blokir = [];
    p.on("pageerror", (e) => err.push(e.message));
    p.on("console", (m) => { const t = m.text(); if (/violates|Refused/i.test(t)) blokir.push(t.slice(0, 110)); });

    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await p.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 1500));

    // 1. Apakah fungsi-fungsi blok inline ADA? (kalau diblokir, tidak akan ada)
    const fungsi = await p.evaluate(() => ({
        lanjut: typeof window.hlanjutStep2 === "function",
        kembali: typeof window.hkembaliStep1 === "function",
        togglePw: typeof window.htogglePassword === "function",
        pilihChannel: typeof window.hpilihChannel === "function",
        ktpCam: typeof window.hstartKtpCam === "function",
        face: typeof window.hstartFaceScan === "function"
    }));
    catat("fungsi blok inline terdefinisi (tidak diblokir CSP)",
        fungsi.lanjut && fungsi.kembali && fungsi.togglePw && fungsi.pilihChannel && fungsi.ktpCam,
        JSON.stringify(fungsi));

    // 2. Isi semua field seperti pengguna
    await p.evaluate(() => {
        const isi = (id, v) => { const el = document.getElementById(id); if (el) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } };
        isi("regEmail", "testuser@gmail.com");
        isi("regPassword", "rahasia123");
        isi("regPassword2", "rahasia123");
        isi("regFullname", "Budi Santoso");
        isi("regWhatsapp", "081234567890");
        isi("regNik", "3374110602050001");
        document.querySelector(".channel-card")?.click();
    });
    await new Promise((r) => setTimeout(r, 400));

    // 3. KLIK SUNGGUHAN di tombol
    const t = await p.$("#btnLanjutStep2");
    const kotak = await t.boundingBox();
    await p.evaluate((y) => window.scrollTo(0, y - 300), kotak.y);
    await new Promise((r) => setTimeout(r, 500));
    const t2 = await p.$("#btnLanjutStep2");
    await t2.click();
    await new Promise((r) => setTimeout(r, 1200));

    const sesudah = await p.evaluate(() => ({
        step2Tampil: !document.getElementById("regStep2")?.hidden,
        step1Tersembunyi: !!document.getElementById("regStep1")?.hidden,
        pesanError: (document.getElementById("regErrorMsg")?.textContent || "").trim()
    }));
    catat("KLIK tombol Lanjut -> pindah ke langkah verifikasi", sesudah.step2Tampil && sesudah.step1Tersembunyi,
        sesudah.pesanError ? "pesan: " + sesudah.pesanError : "");

    // 4. Uji show password
    const pw = await p.evaluate(() => {
        document.getElementById("regStep1").hidden = false;
        document.getElementById("regStep2").hidden = true;
        const tombol = document.querySelector('.pw-toggle[data-pw="regPassword"]');
        const input = document.getElementById("regPassword");
        const sebelum = input.type;
        tombol.click();
        const sesudah = input.type;
        tombol.click();
        return { sebelum, sesudah, kembali: input.type };
    });
    catat("tombol mata mengubah tipe password", pw.sebelum === "password" && pw.sesudah === "text" && pw.kembali === "password",
        `${pw.sebelum} -> ${pw.sesudah} -> ${pw.kembali}`);

    // 5. Uji kartu cara jual
    const channel = await p.evaluate(() => {
        const kartu = [...document.querySelectorAll(".channel-card")];
        kartu[2].click();
        return {
            jumlah: kartu.length,
            aktif: document.querySelectorAll(".channel-card.is-aktif").length,
            nilaiSelect: document.getElementById("regChannel").value,
            ariaBenar: kartu[2].getAttribute("aria-checked")
        };
    });
    catat("kartu cara jual bisa dipilih & tersimpan", channel.jumlah === 4 && channel.aktif === 1 && channel.ariaBenar === "true",
        `nilai: ${channel.nilaiSelect}`);

    // 6. Validasi: kosongkan NIK lalu klik lanjut -> harus muncul pesan
    const validasi = await p.evaluate(() => {
        document.getElementById("regStep2").hidden = true;
        document.getElementById("regStep1").hidden = false;
        const nik = document.getElementById("regNik");
        nik.value = "123";
        nik.dispatchEvent(new Event("input", { bubbles: true }));
        document.querySelector("[data-csp-onclick='hlanjutStep2']").click();
        return {
            step2MasihTersembunyi: !!document.getElementById("regStep2")?.hidden,
            pesanUmum: (document.getElementById("regErrorMsg")?.textContent || "").trim(),
            pesanField: [...document.querySelectorAll(".reg-error-inline")].filter((e) => !e.hidden).map((e) => e.textContent)
        };
    });
    catat("isian salah -> ditahan & pesannya jelas",
        validasi.step2MasihTersembunyi && validasi.pesanField.some((t) => /NIK/i.test(t)),
        validasi.pesanField[0] || validasi.pesanUmum);

    if (blokir.length) { console.log("\n  pelanggaran CSP tersisa: " + blokir.length); blokir.slice(0, 3).forEach((x) => console.log("    " + x)); }
    if (err.length) { console.log("  error halaman: " + err.slice(0, 2).join(" | ").slice(0, 160)); }

    await b.close();
    const lulus = hasil.filter(Boolean).length;
    console.log(`\n=== ${lulus}/${hasil.length} uji lulus ===`);
    process.exitCode = lulus === hasil.length ? 0 : 1;
})().catch((e) => { console.error("Uji gagal:", e.message); process.exitCode = 1; });
