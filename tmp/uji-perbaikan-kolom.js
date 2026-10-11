/*
  UJI: APAKAH PERBAIKAN KOLOM BERHASIL?
  ═══════════════════════════════════════════════════════════════════════

  Membandingkan SEBELUM vs SESUDAH perbaikan, dengan angka:
    - berapa kolom yang masih berongga
    - berapa besar ruang kosongnya

  Diuji di banyak lebar layar, karena masalahnya tergantung lebar.
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";
const LOKAL = "file:///" + path.resolve("nexshop-frontend/portal-reseller.html").replace(/\\/g, "/");

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    const UKUR = [1440, 1366, 1280, 1024, 820, 390];

    /** Ukur kolom berongga di halaman yang sedang terbuka. */
    const ukurKolom = async (page) => {
        return page.evaluate(() => {
            const tampil = (el) => {
                const r = el.getBoundingClientRect();
                const g = getComputedStyle(el);
                return r.width > 4 && r.height > 4 && g.display !== "none" && g.visibility !== "hidden";
            };

            const berongga = [];
            for (const el of [...document.querySelectorAll("div, section, ol, ul")]) {
                const g = getComputedStyle(el);
                if (g.display !== "grid" && g.display !== "flex") continue;
                if (!tampil(el)) continue;

                const r = el.getBoundingClientRect();
                if (r.width < 300) continue;

                const anak = [...el.children].filter(tampil);
                if (anak.length < 2) continue;

                const lebarAnak = anak.map((a) => Math.round(a.getBoundingClientRect().width));
                const sisa = Math.round(r.width - lebarAnak.reduce((s, x) => s + x, 0));

                if (sisa > 80) {
                    berongga.push({
                        kelas: String(el.className || "").slice(0, 46),
                        wadah: Math.round(r.width),
                        lebarAnak,
                        sisa,
                        persen: Math.round(sisa / r.width * 100)
                    });
                }
            }

            // Stepper: apakah mengisi penuh?
            const stepper = document.querySelector(".reg-steps");
            let lebarStepper = null;
            if (stepper && tampil(stepper)) {
                const rs = stepper.getBoundingClientRect();
                const li = [...stepper.children].filter(tampil);
                lebarStepper = {
                    wadah: Math.round(rs.width),
                    anak: li.map((a) => Math.round(a.getBoundingClientRect().width))
                };
            }

            return { berongga, lebarStepper, gulirMendatar: document.documentElement.scrollWidth > window.innerWidth + 2 };
        });
    };

    console.log(`\n  ═══ UJI PERBAIKAN KOLOM ═══\n`);

    // ══ 1. HALAMAN LOKAL (sudah pakai CSS baru) ══
    console.log(`  ── 1. HALAMAN LOKAL (dengan CSS perbaikan) ──\n`);

    for (const w of UKUR) {
        const page = await browser.newPage();
        await page.setViewport({ width: w, height: 900 });
        try {
            await page.goto(LOKAL, { waitUntil: "domcontentloaded", timeout: 25000 });
            await new Promise((r) => setTimeout(r, 1500));

            // Buka tab daftar kalau ada
            await page.evaluate(() => {
                for (const el of document.querySelectorAll("button, a, [role='tab']")) {
                    const t = (el.textContent || "").trim().toLowerCase();
                    if (t.includes("daftar baru") || t.includes("kyc")) { el.click(); return; }
                }
            });
            await new Promise((r) => setTimeout(r, 1800));

            const h = await ukurKolom(page);
            const totalSisa = h.berongga.reduce((s, k) => s + k.sisa, 0);

            console.log(`  ${String(w).padStart(4)}px  kolom berongga: ${h.berongga.length}  (total ruang kosong ${totalSisa}px)`);
            h.berongga.slice(0, 3).forEach((k) =>
                console.log(`        wadah ${k.wadah}px, isi ${k.lebarAnak.join("+")}, sisa ${k.sisa}px (${k.persen}%)  <${k.kelas}>`));
            if (h.lebarStepper) {
                console.log(`        stepper: wadah ${h.lebarStepper.wadah}px, anak ${h.lebarStepper.anak.join(" + ")}`);
            }
        } catch (e) {
            console.log(`  ❌ ${w}px -- ${e.message.slice(0, 55)}`);
        }
        await page.close();
    }

    // ══ 2. HALAMAN PRODUKSI (belum pakai CSS baru) ══
    console.log(`\n  ── 2. HALAMAN PRODUKSI (pembanding) ──\n`);

    for (const w of UKUR) {
        const page = await browser.newPage();
        await page.setViewport({ width: w, height: 900 });
        try {
            await page.goto(`${BASE}/portal-reseller`, { waitUntil: "networkidle2", timeout: 40000 });
            await new Promise((r) => setTimeout(r, 1800));

            await page.evaluate(() => {
                document.querySelectorAll("button, a").forEach((el) => {
                    const t = (el.textContent || "").trim().toLowerCase();
                    if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
                });
            });
            await new Promise((r) => setTimeout(r, 700));

            await page.evaluate(() => {
                for (const el of document.querySelectorAll("button, a, [role='tab']")) {
                    const t = (el.textContent || "").trim().toLowerCase();
                    if (t.includes("daftar baru") || t.includes("kyc")) { el.click(); return; }
                }
            });
            await new Promise((r) => setTimeout(r, 2000));

            const h = await ukurKolom(page);
            const totalSisa = h.berongga.reduce((s, k) => s + k.sisa, 0);

            console.log(`  ${String(w).padStart(4)}px  kolom berongga: ${h.berongga.length}  (total ruang kosong ${totalSisa}px)`);
            h.berongga.slice(0, 3).forEach((k) =>
                console.log(`        wadah ${k.wadah}px, isi ${k.lebarAnak.join("+")}, sisa ${k.sisa}px (${k.persen}%)  <${k.kelas}>`));
        } catch (e) {
            console.log(`  ❌ ${w}px -- ${e.message.slice(0, 55)}`);
        }
        await page.close();
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
