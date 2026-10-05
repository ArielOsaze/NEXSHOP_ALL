"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await p.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 1800));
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
    await new Promise((r) => setTimeout(r, 800));
    const f = await p.$("#formResellerRegister");
    if (f) await f.screenshot({ path: path.join(__dirname, "akhir-form.png") });
    console.log("tersimpan: akhir-form.png");

    // ukur warna aksen & pastikan cyan
    const w = await p.evaluate(() => {
        const kartu = document.querySelector(".channel-card.is-aktif");
        const step = document.querySelector(".reg-step.is-active");
        const tombol = document.querySelector("#btnLanjutStep2");
        const toggle = document.querySelector(".pw-toggle");
        const s = (e) => e ? getComputedStyle(e) : null;
        return {
            kartuBorder: s(kartu)?.borderColor,
            stepBorder: s(step)?.borderColor,
            tombolBg: s(tombol)?.backgroundImage?.slice(0, 60) || s(tombol)?.backgroundColor,
            toggleTeks: toggle?.querySelector(".pw-toggle-teks")?.textContent,
            toggleWarna: s(toggle)?.color,
            jumlahSvgIkon: document.querySelectorAll("#formResellerRegister svg").length,
            sisaFontAwesome: document.querySelectorAll("#formResellerRegister i.fa-solid, #formResellerRegister i.fas").length
        };
    });
    console.log("\n  warna & ikon:");
    console.log("    kartu terpilih :", w.kartuBorder);
    console.log("    langkah aktif  :", w.stepBorder);
    console.log("    tombol utama   :", w.tombolBg);
    console.log("    toggle teks    :", w.toggleTeks, "| warna:", w.toggleWarna);
    console.log("    ikon SVG       :", w.jumlahSvgIkon);
    console.log("    sisa FontAwesome:", w.sisaFontAwesome);
    const cyan = /34, 211, 238/.test(w.kartuBorder) && /34, 211, 238/.test(w.stepBorder);
    console.log(`\n  -> aksen ${cyan ? "CYAN (benar)" : "BUKAN cyan"}`);
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
