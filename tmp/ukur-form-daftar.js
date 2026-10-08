/*
  UKUR FORMULIR PENDAFTARAN PORTAL (tab "Daftar Baru & KYC")

  Keluhan pemilik toko: "masih berantakan di desktop juga jelek".

  Yang diukur, di 4 lebar layar:
    - setiap kolom isian: lebar, apakah placeholder TERPOTONG
    - tombol "Tampilkan" di dalam kolom password: berapa lebar yang dimakan
    - banner "Akun portal terpisah": apakah teksnya meluber
    - tata letak 2 kolom: apakah kolom sejajar / ada yang lebih sempit
    - font di bawah 12,8px
    - elemen yang meluber keluar wadahnya
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));

const LEBAR = [1440, 1024, 768, 390];

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
    });
    try {
        for (const w of LEBAR) {
            const page = await browser.newPage();
            await page.setViewport({ width: w, height: 900 });
            await page.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "domcontentloaded", timeout: 60000 });
            await page.waitForFunction(() => typeof window.switchConsoleView === "function" || typeof window.switchAuthTab === "function", { timeout: 25000 });
            await new Promise((r) => setTimeout(r, 2500));

            // Buka tab DAFTAR
            const ok = await page.evaluate(() => {
                if (typeof window.switchAuthTab === "function") { window.switchAuthTab("register"); return true; }
                return false;
            });
            if (!ok) { console.log(`  ${w}px: switchAuthTab tidak ada`); await page.close(); continue; }
            await new Promise((r) => setTimeout(r, 2500));

            const h = await page.evaluate(() => {
                const tampil = (el) => {
                    if (!el) return false;
                    const r = el.getBoundingClientRect();
                    const c = getComputedStyle(el);
                    return r.width > 4 && r.height > 4 && c.display !== "none" && c.visibility !== "hidden";
                };

                // ── Kolom isian yang terlihat ──
                const kolom = [];
                document.querySelectorAll("#sectionAuth input, #sectionAuth select, #sectionAuth textarea").forEach((el) => {
                    if (!tampil(el)) return;
                    const r = el.getBoundingClientRect();
                    const c = getComputedStyle(el);
                    const pad = parseFloat(c.paddingLeft) + parseFloat(c.paddingRight);
                    kolom.push({
                        id: el.id || el.name || "(tanpa id)",
                        jenis: el.tagName + (el.type ? ":" + el.type : ""),
                        x: Math.round(r.x), y: Math.round(r.y),
                        w: Math.round(r.width), h: Math.round(r.height),
                        fs: c.fontSize,
                        pad: Math.round(pad)
                    });
                });

                // ── Tombol "Tampilkan" di dalam kolom password ──
                const sakelar = [];
                document.querySelectorAll("#sectionAuth .pw-lihat").forEach((el) => {
                    if (!tampil(el)) return;
                    const r = el.getBoundingClientRect();
                    const inR = el.closest("div") ? el.closest("div").getBoundingClientRect() : null;
                    sakelar.push({
                        id: el.id, teks: (el.innerText || "").trim(),
                        w: Math.round(r.width), h: Math.round(r.height),
                        x: Math.round(r.x),
                        indukX: inR ? Math.round(inR.x) : 0,
                        indukW: inR ? Math.round(inR.width) : 0,
                        // Berapa lebar yang dimakan tombol ini dari kolomnya
                        persen: inR && inR.width ? Math.round(r.width / inR.width * 100) : 0
                    });
                });

                // ── Banner "Akun portal terpisah" ──
                const banner = [];
                document.querySelectorAll("#sectionAuth [class*='notice'], #sectionAuth [class*='banner'], #sectionAuth [class*='info'], #sectionAuth [class*='alert'], #sectionAuth p").forEach((el) => {
                    if (!tampil(el)) return;
                    const t = (el.innerText || "").trim();
                    if (!/Akun portal terpisah|Akun belanja/i.test(t)) return;
                    const r = el.getBoundingClientRect();
                    banner.push({
                        kelas: String(el.className).slice(0, 50),
                        w: Math.round(r.width), h: Math.round(r.height),
                        scrollW: el.scrollWidth, clientW: el.clientWidth,
                        terpotong: el.scrollWidth > el.clientWidth + 2,
                        teks: t.slice(0, 70)
                    });
                });

                // ── Placeholder yang terpotong (ukur lebar teks vs lebar kolom) ──
                const sisa = [];
                document.querySelectorAll("#sectionAuth input").forEach((el) => {
                    if (!tampil(el)) return;
                    const c = getComputedStyle(el);
                    const ph = el.placeholder || "";
                    if (!ph) return;
                    // Ukur lebar teks placeholder dengan canvas
                    const cv = document.createElement("canvas");
                    const ctx = cv.getContext("2d");
                    ctx.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
                    const lebarTeks = ctx.measureText(ph).width;
                    // Ruang tersedia = lebar kolom - padding - ruang tombol sakelar
                    const r = el.getBoundingClientRect();
                    const pad = parseFloat(c.paddingLeft) + parseFloat(c.paddingRight);
                    let ruang = r.width - pad;
                    // kurangi tombol sakelar kalau ada di dalam wadah yang sama
                    const wadah = el.parentElement;
                    if (wadah) {
                        const sw = wadah.querySelector(".pw-lihat");
                        if (sw && sw.getBoundingClientRect().width > 4) {
                            ruang -= sw.getBoundingClientRect().width + 16;
                        }
                    }
                    sisa.push({
                        id: el.id || el.name,
                        ph, lebarTeks: Math.round(lebarTeks),
                        ruang: Math.round(ruang),
                        cukup: lebarTeks <= ruang,
                        kurang: Math.max(0, Math.round(lebarTeks - ruang))
                    });
                });

                // ── Font kecil ──
                const font = [];
                document.querySelectorAll("#sectionAuth *").forEach((el) => {
                    if (!tampil(el) || el.children.length) return;
                    const t = (el.textContent || "").trim();
                    if (t.length < 8) return;
                    const fs2 = parseFloat(getComputedStyle(el).fontSize) || 0;
                    if (fs2 > 0 && fs2 < 12.8) font.push({ fs: fs2, teks: t.slice(0, 40) });
                });

                // ── Luber ──
                const luber = [];
                document.querySelectorAll("#sectionAuth *").forEach((el) => {
                    if (!tampil(el)) return;
                    const c = getComputedStyle(el);
                    if (c.overflowX === "auto" || c.overflowX === "scroll") return;
                    if (el.scrollWidth > el.clientWidth + 2 && (el.textContent || "").trim().length > 4) {
                        luber.push({ tag: el.tagName, kelas: String(el.className).slice(0, 40), scroll: el.scrollWidth, client: el.clientWidth });
                    }
                });

                return { kolom, sakelar, banner, sisa, font, luber, lebarLayar: window.innerWidth };
            });

            console.log(`\n  ══════ ${w}px ══════`);
            console.log(`    kolom terlihat: ${h.kolom.length}   sakelar: ${h.sakelar.length}`);

            // Kelompokkan kolom per baris (y sama = sebaris)
            const perBaris = {};
            h.kolom.forEach((k) => { const key = k.y; (perBaris[key] = perBaris[key] || []).push(k); });
            console.log("    ── lebar kolom per baris ──");
            Object.keys(perBaris).sort((a, b) => a - b).forEach((y) => {
                const baris = perBaris[y];
                const info = baris.map((k) => `${k.id}=${k.w}px`).join("  ");
                const peringatan = baris.length > 1 && new Set(baris.map((k) => k.w)).size > 1 ? "  ⚠ lebar TIDAK sama" : "";
                console.log(`      y=${y}: ${info}${peringatan}`);
            });

            if (h.sakelar.length) {
                console.log("    ── tombol Tampilkan (memakan lebar kolom) ──");
                h.sakelar.forEach((s) => console.log(`      ${s.id}: ${s.w}x${s.h}px = ${s.persen}% dari wadah ${s.indukW}px  "${s.teks}"`));
            }

            if (h.sisa.length) {
                console.log("    ── placeholder cukup atau tidak ──");
                h.sisa.filter((s) => !s.cukup).forEach((s) => console.log(`      ❌ ${s.id}: "${s.ph}" butuh ${s.lebarTeks}px, ruang ${s.ruang}px (kurang ${s.kurang}px)`));
                const cukup = h.sisa.filter((s) => s.cukup).length;
                console.log(`      ✅ cukup: ${cukup}/${h.sisa.length}`);
            }

            if (h.banner.length) {
                console.log("    ── banner info ──");
                h.banner.forEach((b) => console.log(`      ${b.w}x${b.h}px scrollW=${b.scrollW} clientW=${b.clientW} ${b.terpotong ? "❌ TERPOTONG" : "✅"} | "${b.teks}"`));
            }

            if (h.font.length) {
                console.log("    ── font < 12,8px ──");
                const uniq = [...new Set(h.font.map((f) => f.fs))];
                console.log(`      ${h.font.length} elemen, ukuran: ${uniq.join(", ")}px`);
                h.font.slice(0, 3).forEach((f) => console.log(`      ${f.fs}px: "${f.teks}"`));
            }

            if (h.luber.length) {
                console.log("    ── luber ──");
                h.luber.slice(0, 4).forEach((l) => console.log(`      <${l.tag}> ${l.scroll}>${l.client} ${l.kelas}`));
            }

            await page.close();
        }
        console.log("");
    } finally {
        await browser.close();
    }
})();
