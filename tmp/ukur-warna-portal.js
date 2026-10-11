/*
  UKUR SEMUA WARNA DI HALAMAN PORTAL RESELLER
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "warnanya jelek gaenak diliat begitu juga dashboard resellernya"

  TEMUAN PEMERIKSA GAMBAR:
    Ada TIGA warna aksen yang bertabrakan:
      - amber/oranye  : tab aktif, tombol utama
      - hijau         : kotak pemberitahuan "Success!"
      - biru          : kotak info "Akun portal terpisah"
    Palet yang disepakati hanya AMBER.

  Yang diukur: SEMUA warna latar & warna teks yang benar-benar dipakai
  elemen terlihat, lalu dikelompokkan. Yang bukan keluarga amber/hangat
  ditandai sebagai penyimpangan.
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";

/** Ubah "rgb(r, g, b)" / "rgba(...)" jadi angka. */
function urai(w) {
    const m = String(w).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const b = m[1].split(",").map((x) => parseFloat(x.trim()));
    return { r: b[0], g: b[1], b: b[2], a: b.length > 3 ? b[3] : 1 };
}

/** Apakah warna ini keluarga amber/hangat? */
function keluargaAmber(c) {
    if (!c) return false;
    if (c.a < 0.08) return true;        // nyaris tembus pandang = netral
    const { r, g, b } = c;
    const maks = Math.max(r, g, b), min = Math.min(r, g, b);
    const selisih = maks - min;

    if (selisih < 22) return true;      // abu-abu / netral
    if (r >= g && g >= b) return true;  // r >= g >= b = keluarga hangat (merah/oranye/amber/kuning)
    return false;                        // hijau, biru, ungu, dsb
}

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    for (const tab of ["masuk", "daftar"]) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });

        await page.goto(`${BASE}/portal-reseller`, { waitUntil: "networkidle2", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 2200));

        await page.evaluate(() => {
            document.querySelectorAll("button, a").forEach((el) => {
                const t = (el.textContent || "").trim().toLowerCase();
                if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
            });
        });
        await new Promise((r) => setTimeout(r, 900));

        if (tab === "daftar") {
            await page.evaluate(() => {
                for (const el of document.querySelectorAll("button, a, [role='tab'], div[onclick]")) {
                    const t = (el.textContent || "").trim().toLowerCase();
                    if (t.includes("daftar baru") || t.includes("kyc")) { el.click(); return; }
                }
            });
            await new Promise((r) => setTimeout(r, 2200));
        }

        const warna = await page.evaluate(() => {
            const tampil = (el) => {
                const r = el.getBoundingClientRect();
                const g = getComputedStyle(el);
                return r.width > 6 && r.height > 6 && g.display !== "none" &&
                    g.visibility !== "hidden" && parseFloat(g.opacity) > 0.1;
            };

            const latar = {};
            const teks = {};

            for (const el of [...document.querySelectorAll("*")]) {
                if (!tampil(el)) continue;

                const g = getComputedStyle(el);
                const r = el.getBoundingClientRect();
                const luas = Math.round(r.width * r.height);
                if (luas < 200) continue;

                const t = (el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 34);
                const kelas = String(el.className || "").slice(0, 40);

                // Warna latar
                const bg = g.backgroundColor;
                if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
                    if (!latar[bg]) latar[bg] = { jumlah: 0, contoh: [], luas: 0 };
                    latar[bg].jumlah++;
                    latar[bg].luas += luas;
                    if (latar[bg].contoh.length < 3 && t) latar[bg].contoh.push(`${t} <${kelas}>`);
                }

                // Warna teks (hanya elemen yang benar-benar memuat teks langsung)
                if (t.length > 3) {
                    const punyaAnakTeks = [...el.childNodes].some(
                        (n) => n.nodeType === 3 && n.textContent.trim().length > 3);
                    if (punyaAnakTeks) {
                        const fg = g.color;
                        if (!teks[fg]) teks[fg] = { jumlah: 0, contoh: [] };
                        teks[fg].jumlah++;
                        if (teks[fg].contoh.length < 3) teks[fg].contoh.push(`${t} <${kelas}>`);
                    }
                }
            }

            return { latar, teks };
        });

        console.log(`\n\n  ${"═".repeat(64)}`);
        console.log(`  ══ TAB ${tab.toUpperCase()} — WARNA YANG DIPAKAI`);
        console.log(`  ${"═".repeat(64)}`);

        const urutLatar = Object.entries(warna.latar).sort((a, b) => b[1].luas - a[1].luas);
        const nyimpangLatar = urutLatar.filter(([w]) => !keluargaAmber(urai(w)));
        const nyimpangTeks = Object.entries(warna.teks).filter(([w]) => !keluargaAmber(urai(w)));

        console.log(`\n  ── WARNA LATAR (${urutLatar.length} macam) ──`);
        urutLatar.slice(0, 12).forEach(([w, d]) => {
            const tanda = keluargaAmber(urai(w)) ? "  " : "❌";
            console.log(`  ${tanda} ${w.padEnd(26)} dipakai ${String(d.jumlah).padStart(3)}x  luas ${d.luas}px²`);
            if (d.contoh[0]) console.log(`       ${d.contoh[0].slice(0, 58)}`);
        });

        console.log(`\n  ── WARNA TEKS (${Object.keys(warna.teks).length} macam) ──`);
        const urutTeks = Object.entries(warna.teks).sort((a, b) => b[1].jumlah - a[1].jumlah);
        urutTeks.slice(0, 10).forEach(([w, d]) => {
            const tanda = keluargaAmber(urai(w)) ? "  " : "❌";
            console.log(`  ${tanda} ${w.padEnd(26)} dipakai ${String(d.jumlah).padStart(3)}x`);
            if (d.contoh[0]) console.log(`       ${d.contoh[0].slice(0, 58)}`);
        });

        console.log(`\n  ══ PENYIMPANGAN DARI PALET AMBER ══`);
        console.log(`  warna latar menyimpang : ${nyimpangLatar.length}`);
        console.log(`  warna teks menyimpang  : ${nyimpangTeks.length}`);
        if (nyimpangLatar.length) {
            console.log(`\n  LATAR yang harus diperbaiki:`);
            nyimpangLatar.slice(0, 8).forEach(([w, d]) => {
                console.log(`    ${w}`);
                d.contoh.forEach((c) => console.log(`        ${c.slice(0, 56)}`));
            });
        }
        if (nyimpangTeks.length) {
            console.log(`\n  TEKS yang harus diperbaiki:`);
            nyimpangTeks.slice(0, 8).forEach(([w, d]) => {
                console.log(`    ${w}`);
                d.contoh.forEach((c) => console.log(`        ${c.slice(0, 56)}`));
            });
        }

        await page.close();
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
