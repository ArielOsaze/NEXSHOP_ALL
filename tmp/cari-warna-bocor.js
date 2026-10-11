/*
  CARI WARNA BOCOR DI PORTAL: GARIS TEPI, IKON, BAYANGAN
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "warnanya jelek gaenak diliat begitu juga dashboard resellernya"

  ALASAN PEMERIKSAAN INI:
    Halaman portal memuat 18 berkas CSS, termasuk:
        style.css              (322 warna cyan/hijau)
        marketplace-theme.css
        inline-styles.css
    Sebagian besar warnanya kalah oleh CSS portal, tapi SEBAGIAN BISA
    BOCOR lewat properti yang belum diperiksa:
        - border / outline
        - fill & stroke ikon SVG
        - box-shadow
        - latar gradien (background-image)

  Yang diperiksa: SEMUA properti warna dari SETIAP elemen terlihat,
  lalu dicari yang bukan keluarga amber.
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud/portal-reseller";

function urai(w) {
    if (!w || w === "none" || w === "transparent") return null;
    const m = String(w).match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/g);
    if (!m) return null;
    return m.map((x) => {
        const mm = x.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
        return [+mm[1], +mm[2], +mm[3], mm[4] !== undefined ? +mm[4] : 1];
    });
}

function keluargaAmber(c) {
    if (!c) return true;
    if (c[3] < 0.10) return true;
    const maks = Math.max(c[0], c[1], c[2]), min = Math.min(c[0], c[1], c[2]);
    if (maks - min < 25) return true;      // netral
    return c[0] >= c[1] && c[1] >= c[2];   // hangat
}

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    for (const [nama, siapkan] of [
        ["MASUK", null],
        ["DAFTAR", "daftar"],
        ["DASHBOARD", "dash"]
    ]) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });

        await page.goto(BASE, { waitUntil: "networkidle2", timeout: 45000 });
        await new Promise((r) => setTimeout(r, 2200));

        await page.evaluate(() => {
            document.querySelectorAll("button, a").forEach((el) => {
                const t = (el.textContent || "").trim().toLowerCase();
                if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
            });
        });
        await new Promise((r) => setTimeout(r, 900));

        if (siapkan === "daftar") {
            await page.evaluate(() => {
                for (const el of document.querySelectorAll("button, a, [role='tab']")) {
                    const t = (el.textContent || "").trim().toLowerCase();
                    if (t.includes("daftar baru") || t.includes("kyc")) { el.click(); return; }
                }
            });
            await new Promise((r) => setTimeout(r, 2200));
        } else if (siapkan === "dash") {
            await page.evaluate(() => {
                const a = document.getElementById("sectionAuth");
                if (a) a.style.display = "none";
                const d = document.getElementById("sectionDashboard");
                if (d) { d.removeAttribute("hidden"); d.style.display = ""; }
            });
            await new Promise((r) => setTimeout(r, 1800));
        }

        const h = await page.evaluate(() => {
            // Fungsi ini harus ada DI DALAM evaluate karena berjalan di browser
            const uraiW = (w) => {
                if (!w || w === "none" || w === "transparent") return null;
                const m = String(w).match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/g);
                if (!m) return null;
                return m.map((x) => {
                    const mm = x.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
                    return [+mm[1], +mm[2], +mm[3], mm[4] !== undefined ? +mm[4] : 1];
                });
            };
            const hangat = (c) => {
                if (!c) return true;
                if (c[3] < 0.10) return true;
                const maks = Math.max(c[0], c[1], c[2]), min = Math.min(c[0], c[1], c[2]);
                if (maks - min < 25) return true;
                return c[0] >= c[1] && c[1] >= c[2];
            };

            const tampil = (el) => {
                const r = el.getBoundingClientRect();
                const g = getComputedStyle(el);
                return r.width > 6 && r.height > 6 && g.display !== "none" &&
                    g.visibility !== "hidden" && parseFloat(g.opacity) > 0.15;
            };

            const temuan = [];

            for (const el of [...document.querySelectorAll("*")]) {
                if (!tampil(el)) continue;
                const g = getComputedStyle(el);

                const nilai = {
                    "border": g.borderColor,
                    "border-atas": g.borderTopColor,
                    "border-bawah": g.borderBottomColor,
                    "border-kiri": g.borderLeftColor,
                    "border-kanan": g.borderRightColor,
                    "outline": g.outlineColor,
                    "fill": g.fill,
                    "stroke": g.stroke,
                    "bayangan": g.boxShadow,
                    "latar-gambar": g.backgroundImage,
                    "teks": (g.webkitTextFillColor && g.webkitTextFillColor !== "rgba(0, 0, 0, 0)") ? g.webkitTextFillColor : g.color
                };

                for (const [nama2, w] of Object.entries(nilai)) {
                    if (!w || w === "none" || w === "rgba(0, 0, 0, 0)") continue;

                    const daftar = uraiW(w);
                    if (!daftar) continue;

                    for (const c of daftar) {
                        if (hangat(c)) continue;

                        temuan.push({
                            properti: nama2,
                            warna: `rgb(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])})${c[3] < 1 ? " a" + c[3] : ""}`,
                            tag: el.tagName.toLowerCase(),
                            kelas: String(el.className || "").slice(0, 40),
                            id: el.id || "",
                            teks: (el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 34),
                            ukuran: Math.round(el.getBoundingClientRect().width) + "x" + Math.round(el.getBoundingClientRect().height)
                        });
                    }
                }
            }

            // Gabungkan yang sama
            const peta = new Map();
            for (const t of temuan) {
                const kunci = `${t.properti}|${t.warna}`;
                if (!peta.has(kunci)) peta.set(kunci, { ...t, jumlah: 0, contoh: [] });
                const x = peta.get(kunci);
                x.jumlah++;
                if (x.contoh.length < 3) x.contoh.push(`${t.teks || "(tanpa teks)"} <${t.kelas || t.tag}> ${t.ukuran}`);
            }

            return [...peta.values()].sort((a, b) => b.jumlah - a.jumlah);
        });

        console.log(`\n  ═══ ${nama} — WARNA BOCOR ═══\n`);

        if (!h.length) {
            console.log(`  ✅ TIDAK ADA warna di luar palet amber\n`);
        } else {
            console.log(`  ❌ ${h.length} jenis warna di luar palet amber:\n`);
            h.slice(0, 14).forEach((t) => {
                console.log(`  ${t.properti.padEnd(13)} ${t.warna.padEnd(22)} ${String(t.jumlah).padStart(3)}x`);
                t.contoh.forEach((c) => console.log(`       ${c.slice(0, 62)}`));
            });
        }

        await page.close();
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
