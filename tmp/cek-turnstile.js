"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 3000));

    const t = await p.evaluate(() => {
        const wadah = document.getElementById("resellerRegisterTurnstile");
        const iframe = wadah ? wadah.querySelector("iframe") : null;
        return {
            wadahAda: !!wadah,
            wadahTersembunyi: wadah ? wadah.hidden : null,
            iframeAda: !!iframe,
            iframeSrc: iframe ? iframe.src.slice(0, 90) : null,
            // apakah parameter theme ada di URL iframe?
            temaDiUrl: iframe ? (iframe.src.match(/theme=([a-z]+)/) || [])[1] : null,
            kelasDarkSaatIni: document.documentElement.classList.contains("dark"),
            // apakah widget benar-benar ter-render?
            tinggiIframe: iframe ? iframe.getBoundingClientRect().height : 0,
            lebarIframe: iframe ? iframe.getBoundingClientRect().width : 0
        };
    });
    console.log(JSON.stringify(t, null, 2));
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
