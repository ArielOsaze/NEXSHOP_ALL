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
    await new Promise((r) => setTimeout(r, 1800));

    const a = await p.evaluate(() => {
        const e = document.getElementById("channelError");
        return { ada: !!e, tersembunyi: e ? e.hidden : null, teks: e ? e.textContent : null,
                 tampil: e ? getComputedStyle(e).display : null };
    });
    console.log("  SEBELUM memilih apa pun:");
    console.log("    channelError ada=" + a.ada + " hidden=" + a.tersembunyi + " display=" + a.tampil);

    const b2 = await p.evaluate(() => {
        document.querySelector(".channel-card").click();
        const e = document.getElementById("channelError");
        return { tersembunyi: e ? e.hidden : null, display: e ? getComputedStyle(e).display : null,
                 nilaiSelect: document.getElementById("regChannel").value,
                 kartuAktif: document.querySelectorAll(".channel-card.is-aktif").length };
    });
    console.log("  SETELAH memilih kartu:");
    console.log("    channelError hidden=" + b2.tersembunyi + " display=" + b2.display);
    console.log("    nilai select=" + b2.nilaiSelect + "  kartu aktif=" + b2.kartuAktif);
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
