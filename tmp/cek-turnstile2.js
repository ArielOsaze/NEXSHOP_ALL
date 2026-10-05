"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1000 });
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await p.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 2000));
    await p.evaluate(() => {
        const isi = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        isi("regEmail", "b@gmail.com"); isi("regPassword", "rahasia123"); isi("regPassword2", "rahasia123");
        isi("regFullname", "Budi"); isi("regWhatsapp", "081234567890"); isi("regNik", "3374110602050001");
        document.querySelector(".channel-card")?.click();
        document.getElementById("btnLanjutStep2").click();
    });
    await new Promise((r) => setTimeout(r, 4000));

    const t = await p.evaluate(() => {
        const hasil = [];
        document.querySelectorAll(".auth-turnstile").forEach((w) => {
            const iframe = w.querySelector("iframe");
            hasil.push({
                id: w.id,
                tersembunyi: w.hidden,
                adaIframe: !!iframe,
                src: iframe ? iframe.src.slice(0, 120) : null,
                tema: iframe ? (iframe.src.match(/theme=([a-z]+)/) || [])[1] : null,
                ukuran: iframe ? `${Math.round(iframe.getBoundingClientRect().width)}x${Math.round(iframe.getBoundingClientRect().height)}` : null
            });
        });
        return { wadah: hasil, turnstileAda: typeof window.turnstile !== "undefined" };
    });
    console.log("  pustaka turnstile termuat:", t.turnstileAda);
    for (const w of t.wadah) {
        console.log(`  #${w.id}`);
        console.log(`     tersembunyi=${w.tersembunyi} iframe=${w.adaIframe} tema=${w.tema} ukuran=${w.ukuran}`);
        if (w.src) console.log(`     src: ${w.src}`);
    }
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
