
const puppeteer = require("puppeteer-core");
(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new", args: ["--no-sandbox", "--hide-scrollbars"]
    });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1200 });
    await p.goto("http://localhost:8899/portal-reseller.html", { waitUntil: "domcontentloaded", timeout: 30000 });
    await new Promise(r => setTimeout(r, 2500));

    // Buka bagian dashboard kalau ada
    await p.evaluate(() => {
        for (const el of document.querySelectorAll("button, a, [role='tab']")) {
            const t = (el.textContent || "").trim().toLowerCase();
            if (t.includes("dasbor") || t.includes("dashboard")) { el.click(); return; }
        }
    });
    await new Promise(r => setTimeout(r, 2500));

    const h = await p.evaluate("\n(async () => {\n    const tombol = [];\n    for (const el of document.querySelectorAll(\"button, .tv-btn-deposit-action, [class*='btn']\")) {\n        const r = el.getBoundingClientRect();\n        const g = getComputedStyle(el);\n        if (r.width < 80 || r.height < 24) continue;\n        if (g.display === \"none\" || g.visibility === \"hidden\") continue;\n        const t = (el.innerText || \"\").trim().replace(/\\s+/g, \" \").slice(0, 40);\n        if (!t) continue;\n        tombol.push({\n            teks: t,\n            kelas: String(el.className || \"\").slice(0, 44),\n            id: el.id || \"\",\n            x: r.left, y: r.top, w: r.width, h: r.height,\n            latarCSS: g.backgroundColor,\n            warnaCSS: g.color,\n            fillCSS: g.webkitTextFillColor\n        });\n    }\n    return { tombol: tombol.slice(0, 24), tinggi: document.documentElement.scrollHeight };\n})()\n");
    await p.screenshot({ path: "tmp/PIKSEL-dashboard.png", fullPage: false });
    console.log(JSON.stringify(h));
    await b.close();
})();
