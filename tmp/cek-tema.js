"use strict";
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
(async () => {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 90000 });
    const t = await p.evaluate(() => ({
        kelasHtml: document.documentElement.className || "(kosong)",
        adaDark: document.documentElement.classList.contains("dark"),
        dataTheme: document.documentElement.getAttribute("data-theme") || "(tidak ada)",
        localStorage: localStorage.getItem("theme") || localStorage.getItem("nexshop-theme") || "(tidak ada)"
    }));
    console.log("  kelas <html>  :", t.kelasHtml);
    console.log("  ada kelas dark:", t.adaDark);
    console.log("  data-theme    :", t.dataTheme);
    console.log("  tema tersimpan:", t.localStorage);
    await b.close();
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
