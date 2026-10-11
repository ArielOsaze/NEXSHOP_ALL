/*
  CARI SUMBER CELAH 200px YANG TIDAK BERBENTUK ELEMEN
  ═══════════════════════════════════════════════════════════════════════

  TEMUAN: celah 200px antara tab "Daftar Baru & KYC" dan isian
          "mitra@domain.com". Tapi elemen di antaranya (daftar langkah
          .reg-steps) hanya 44px. Berarti ada 156px ruang yang tidak
          ditempati elemen mana pun yang terdeteksi.

  Kemungkinan penyebab:
    (a) margin/gap pada wadah (bukan elemen anak)
    (b) elemen tersembunyi yang masih memakan ruang
    (c) wadah dengan tinggi minimum

  Cara mencari: telusuri RANTAI INDUK dari isian email naik ke kartu,
  catat margin/padding/gap tiap tingkat, lalu hitung mana yang
  menyumbang 156px itu.
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000 });

    await page.goto(`${BASE}/portal-reseller`, { waitUntil: "networkidle2", timeout: 45000 });
    await new Promise((r) => setTimeout(r, 2000));

    await page.evaluate(() => {
        document.querySelectorAll("button, a").forEach((el) => {
            const t = (el.textContent || "").trim().toLowerCase();
            if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
        });
    });
    await new Promise((r) => setTimeout(r, 900));

    await page.evaluate(() => {
        for (const el of document.querySelectorAll("button, a, [role='tab'], div[onclick]")) {
            const t = (el.textContent || "").trim().toLowerCase();
            if (t.includes("daftar baru") || t.includes("kyc")) { el.click(); return; }
        }
    });
    await new Promise((r) => setTimeout(r, 2200));

    const h = await page.evaluate(() => {
        const tampil = (el) => {
            if (!el) return false;
            const r = el.getBoundingClientRect();
            const g = getComputedStyle(el);
            return r.width > 2 && r.height > 2 && g.display !== "none" && g.visibility !== "hidden";
        };

        // Titik awal: daftar langkah (.reg-steps). Titik akhir: isian email.
        const steps = document.querySelector(".reg-steps");
        const email = document.querySelector("input[type='email'], input[placeholder*='mitra']");

        if (!steps || !email) return { galat: "elemen tidak ketemu" };

        const rSteps = steps.getBoundingClientRect();
        const rEmail = email.getBoundingClientRect();

        // Telusuri rantai induk dari email naik ke atas
        const rantai = [];
        let el = email.parentElement;
        let naik = 0;
        while (el && naik < 12) {
            const r = el.getBoundingClientRect();
            const g = getComputedStyle(el);
            rantai.push({
                tingkat: naik,
                tag: el.tagName.toLowerCase(),
                kelas: String(el.className || "").slice(0, 46),
                id: el.id || "",
                atas: Math.round(r.top),
                bawah: Math.round(r.bottom),
                tinggi: Math.round(r.height),
                display: g.display,
                gap: g.gap,
                rowGap: g.rowGap,
                marginAtas: g.marginTop,
                marginBawah: g.marginBottom,
                paddingAtas: g.paddingTop,
                paddingBawah: g.paddingBottom,
                anak: el.children.length,
                teksAwal: (el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 40)
            });
            el = el.parentElement;
            naik++;
        }

        // Cari elemen tersembunyi yang masih memakan ruang antara steps & email
        const hantu = [];
        for (const kandidat of [...document.querySelectorAll("*")]) {
            const r = kandidat.getBoundingClientRect();
            const g = getComputedStyle(kandidat);
            // berada di rentang antara steps bawah dan email atas
            if (r.top >= rSteps.bottom - 4 && r.bottom <= rEmail.top + 4 && r.height > 20) {
                const terlihat = g.display !== "none" && g.visibility !== "hidden" && parseFloat(g.opacity) > 0.05;
                if (!terlihat || g.height !== "auto") {
                    hantu.push({
                        tag: kandidat.tagName.toLowerCase(),
                        kelas: String(kandidat.className || "").slice(0, 40),
                        id: kandidat.id || "",
                        tinggi: Math.round(r.height),
                        display: g.display,
                        visibility: g.visibility,
                        opacity: g.opacity,
                        terlihat
                    });
                }
            }
        }

        return {
            celah: Math.round(rEmail.top - rSteps.bottom),
            bawahSteps: Math.round(rSteps.bottom),
            atasEmail: Math.round(rEmail.top),
            rantai: rantai.slice(0, 8),
            hantu: hantu.slice(0, 10)
        };
    });

    console.log(`\n  ═══ CELAH ANTARA LANGKAH & ISIAN EMAIL ═══\n`);
    if (h.galat) { console.log(`  ❌ ${h.galat}`); await browser.close(); return; }

    console.log(`  bawah langkah : ${h.bawahSteps}px`);
    console.log(`  atas email    : ${h.atasEmail}px`);
    console.log(`  CELAH         : ${h.celah}px\n`);

    console.log(`  ── Rantai induk dari isian email ke atas ──`);
    for (const r of h.rantai) {
        console.log(`  [${r.tingkat}] <${r.tag}${r.id ? "#" + r.id : ""} class="${r.kelas}">`);
        console.log(`      atas ${r.atas}  tinggi ${r.tinggi}px  display ${r.display}  gap ${r.gap}`);
        console.log(`      margin ${r.marginAtas}/${r.marginBawah}  padding ${r.paddingAtas}/${r.paddingBawah}  anak ${r.anak}`);
    }

    if (h.hantu.length) {
        console.log(`\n  ── Elemen tersembunyi yang masih memakan ruang ──`);
        for (const x of h.hantu) {
            console.log(`  <${x.tag}${x.id ? "#" + x.id : ""} class="${x.kelas}"> tinggi ${x.tinggi}px`);
            console.log(`      display ${x.display}  visibility ${x.visibility}  opacity ${x.opacity}  terlihat=${x.terlihat}`);
        }
    } else {
        console.log(`\n  (tidak ada elemen tersembunyi -- celah dari margin/gap wadah)`);
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
