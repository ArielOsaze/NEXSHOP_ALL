const puppeteer = require("puppeteer-core");
(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new", args: ["--no-sandbox", "--hide-scrollbars"]
    });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1000 });
    await p.goto("http://localhost:8899/portal-reseller.html", { waitUntil: "domcontentloaded", timeout: 30000 });
    await new Promise(r => setTimeout(r, 1800));

    const h = await p.evaluate(() => {
        // Cari span di dalam tombol submit
        const hasil = [];
        for (const span of document.querySelectorAll("button span, .tv-auth-primary span, #btnLoginSubmit span")) {
            const g = getComputedStyle(span);
            if (g.webkitTextFillColor === "rgb(255, 255, 255)") {
                // Kumpulkan SEMUA aturan yang cocok
                const cocok = [];
                for (const lembar of document.styleSheets) {
                    let aturan;
                    try { aturan = lembar.cssRules; } catch (e) { continue; }
                    if (!aturan) continue;
                    const telusuri = (daftar, media) => {
                        for (const r of daftar) {
                            if (r.type === 4 || r.cssRules) { // media
                                telusuri(r.cssRules || [], (media ? media + " / " : "") + (r.conditionText || r.media?.mediaText || ""));
                                continue;
                            }
                            if (!r.selectorText) continue;
                            try {
                                if (span.matches(r.selectorText)) {
                                    const fill = r.style.getPropertyValue("-webkit-text-fill-color");
                                    const warna = r.style.getPropertyValue("color");
                                    if (fill || warna) {
                                        cocok.push({
                                            berkas: (lembar.href || "").split("/").pop(),
                                            selector: r.selectorText.slice(0, 90),
                                            fill: fill || "-",
                                            warna: warna || "-",
                                            media: media || ""
                                        });
                                    }
                                }
                            } catch (e) {}
                        }
                    };
                    telusuri(aturan, "");
                }
                hasil.push({
                    teks: (span.textContent || "").trim().slice(0, 30),
                    kelas: String(span.className || ""),
                    induk: String(span.parentElement.className || "") + " #" + (span.parentElement.id || ""),
                    fill: g.webkitTextFillColor,
                    jumlahAturan: cocok.length,
                    aturan: cocok.slice(-6)
                });
            }
        }
        return hasil;
    });

    console.log(JSON.stringify(h, null, 2));
    await b.close();
})();
