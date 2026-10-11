
const puppeteer = require("puppeteer-core");
(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new", args: ["--no-sandbox", "--hide-scrollbars"]
    });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1000 });
    await p.goto("http://localhost:8899/portal-reseller.html", { waitUntil: "domcontentloaded", timeout: 30000 });
    await new Promise(r => setTimeout(r, 2000));

    const h = await p.evaluate("\n(async () => {\n    const hasil = { tombol: [] };\n\n    const ambil = (cari) => {\n        for (const el of document.querySelectorAll(\"button, a\")) {\n            const t = (el.textContent || \"\").trim().toLowerCase();\n            if (t.includes(cari)) {\n                const r = el.getBoundingClientRect();\n                if (r.width > 40 && r.height > 20) {\n                    return { teks: (el.textContent || \"\").trim(), x: r.left, y: r.top, w: r.width, h: r.height,\n                             warna: getComputedStyle(el).color,\n                             isi: getComputedStyle(el).webkitTextFillColor,\n                             latar: getComputedStyle(el).backgroundColor };\n                }\n            }\n        }\n        return null;\n    };\n\n    // Buka tab daftar supaya tombol \"Lanjut ke Verifikasi\" muncul\n    for (const el of document.querySelectorAll(\"button, a, [role='tab']\")) {\n        const t = (el.textContent || \"\").trim().toLowerCase();\n        if (t.includes(\"daftar baru\") || t.includes(\"kyc\")) { el.click(); break; }\n    }\n    await new Promise(r => setTimeout(r, 1800));\n\n    const a = ambil(\"lanjut ke verifikasi\");\n    if (a) hasil.tombol.push({ nama: \"Lanjut ke Verifikasi\", ...a });\n\n    // Kembali ke tab masuk\n    for (const el of document.querySelectorAll(\"button, a, [role='tab']\")) {\n        const t = (el.textContent || \"\").trim().toLowerCase();\n        if (t.includes(\"masuk portal reseller\")) { el.click(); break; }\n    }\n    await new Promise(r => setTimeout(r, 1500));\n\n    const b = ambil(\"masuk ke konsol distributor\");\n    if (b) hasil.tombol.push({ nama: \"Masuk ke Konsol Distributor\", ...b });\n\n    return hasil;\n})()\n");

    // Gambar tab DAFTAR (setelah evaluasi, tab daftar terbuka)
    await new Promise(r => setTimeout(r, 500));
    await p.screenshot({ path: "tmp/PIKSEL-daftar.png" });

    // Pindah ke tab MASUK lalu gambar lagi
    await p.evaluate(() => {
        for (const el of document.querySelectorAll("button, a, [role='tab']")) {
            const t = (el.textContent || "").trim().toLowerCase();
            if (t.includes("masuk portal reseller")) { el.click(); return; }
        }
    });
    await new Promise(r => setTimeout(r, 1500));
    await p.screenshot({ path: "tmp/PIKSEL-masuk.png" });

    console.log(JSON.stringify(h));
    await b.close();
})();
