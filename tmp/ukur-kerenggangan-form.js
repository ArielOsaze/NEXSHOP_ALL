/*
  UKUR KERENGGAAN DI DALAM FORM PENDAFTARAN
  ═══════════════════════════════════════════════════════════════════════

  TEMUAN: kolom kiri (narasi) 530px, kolom kanan (form) 1299px
          -> 769px ruang kosong di bawah kolom kiri.

  Sebelum memutuskan cara memperbaiki, perlu diketahui DULU:
    Apakah form-nya memang panjang karena banyak isian (wajar),
    atau karena jaraknya terlalu renggang (bisa dirapatkan)?

  Yang diukur: jarak vertikal antar kelompok isian di dalam form.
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
            return r.width > 4 && r.height > 4 && g.display !== "none" && g.visibility !== "hidden";
        };

        const kartu = document.querySelector(".tv-guest-auth-wrap, .tv-auth-card");
        if (!kartu) return { galat: "kartu form tidak ketemu" };

        const rKartu = kartu.getBoundingClientRect();

        // Kumpulkan semua elemen isian & label yang terlihat, urut dari atas
        const bagian = [];
        for (const el of [...kartu.querySelectorAll("input, select, textarea, button, .tv-auth-steps, .reg-steps, h3, h4, label")]) {
            if (!tampil(el)) continue;
            const r = el.getBoundingClientRect();
            bagian.push({
                tag: el.tagName.toLowerCase(),
                jenis: el.getAttribute("type") || "",
                teks: (el.placeholder || el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 34),
                atas: Math.round(r.top - rKartu.top),
                bawah: Math.round(r.bottom - rKartu.top),
                tinggi: Math.round(r.height)
            });
        }
        bagian.sort((a, b) => a.atas - b.atas);

        // Hitung celah antar elemen berurutan
        const celah = [];
        for (let i = 1; i < bagian.length; i++) {
            const jarak = bagian[i].atas - bagian[i - 1].bawah;
            if (jarak > 0) celah.push({ jarak, sebelum: bagian[i - 1].teks, sesudah: bagian[i].teks });
        }

        // Padding kartu
        const gKartu = getComputedStyle(kartu);
        const paddingAtas = parseInt(gKartu.paddingTop) || 0;
        const paddingBawah = parseInt(gKartu.paddingBottom) || 0;

        return {
            tinggiKartu: Math.round(rKartu.height),
            paddingAtas, paddingBawah,
            jumlahBagian: bagian.length,
            celahBesar: celah.filter((c) => c.jarak > 24).slice(0, 14),
            celahSemua: celah.map((c) => c.jarak).sort((a, b) => b - a).slice(0, 12),
            totalCelah: celah.reduce((s, c) => s + c.jarak, 0)
        };
    });

    console.log(`\n  ═══ ISI FORM PENDAFTARAN ═══\n`);
    if (h.galat) { console.log(`  ❌ ${h.galat}`); await browser.close(); return; }

    console.log(`  tinggi kartu    : ${h.tinggiKartu}px`);
    console.log(`  padding atas    : ${h.paddingAtas}px`);
    console.log(`  padding bawah   : ${h.paddingBawah}px`);
    console.log(`  jumlah elemen   : ${h.jumlahBagian}`);
    console.log(`  total celah     : ${h.totalCelah}px  (${Math.round(h.totalCelah / h.tinggiKartu * 100)}% dari tinggi kartu)`);
    console.log(`\n  Celah terbesar antar elemen:`);
    h.celahBesar.slice(0, 10).forEach((c) =>
        console.log(`    ${String(c.jarak).padStart(4)}px  setelah "${c.sebelum}" -> sebelum "${c.sesudah}"`));

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
