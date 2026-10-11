/*
  CARI ELEMEN YANG MENYEBABKAN CELAH BESAR DI FORM
  ═══════════════════════════════════════════════════════════════════════

  TEMUAN: form pendaftaran tinggi 1299px, 625px (48%) hanya celah kosong.
          Celah terbesar: 108px, 101px, 96px, 71px, 60px.

  Celah normal antar isian seharusnya 16-24px.

  Cara mencari: untuk setiap celah besar, periksa SEMUA elemen yang berada
  di antara dua isian -- cari mana yang tingginya sama dengan celah itu.
  Itu elemen penyebabnya.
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

        const kartu = document.querySelector(".tv-guest-auth-wrap, .tv-auth-card");
        if (!kartu) return { galat: "kartu tidak ketemu" };
        const rKartu = kartu.getBoundingClientRect();

        // Semua isian
        const isian = [...kartu.querySelectorAll("input, select, textarea, button")].filter(tampil);
        isian.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);

        const temuan = [];

        for (let i = 1; i < isian.length; i++) {
            const a = isian[i - 1], b = isian[i];
            const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
            const jarak = rb.top - ra.bottom;

            if (jarak < 40) continue; // celah normal, lewati

            const atas = ra.bottom, bawah = rb.top;

            // Cari SEMUA elemen yang berada di antara keduanya
            const penyebab = [];
            for (const el of [...kartu.querySelectorAll("*")]) {
                if (!tampil(el)) continue;
                if (el === a || el === b) continue;
                if (el.contains(a) || el.contains(b)) continue;
                if (a.contains(el) || b.contains(el)) continue;

                const r = el.getBoundingClientRect();
                // Elemen harus berada di dalam rentang celah
                if (r.top >= atas - 2 && r.bottom <= bawah + 2 && r.height > 8) {
                    const g = getComputedStyle(el);
                    penyebab.push({
                        tag: el.tagName.toLowerCase(),
                        kelas: String(el.className || "").slice(0, 40),
                        id: el.id || "",
                        tinggi: Math.round(r.height),
                        marginAtas: g.marginTop,
                        marginBawah: g.marginBottom,
                        paddingAtas: g.paddingTop,
                        paddingBawah: g.paddingBottom,
                        teks: (el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 30),
                        // seberapa besar elemen ini mengisi celah
                        isiCelah: Math.round(r.height)
                    });
                }
            }

            penyebab.sort((x, y) => y.tinggi - x.tinggi);

            temuan.push({
                jarak: Math.round(jarak),
                dari: (a.placeholder || a.innerText || "").trim().replace(/\s+/g, " ").slice(0, 30),
                ke: (b.placeholder || b.innerText || "").trim().replace(/\s+/g, " ").slice(0, 30),
                penyebab: penyebab.slice(0, 3)
            });
        }

        return { temuan: temuan.slice(0, 10) };
    });

    console.log(`\n  ═══ PENYEBAB CELAH BESAR DI FORM ═══\n`);
    if (h.galat) { console.log(`  ❌ ${h.galat}`); await browser.close(); return; }

    for (const t of h.temuan) {
        console.log(`  Celah ${t.jarak}px   "${t.dari}"  ->  "${t.ke}"`);
        if (t.penyebab.length === 0) {
            console.log(`        (tidak ada elemen -- murni margin/gap antar isian)`);
        }
        for (const p of t.penyebab) {
            console.log(`        <${p.tag}${p.id ? "#" + p.id : ""} class="${p.kelas}"> tinggi ${p.tinggi}px`);
            console.log(`           margin ${p.marginAtas}/${p.marginBawah}  padding ${p.paddingAtas}/${p.paddingBawah}  "${p.teks}"`);
        }
        console.log("");
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
