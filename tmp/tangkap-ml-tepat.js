/*
  TANGKAP SITUS MOBILE LEGENDS — HAPUS POPUP DENGAN TEPAT
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak foto yg ga tampil dan thumbnail foto berita gada"

  DUA KEGAGALAN SEBELUMNYA:
    1. Cara biasa (klik tombol) -> popup tidak tertutup, hasilnya cuma
       "Privacy Policy Update" + "Accept cookies from Moonton"
    2. Cara agresif (hapus SEMUA elemen fixed z-index>50) -> konten
       situsnya IKUT terhapus, layar jadi hitam kosong

  CARA YANG BENAR:
    Hapus HANYA elemen yang teksnya benar-benar berisi pesan cookie/privacy
    DAN ukurannya menutupi layar. Jangan sentuh elemen lain.

    Kriteria tepat:
      - elemen memuat teks "Accept cookies from" ATAU "Privacy Policy Update"
        ATAU "We are updating our Terms"
      - elemen itu ukurannya < 60% layar (popup) atau berupa banner bawah
      - jangan hapus kalau elemen itu wadah utama (memuat > 2000 karakter)

  Setelah dihapus, diperiksa: apakah konten situs masih ada (teks > 3000
  karakter) dan popup sudah hilang.
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FOLDER = path.join(process.cwd(), "nexshop-frontend", "images");

const TARGET = [
    ["mobile-legends.webp", "https://www.mobilelegends.com/"],
    ["mobile-legends-mobile.webp", "https://m.mobilelegends.com/en"]
];

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    console.log(`\n  ═══ TANGKAP SITUS MOBILE LEGENDS (TEPAT) ═══\n`);

    for (const [nama, url] of TARGET) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

        try {
            await page.goto(url, { waitUntil: "networkidle2", timeout: 50000 });
            await new Promise((r) => setTimeout(r, 4500));

            // ── Hapus HANYA elemen popup cookie/privacy ──
            const dihapus = await page.evaluate(() => {
                let n = 0;

                const semua = [...document.querySelectorAll("div, section, aside, form, dialog")];

                for (const el of semua) {
                    if (!el.parentNode) continue;   // sudah dihapus

                    const teks = (el.textContent || "").toLowerCase();
                    const menutupi = /accept cookies from|privacy policy update|we are updating our terms|kebijakan privasi/i.test(teks);

                    if (!menutupi) continue;

                    const panjangTeks = (el.textContent || "").trim().length;

                    // Jangan hapus wadah utama (memuat banyak teks = isi situs)
                    if (panjangTeks > 1500) continue;

                    // Harus benar-benar elemen penutup: fixed/absolute atau punya z-index
                    const g = getComputedStyle(el);
                    const pos = g.position;
                    const z = parseInt(g.zIndex) || 0;
                    const r = el.getBoundingClientRect();

                    const menutupLayar = (pos === "fixed" || pos === "absolute" || z > 10) &&
                        r.width > 200 && r.height > 40;

                    if (!menutupLayar) continue;

                    // Hapus elemen INI saja (bukan induknya)
                    try { el.remove(); n++; } catch (e) {}
                }

                return n;
            });

            console.log(`  [${nama}] ${dihapus} elemen popup dihapus`);
            await new Promise((r) => setTimeout(r, 2000));

            // ── Periksa ──
            const cek = await page.evaluate(() => {
                const t = document.body.innerText || "";
                return {
                    adaPopup: /accept cookies from|privacy policy update|we are updating our terms/i.test(t),
                    panjangTeks: t.trim().length,
                    adaKonten: t.trim().length > 2500
                };
            });

            console.log(`      teks halaman: ${cek.panjangTeks} kar, popup: ${cek.adaPopup ? "MASIH ADA" : "bersih"}`);

            if (cek.adaPopup || !cek.adaKonten) {
                console.log(`      ❌ tidak layak -- TIDAK dipakai`);
                continue;
            }

            const jalur = path.join(FOLDER, nama);
            await page.screenshot({ path: jalur, clip: { x: 0, y: 0, width: 1440, height: 810 } });
            const ukuran = fs.statSync(jalur).size;
            console.log(`      ✅ disimpan: ${nama} (${(ukuran / 1024).toFixed(0)} KB)`);

            // Simpan juga untuk diperiksa
            await page.screenshot({ path: path.join(process.cwd(), "tmp", nama.replace(".webp", "-cek.png")), clip: { x: 0, y: 0, width: 1440, height: 810 } });
        } catch (e) {
            console.log(`  ❌ [${nama}] ${e.message.slice(0, 60)}`);
        }

        await page.close();
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
