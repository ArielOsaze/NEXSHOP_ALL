/**
 * UJI: apakah pendaftar MELIHAT kemajuan unduhan?
 *
 * Sebelumnya bilah hanya melompat ke angka tetap sambil menunggu unduhan
 * 6,15 MB — itulah yang terlihat seperti "stuck". Sekarang harus terlihat
 * persentase yang benar-benar bertambah, plus angka MB.
 *
 * Diuji pada jaringan 4G buruk supaya kemajuannya benar-benar terlihat
 * bertambah, bukan selesai seketika.
 */

"use strict";

const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new", args: ["--no-sandbox"]
    });
    const p = await b.newPage();
    await p.setViewport({ width: 393, height: 851, isMobile: true, hasTouch: true });

    const cdp = await p.target().createCDPSession();
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
        offline: false, latency: 300,
        downloadThroughput: (600 * 1024) / 8, uploadThroughput: (300 * 1024) / 8
    });

    await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "domcontentloaded", timeout: 180000 });
    await p.evaluate(() => {
        [...document.querySelectorAll("button")].forEach((x) => { if (/terima|setuju/i.test(x.textContent || "")) x.click(); });
        const d = [...document.querySelectorAll("button,a")].find((e) => /daftar|register/i.test(e.textContent || ""));
        if (d) d.click();
    });
    await new Promise((r) => setTimeout(r, 2500));

    // Panggil langsung dengan pelaporan kemajuan, seperti yang dilakukan portal
    console.log("  Mengunduh model dengan pelaporan kemajuan…\n");
    const laporan = [];
    const t0 = Date.now();

    await p.exposeFunction("catatKemajuan", (k) => {
        laporan.push({ detik: Math.round((Date.now() - t0) / 1000), ...k });
    });

    const hasil = await p.evaluate(async () => {
        const t = Date.now();
        try {
            await window.NexShopFaceVerification.ensureModels({
                unduhDulu: true,
                onProgress: (k) => window.catatKemajuan(k)
            });
            return { ok: true, ms: Date.now() - t };
        } catch (e) {
            return { ok: false, ms: Date.now() - t, error: String(e.message).slice(0, 100) };
        }
    });

    console.log(`  hasil: ${hasil.ok ? "BERHASIL" : "GAGAL"} dalam ${(hasil.ms / 1000).toFixed(1)}s\n`);
    console.log("  Laporan kemajuan yang diterima UI:");
    if (!laporan.length) {
        console.log("    (TIDAK ADA — pendaftar tidak melihat kemajuan apa pun)");
    } else {
        // tampilkan beberapa titik supaya terlihat bertambah
        const titik = laporan.filter((_, i) => i % Math.max(1, Math.floor(laporan.length / 8)) === 0 || i === laporan.length - 1);
        for (const k of titik) {
            console.log(`    ${String(k.detik).padStart(4)}s  ${String(k.persen).padStart(3)}%  (${k.mb} dari ${k.totalMb} MB)`);
        }
    }

    const naik = laporan.length > 2 && laporan[laporan.length - 1].persen === 100 &&
        laporan.some((k) => k.persen > 0 && k.persen < 100);
    console.log(`\n  ${naik ? "LULUS" : "GAGAL"} — kemajuan ${naik ? "bertambah bertahap lalu selesai 100%" : "tidak terlihat bertambah"}`);
    console.log(`  jumlah laporan: ${laporan.length}`);

    await b.close();
    process.exitCode = naik ? 0 : 1;
})().catch((e) => { console.error("Uji gagal:", e.message); process.exitCode = 1; });
