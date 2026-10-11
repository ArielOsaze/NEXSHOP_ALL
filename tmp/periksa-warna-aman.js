/*
  PERIKSA: APAKAH GANTI WARNA MERUSAK HALAMAN?
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "warnanya jelek gaenak diliat"

  Perubahan besar: 203 warna cyan/hijau diganti keluarga amber.
  Sebelum dipasang, WAJIB diperiksa apakah ada yang rusak:

    1. KONTRAS semua teks -- jangan sampai ada yang turun di bawah 4,5:1
    2. WARNA yang masih menyimpang dari palet amber
    3. Apakah halaman masih tampil normal (tidak kosong/rusak)

  Diuji pada halaman LOKAL (belum dipasang) supaya bisa dibandingkan
  dengan produksi.
*/

const puppeteer = require("puppeteer-core");
const path = require("path");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const LOKAL = "http://localhost:8899/portal-reseller.html";

/** Kecerahan relatif (WCAG). */
function terang(r, g, b) {
    const f = (x) => {
        x /= 255;
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function rasio(w1, w2) {
    const a = terang(w1[0], w1[1], w1[2]);
    const b = terang(w2[0], w2[1], w2[2]);
    const m = Math.max(a, b), n = Math.min(a, b);
    return (m + 0.05) / (n + 0.05);
}

function urai(w) {
    const m = String(w).match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
    if (!m) return null;
    return [+m[1], +m[2], +m[3], m[4] !== undefined ? +m[4] : 1];
}

function keluargaAmber(c) {
    if (!c) return true;
    if (c[3] < 0.08) return true;
    const maks = Math.max(c[0], c[1], c[2]), min = Math.min(c[0], c[1], c[2]);
    if (maks - min < 22) return true;
    return c[0] >= c[1] && c[1] >= c[2];
}

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    for (const tab of ["masuk", "daftar"]) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });

        await page.goto(LOKAL, { waitUntil: "domcontentloaded", timeout: 30000 });
        await new Promise((r) => setTimeout(r, 1800));

        if (tab === "daftar") {
            await page.evaluate(() => {
                for (const el of document.querySelectorAll("button, a, [role='tab'], div[onclick]")) {
                    const t = (el.textContent || "").trim().toLowerCase();
                    if (t.includes("daftar baru") || t.includes("kyc")) { el.click(); return; }
                }
            });
            await new Promise((r) => setTimeout(r, 2000));
        }

        const h = await page.evaluate(() => {
            const tampil = (el) => {
                const r = el.getBoundingClientRect();
                const g = getComputedStyle(el);
                return r.width > 4 && r.height > 4 && g.display !== "none" &&
                    g.visibility !== "hidden" && parseFloat(g.opacity) > 0.15;
            };

            const daftarTeks = [];
            const daftarLatar = new Set();

            for (const el of [...document.querySelectorAll("*")]) {
                if (!tampil(el)) continue;
                const g = getComputedStyle(el);

                // Kumpulkan warna latar
                if (g.backgroundColor && g.backgroundColor !== "rgba(0, 0, 0, 0)") {
                    daftarLatar.add(g.backgroundColor);
                }

                // Teks yang benar-benar terlihat
                const punyaTeks = [...el.childNodes].some(
                    (n) => n.nodeType === 3 && n.textContent.trim().length > 2);
                if (!punyaTeks) continue;

                const t = (el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 40);
                if (t.length < 3) continue;

                // Cari latar efektif dengan menelusuri induk.
                // PENTING: latar tembus pandang (rgba dengan alpha < 1) harus
                // DIGABUNG dengan latar induknya, bukan dipakai apa adanya.
                // Kalau tidak, rgba(232,163,61,0.07) dianggap amber penuh dan
                // alat ukur melaporkan kontras 1,98:1 padahal sebenarnya
                // 14,6:1 (terbukti dengan pembacaan piksel).
                const tumpuk = [];
                let p = el;
                while (p && tumpuk.length < 12) {
                    const gp = getComputedStyle(p);
                    const bgp = gp.backgroundColor;
                    if (bgp && bgp !== "rgba(0, 0, 0, 0)") {
                        tumpuk.push(bgp);
                        const mm = bgp.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
                        if (mm && (mm[4] === undefined || parseFloat(mm[4]) >= 0.999)) break; // sudah pekat
                    }
                    p = p.parentElement;
                }

                // Gabungkan dari bawah ke atas
                let latar = [12, 10, 8]; // latar halaman sebagai dasar
                for (let i = tumpuk.length - 1; i >= 0; i--) {
                    const mm = tumpuk[i].match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
                    if (!mm) continue;
                    const a = mm[4] !== undefined ? parseFloat(mm[4]) : 1;
                    latar = [
                        +mm[1] * a + latar[0] * (1 - a),
                        +mm[2] * a + latar[1] * (1 - a),
                        +mm[3] * a + latar[2] * (1 - a)
                    ];
                }
                const latarPekat = `rgb(${Math.round(latar[0])}, ${Math.round(latar[1])}, ${Math.round(latar[2])})`;

                const ukuran = parseFloat(g.fontSize);
                const tebal = parseInt(g.fontWeight) >= 700;

                // PENTING: -webkit-text-fill-color MENIMPA color.
                // Alat ukur yang membaca `color` saja akan salah nilai
                // (terbukti: tombol amber dilaporkan 2,16:1 padahal piksel
                //  menunjukkan 8,28:1 karena color ditimpa text-fill).
                const isiTeks = g.webkitTextFillColor;
                const warnaPakai = (isiTeks && isiTeks !== "rgba(0, 0, 0, 0)") ? isiTeks : g.color;

                daftarTeks.push({
                    teks: t,
                    warna: warnaPakai,
                    warnaAsli: g.color,
                    latar: latarPekat,
                    ukuran,
                    tebal,
                    kelas: String(el.className || "").slice(0, 34)
                });
            }

            return { daftarTeks: daftarTeks.slice(0, 400), daftarLatar: [...daftarLatar] };
        });

        // Hitung kontras di luar halaman
        const gagal = [];
        for (const t of h.daftarTeks) {
            const fg = urai(t.warna);
            const bg = urai(t.latar);
            if (!fg || !bg) continue;
            if (fg[3] < 0.5) continue;

            const r = rasio(fg, bg);
            // Ambang WCAG: 3:1 untuk teks besar, 4,5:1 untuk teks normal
            const ambang = (t.ukuran >= 24 || (t.ukuran >= 18.66 && t.tebal)) ? 3.0 : 4.5;

            if (r < ambang) {
                gagal.push({ ...t, rasio: Math.round(r * 100) / 100, ambang });
            }
        }

        const menyimpang = h.daftarLatar.filter((w) => !keluargaAmber(urai(w)));

        console.log(`\n  ═══ TAB ${tab.toUpperCase()} — HALAMAN LOKAL ═══\n`);
        console.log(`  teks diperiksa        : ${h.daftarTeks.length}`);
        console.log(`  warna latar unik      : ${h.daftarLatar.length}`);
        console.log(`  latar menyimpang      : ${menyimpang.length} ${menyimpang.length === 0 ? "✅" : "❌"}`);
        if (menyimpang.length) menyimpang.slice(0, 6).forEach((w) => console.log(`      ${w}`));
        console.log(`  kontras di bawah ambang: ${gagal.length} ${gagal.length === 0 ? "✅" : "❌"}`);

        gagal.sort((a, b) => a.rasio - b.rasio).slice(0, 8).forEach((g) =>
            console.log(`      ${String(g.rasio).padStart(5)}:1 (min ${g.ambang})  "${g.teks.slice(0, 34)}"  ${g.warna} di ${g.latar}`));

        await page.close();
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
