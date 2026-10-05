/**
 * Reproduksi: pendaftaran STUCK setelah Turnstile berhasil.
 *
 * Keluhan: "cuma stuck di pendaftaran padahal turnstile udah berhasil".
 * Jadi captcha lolos, tapi setelah menekan Kirim, tidak terjadi apa-apa.
 *
 * Uji ini menelusuri SELURUH jalur: klik tab daftar -> isi langkah 1 ->
 * lanjut -> langkah 2 -> cek tombol kirim & handler-nya.
 * Setiap langkah dicatat, termasuk error yang muncul.
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new", args: ["--no-sandbox"]
    });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1200 });

    const log = [];
    p.on("console", (m) => { if (m.type() === "error") log.push("CONSOLE: " + m.text().slice(0, 160)); });
    p.on("pageerror", (e) => log.push("PAGEERROR: " + e.message.slice(0, 200)));
    p.on("requestfailed", (r) => log.push("GAGAL: " + r.url().slice(-50) + " " + (r.failure()?.errorText || "")));

    await p.goto("https://nexshop.cloud/portal-reseller.html", { waitUntil: "networkidle2", timeout: 60000 });
    await p.waitForFunction(() => typeof window.prTampil === "function", { timeout: 20000 });
    await new Promise((r) => setTimeout(r, 1500));

    const langkah = {};

    // 1. Buka tab daftar
    await p.click("#tabBtnRegister");
    await new Promise((r) => setTimeout(r, 900));
    langkah.paneDaftar = await p.evaluate(() => {
        const e = document.getElementById("authPaneRegister");
        return e ? e.offsetParent !== null : null;
    });

    // 2. Isi langkah 1
    await p.evaluate(() => {
        const isi = (id, v) => { const e = document.getElementById(id); if (e) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); } };
        isi("regEmail", "codybudy1+" + Date.now() + "@gmail.com");
        isi("regPassword", "UjiKyc12345!");
        isi("regPassword2", "UjiKyc12345!");
        isi("regFullname", "Cody Budy");
        isi("regWhatsapp", "081234567890");
        isi("regNik", "1234567890123456");
        isi("regStoreName", "Toko Cody");
        // pilih cara jual
        const k = document.querySelector(".channel-card");
        if (k) k.click();
    });
    await new Promise((r) => setTimeout(r, 600));

    // 3. Klik Lanjut
    await p.evaluate(() => { const t = document.getElementById("btnLanjutStep2"); if (t) t.click(); });
    await new Promise((r) => setTimeout(r, 1200));

    langkah.setelahLanjut = await p.evaluate(() => ({
        step1Tampil: (() => { const e = document.getElementById("regStep1"); return e ? !e.hidden : null; })(),
        step2Tampil: (() => { const e = document.getElementById("regStep2"); return e ? !e.hidden : null; })(),
        errorStep1: [...document.querySelectorAll("#regStep1 .reg-error-inline")].map((e) => e.textContent.trim()).filter(Boolean),
        errorUmum: (document.getElementById("regErrorMsg") || {}).textContent || ""
    }));

    // 4. Cek isi langkah 2: kamera KTP & tombol kirim
    langkah.langkah2 = await p.evaluate(() => {
        const btn = document.getElementById("btnKirimPendaftaran") || document.querySelector("#regStep2 button[type=submit]") || document.querySelector("#formResellerRegister button[type=submit]");
        const ktpPanel = document.getElementById("ktpIdlePanel");
        const facePanel = document.getElementById("faceIdlePanel") || document.querySelector(".face-panel");
        return {
            tombolKirimAda: !!btn,
            tombolKirimId: btn ? (btn.id || "(tanpa id)") : null,
            tombolKirimTeks: btn ? btn.textContent.trim().slice(0, 40) : null,
            tombolKirimDisabled: btn ? btn.disabled : null,
            panelKtpAda: !!ktpPanel,
            panelKtpTampil: ktpPanel ? ktpPanel.offsetParent !== null : null,
            panelWajahAda: !!facePanel,
            tombolMulaiWajah: !!document.querySelector("[data-csp-onclick*=aceScan], #btnMulaiWajah, #btnStartFace"),
            semuaTombolLangkah2: [...document.querySelectorAll("#regStep2 button")].map((e) => ({
                id: e.id || "", teks: e.textContent.trim().slice(0, 30), disabled: e.disabled
            }))
        };
    });

    // 5. Coba klik tombol kirim apa adanya (harusnya ditolak karena belum KTP+wajah)
    langkah.klikKirim = await p.evaluate(() => {
        const btn = document.getElementById("btnKirimPendaftaran") || document.querySelector("#formResellerRegister button[type=submit]");
        if (!btn) return "tombol tidak ada";
        btn.click();
        return "diklik";
    });
    await new Promise((r) => setTimeout(r, 1500));
    langkah.setelahKlikKirim = await p.evaluate(() => ({
        pesanError: (document.getElementById("regErrorMsg") || {}).textContent || "",
        errorInline: [...document.querySelectorAll("#regStep2 .reg-error-inline, #regStep2 [role=alert]")].map((e) => e.textContent.trim()).filter(Boolean),
        masihDiLangkah2: (() => { const e = document.getElementById("regStep2"); return e ? !e.hidden : null; })(),
        tombolDisabled: (() => { const b = document.getElementById("btnKirimPendaftaran"); return b ? b.disabled : null; })()
    }));

    console.log(JSON.stringify(langkah, null, 2));
    console.log("\n  ── ERROR ──");
    log.slice(0, 12).forEach((l) => console.log("   " + l));
    if (!log.length) console.log("   (tidak ada)");

    await p.screenshot({ path: "tmp/repro-daftar.png", fullPage: false });
    await b.close();
})();
