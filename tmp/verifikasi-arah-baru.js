/*
  VERIFIKASI ARAH VISUAL BARU

  Diukur setelah palet baru dipasang. Yang diperiksa:
    1. Warna latar & aksen yang BENAR-BENAR diterapkan browser
       (bukan yang tertulis di CSS -- bisa kalah oleh aturan lain)
    2. Apakah aurora masih tampil / masih beranimasi
    3. Apakah judul masih pakai gradient (text-fill-color transparan)
    4. Kontras teks vs latar
    5. Apakah ada elemen yang kehilangan warna (var() tidak terdefinisi)
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));

const HITUNG_KONTRAS = `(function(){
    function lum(c){
        const m = String(c).match(/[\\d.]+/g);
        if (!m) return null;
        const [r,g,b] = m.slice(0,3).map(Number);
        const f = (v) => { v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); };
        return 0.2126*f(r) + 0.7152*f(g) + 0.0722*f(b);
    }
    function rasio(a,b){
        const la = lum(a), lb = lum(b);
        if (la===null||lb===null) return null;
        const terang = Math.max(la,lb), gelap = Math.min(la,lb);
        return (terang+0.05)/(gelap+0.05);
    }
    return { lum, rasio };
})()`;

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
    });
    try {
        for (const bagian of ["login", "daftar"]) {
            const page = await browser.newPage();
            await page.setViewport({ width: 1440, height: 900 });
            await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "domcontentloaded", timeout: 60000 });
            await page.waitForFunction(() => typeof window.switchAuthTab === "function", { timeout: 25000 });
            await new Promise((r) => setTimeout(r, 2500));
            if (bagian === "daftar") {
                await page.evaluate(() => window.switchAuthTab("register"));
                await new Promise((r) => setTimeout(r, 2500));
            }

            const h = await page.evaluate((kodeKontras) => {
                const { lum, rasio } = eval(kodeKontras);
                const akar = document.documentElement;
                const cs = getComputedStyle(akar);
                const halaman = document.querySelector(".rs-portal-page");
                const cp = halaman ? getComputedStyle(halaman) : null;

                // Nilai token yang BENAR-BENAR berlaku
                const tok = (nama) => cs.getPropertyValue(nama).trim() || (cp ? cp.getPropertyValue(nama).trim() : "");

                // Aurora
                const aurora = document.querySelector(".pr-aurora");
                let auroraInfo = null;
                if (aurora) {
                    const ca = getComputedStyle(aurora);
                    const ra = aurora.getBoundingClientRect();
                    auroraInfo = {
                        ada: true,
                        display: ca.display,
                        opacity: ca.opacity,
                        visibility: ca.visibility,
                        animasi: ca.animationName,
                        w: Math.round(ra.width), h: Math.round(ra.height),
                        terlihat: ca.display !== "none" && ca.visibility !== "hidden" && parseFloat(ca.opacity) > 0.05 && ra.width > 4
                    };
                } else {
                    auroraInfo = { ada: false };
                }

                // Judul
                const judul = document.querySelector("#portalAuthHeadline");
                let judulInfo = null;
                if (judul) {
                    const cj = getComputedStyle(judul);
                    judulInfo = {
                        teks: (judul.innerText || "").trim().slice(0, 50),
                        warna: cj.color,
                        fillWarna: cj.webkitTextFillColor,
                        clip: cj.webkitBackgroundClip || cj.backgroundClip,
                        gambarLatar: cj.backgroundImage,
                        animasi: cj.animationName,
                        transparan: /rgba?\([^)]*,\s*0\)/.test(cj.webkitTextFillColor) || cj.webkitTextFillColor === "transparent"
                    };
                }

                // Elemen yang memakai token lama (memastikan jembatan bekerja)
                const contoh = {};
                const kartu = document.querySelector("#sectionAuth .tv-auth-card, #sectionAuth .tv-guest-auth-wrap");
                if (kartu) {
                    const ck = getComputedStyle(kartu);
                    contoh.kartu = { bg: ck.backgroundColor, color: ck.color };
                }
                const input = document.querySelector("#sectionAuth input");
                if (input) {
                    const ci = getComputedStyle(input);
                    contoh.input = { bg: ci.backgroundColor, color: ci.color, border: ci.borderTopColor };
                }
                const utama = document.querySelector("#sectionAuth .tv-auth-primary, #sectionAuth button[type=submit]");
                if (utama) {
                    const cu = getComputedStyle(utama);
                    contoh.tombolUtama = { bg: cu.backgroundColor, color: cu.color };
                }

                return {
                    token: {
                        nxAccent: tok("--nx-accent"),
                        nxVoid: tok("--nx-void"),
                        nxInk: tok("--nx-ink"),
                        dkAccent: tok("--dk-accent"),
                        axAccent: tok("--ax-accent"),
                        prAccent: tok("--pr-accent"),
                        prAccentBright: tok("--pr-accent-bright")
                    },
                    latarHalaman: cp ? cp.backgroundColor : null,
                    aurora: auroraInfo,
                    judul: judulInfo,
                    contoh
                };
            }, HITUNG_KONTRAS);

            console.log(`\n  ══════ ${bagian.toUpperCase()} ══════`);
            console.log("  ── token yang berlaku ──");
            console.log(`    --nx-accent        : ${h.token.nxAccent}`);
            console.log(`    --nx-void          : ${h.token.nxVoid}`);
            console.log(`    --nx-ink           : ${h.token.nxInk}`);
            console.log("  ── jembatan nama lama (harus sama dengan yang baru) ──");
            console.log(`    --dk-accent        : ${h.token.dkAccent}   ${h.token.dkAccent === h.token.nxAccent ? "✅" : "❌"}`);
            console.log(`    --ax-accent        : ${h.token.axAccent}   ${h.token.axAccent === h.token.nxAccent ? "✅" : "❌"}`);
            console.log(`    --pr-accent        : ${h.token.prAccent}   ${h.token.prAccent === h.token.nxAccent ? "✅" : "❌"}`);
            console.log(`    --pr-accent-bright : ${h.token.prAccentBright}`);
            console.log(`    latar halaman      : ${h.latarHalaman}`);

            console.log("  ── aurora ──");
            if (!h.aurora.ada) console.log("    tidak ada di DOM ✅");
            else console.log(`    display=${h.aurora.display} opacity=${h.aurora.opacity} animasi=${h.aurora.animasi} ukuran=${h.aurora.w}x${h.aurora.h}  ${h.aurora.terlihat ? "❌ MASIH TERLIHAT" : "✅ tidak terlihat"}`);

            console.log("  ── judul ──");
            if (!h.judul) console.log("    (tidak ada #portalAuthHeadline)");
            else {
                console.log(`    "${h.judul.teks}"`);
                console.log(`    color=${h.judul.warna}  fill=${h.judul.fillWarna}  clip=${h.judul.clip}`);
                console.log(`    background-image=${h.judul.gambarLatar}  animasi=${h.judul.animasi}`);
                console.log(`    ${h.judul.transparan ? "❌ TEKS TRANSPARAN (judul tidak terbaca)" : "✅ teks solid"}`);
            }

            console.log("  ── komponen (uji jembatan token) ──");
            Object.entries(h.contoh).forEach(([k, v]) => console.log(`    ${k.padEnd(12)}: ${JSON.stringify(v)}`));

            // Kontras teks utama vs latar
            const r = await page.evaluate((kode) => {
                const { rasio } = eval(kode);
                const halaman = document.querySelector(".rs-portal-page");
                const latar = getComputedStyle(halaman).backgroundColor;
                const hasil = [];
                [["#portalAuthHeadline", "judul"], ["#sectionAuth p", "paragraf"], ["#sectionAuth label", "label"]].forEach(([sel, nama]) => {
                    const el = document.querySelector(sel);
                    if (!el) return;
                    const c = getComputedStyle(el).color;
                    hasil.push({ nama, warna: c, rasio: rasio(c, latar) });
                });
                return hasil;
            }, HITUNG_KONTRAS);

            console.log("  ── kontras vs latar halaman ──");
            r.forEach((x) => {
                const ok = x.rasio && x.rasio >= 4.5;
                console.log(`    ${x.nama.padEnd(10)}: ${x.warna}  rasio ${x.rasio ? x.rasio.toFixed(2) : "?"}:1  ${ok ? "✅" : "⚠ di bawah 4.5"}`);
            });

            await page.screenshot({ path: path.join(ROOT, "tmp", `ARAH-BARU-${bagian}.png`), fullPage: false });
            await page.close();
        }
        console.log("\n  screenshot: tmp/ARAH-BARU-login.png, tmp/ARAH-BARU-daftar.png\n");
    } finally {
        await browser.close();
    }
})();
