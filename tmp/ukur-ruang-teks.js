/*
  UKUR KENYATAAN: apakah placeholder kolom password benar-benar terpotong?

  Cara mengukur yang BENAR (bukan aritmetika):
    1. Ambil lebar KOTAK ISI (content box) input dari browser
    2. Ukur lebar TEKS placeholder dengan canvas memakai font asli input
    3. Ukur posisi tombol "Tampilkan" yang sebenarnya (absolute)
    4. Hitung ruang yang benar-benar tersedia untuk teks:
         dari padding-kiri  sampai  sisi-kiri tombol
    5. Bandingkan: apakah teks muat?

  Skrip sebelumnya SALAH karena mengurangi lebar tombol DAN padding kanan
  sekaligus -- padahal padding kanan itu justru ruang yang disediakan UNTUK
  tombol. Jadi angkanya terlihat jauh lebih buruk dari kenyataannya.
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
    });
    try {
        for (const w of [1440, 390]) {
            const page = await browser.newPage();
            await page.setViewport({ width: w, height: 900 });
            await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "domcontentloaded", timeout: 60000 });
            await page.waitForFunction(() => typeof window.switchAuthTab === "function", { timeout: 25000 });
            await new Promise((r) => setTimeout(r, 2500));
            await page.evaluate(() => window.switchAuthTab("register"));
            await new Promise((r) => setTimeout(r, 3000));

            const h = await page.evaluate(() => {
                const hasil = [];
                ["regPassword", "regPassword2", "regEmail", "regFullname"].forEach((id) => {
                    const el = document.getElementById(id);
                    if (!el) return;
                    const r = el.getBoundingClientRect();
                    const c = getComputedStyle(el);
                    const padL = parseFloat(c.paddingLeft) || 0;
                    const padR = parseFloat(c.paddingRight) || 0;

                    // Ukur lebar teks placeholder dengan font asli input
                    const cv = document.createElement("canvas");
                    const ctx = cv.getContext("2d");
                    ctx.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
                    const lebarTeks = ctx.measureText(el.placeholder || "").width;

                    // Kotak isi (content box) = lebar - padding
                    const kotakIsi = r.width - padL - padR;

                    // Tombol sakelar: cari di wadah yang sama, ukur posisinya
                    let tombol = null;
                    const wadah = el.parentElement;
                    if (wadah) {
                        const sw = wadah.querySelector(".pw-lihat");
                        if (sw) {
                            const sr = sw.getBoundingClientRect();
                            if (sr.width > 4) {
                                tombol = {
                                    w: Math.round(sr.width),
                                    // Jarak dari tepi KIRI input ke tepi KIRI tombol
                                    dariKiri: Math.round(sr.left - r.left),
                                    // Ruang yang benar-benar tersedia untuk teks:
                                    // dari padding-kiri sampai sisi-kiri tombol
                                    ruangTeks: Math.round(sr.left - r.left - padL - 6)
                                };
                            }
                        }
                    }

                    hasil.push({
                        id,
                        lebar: Math.round(r.width),
                        padL: Math.round(padL), padR: Math.round(padR),
                        kotakIsi: Math.round(kotakIsi),
                        lebarTeks: Math.round(lebarTeks),
                        placeholder: el.placeholder || "(kosong)",
                        tombol,
                        // Ruang teks sebenarnya: kalau ada tombol, sampai sisi-kiri tombol;
                        // kalau tidak ada tombol, seluruh kotak isi
                        ruangNyata: tombol ? tombol.ruangTeks : Math.round(kotakIsi),
                        adaTombol: !!tombol
                    });
                });
                return hasil;
            });

            console.log(`\n  ══════ ${w}px ══════`);
            h.forEach((k) => {
                const muat = k.lebarTeks <= k.ruangNyata;
                console.log(`    ${k.id}: kolom ${k.lebar}px  pad(${k.padL}/${k.padR})  kotakIsi=${k.kotakIsi}px`);
                console.log(`      placeholder "${k.placeholder}" butuh ${k.lebarTeks}px`);
                if (k.tombol) {
                    console.log(`      tombol: ${k.tombol.w}px, mulai di ${k.tombol.dariKiri}px dari kiri input`);
                    console.log(`      ruang teks NYATA: ${k.ruangNyata}px  (dari ${k.padL}px sampai sisi-kiri tombol)`);
                } else {
                    console.log(`      ruang teks NYATA: ${k.ruangNyata}px  (tanpa tombol)`);
                }
                console.log(`      -> ${muat ? "✅ MUAT" : `❌ KURANG ${k.lebarTeks - k.ruangNyata}px`}`);
                console.log("");
            });

            await page.close();
        }
    } finally {
        await browser.close();
    }
})();
