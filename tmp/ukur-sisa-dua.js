/*
  UKUR DUA SISA MASALAH YANG DILAPORKAN PEMERIKSA GAMBAR
  ═══════════════════════════════════════════════════════════════════════

  TEMUAN PEMERIKSA GAMBAR:
    1. "Ada ruang kosong vertikal besar di sisi kiri. Karena form di kanan
       sangat panjang, isi kolom kiri berakhir lebih awal, meninggalkan
       area gelap kosong di bawah 'Saldo & transaksi'."
    2. "Ada ruang kosong mendatar di bagian password: dua kolom password
       berdampingan tetapi tidak mencapai tepi kanan wadah form."

  Keduanya diukur dengan angka supaya tidak menebak:
    - tinggi kolom kiri vs kanan (selisih = ruang kosong)
    - lebar tiap kolom password vs lebar wadahnya
*/

const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    for (const w of [1440, 1366]) {
        const page = await browser.newPage();
        await page.setViewport({ width: w, height: 1000 });

        try {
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

                const layout = document.querySelector(".tv-auth-layout");
                const intro = document.querySelector(".tv-auth-intro");
                const card = document.querySelector(".tv-guest-auth-wrap, .tv-auth-card");

                const tinggi = (el) => (tampil(el) ? Math.round(el.getBoundingClientRect().height) : null);

                // Kolom password: cari isian bertipe password
                const sandi = [...document.querySelectorAll("input[type='password']")];
                const wadahSandi = [];
                for (const inp of sandi) {
                    const kotak = inp.closest("div");
                    if (kotak && tampil(kotak)) {
                        const r = kotak.getBoundingClientRect();
                        wadahSandi.push({ lebar: Math.round(r.width), kiri: Math.round(r.left), kanan: Math.round(r.right) });
                    }
                }

                // Wadah yang memuat kedua isian password
                let wadahPasangan = null;
                if (wadahSandi.length >= 2) {
                    const induk = sandi[0].closest("div")?.parentElement;
                    if (induk && tampil(induk)) {
                        const r = induk.getBoundingClientRect();
                        const anak = [...induk.children].filter(tampil);
                        wadahPasangan = {
                            kelas: String(induk.className || "").slice(0, 40),
                            lebar: Math.round(r.width),
                            kiri: Math.round(r.left),
                            kanan: Math.round(r.right),
                            anak: anak.map((a) => Math.round(a.getBoundingClientRect().width)),
                            sisa: Math.round(r.width - anak.reduce((s, a) => s + a.getBoundingClientRect().width, 0))
                        };
                    }
                }

                // Lebar kartu form sebagai pembanding tepi kanan
                const kartu = card && tampil(card) ? card.getBoundingClientRect() : null;

                return {
                    tinggiIntro: tinggi(intro),
                    tinggiKartu: tinggi(card),
                    selisihTinggi: (tinggi(intro) && tinggi(card)) ? tinggi(card) - tinggi(intro) : null,
                    lebarLayout: layout && tampil(layout) ? Math.round(layout.getBoundingClientRect().width) : null,
                    wadahSandi,
                    wadahPasangan,
                    tepiKananKartu: kartu ? Math.round(kartu.right) : null
                };
            });

            console.log(`\n  ═══ ${w}px ═══`);
            console.log(`  Kolom kiri  (narasi) tinggi : ${h.tinggiIntro}px`);
            console.log(`  Kolom kanan (form)  tinggi : ${h.tinggiKartu}px`);
            console.log(`  Selisih ruang kosong        : ${h.selisihTinggi}px`);

            if (h.wadahPasangan) {
                console.log(`\n  Wadah pasangan password <${h.wadahPasangan.kelas}>`);
                console.log(`    lebar wadah : ${h.wadahPasangan.lebar}px  (kiri ${h.wadahPasangan.kiri} -> kanan ${h.wadahPasangan.kanan})`);
                console.log(`    lebar anak  : ${h.wadahPasangan.anak.join(" + ")}`);
                console.log(`    sisa        : ${h.wadahPasangan.sisa}px`);
                console.log(`    tepi kanan kartu form: ${h.tepiKananKartu}px`);
                console.log(`    celah ke tepi kartu  : ${h.tepiKananKartu - h.wadahPasangan.kanan}px`);
            }
        } catch (e) {
            console.log(`  ❌ ${w}px -- ${e.message.slice(0, 60)}`);
        }

        await page.close();
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
