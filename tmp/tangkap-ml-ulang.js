/*
  TANGKAP ULANG SITUS MOBILE LEGENDS — TUTUP DIALOG DULU
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak foto yg ga tampil dan thumbnail foto berita gada"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  MASALAH TANGKAPAN SEBELUMNYA:
    mobile-legends.webp dan mobile-legends-mobile.webp IDENTIK (beda 0),
    dan isinya hanya POPUP COOKIE + notifikasi kebijakan privasi --
    bukan konten situs. Tidak layak jadi ilustrasi berita.

  CARA MEMPERBAIKI:
    1. Tutup dialog cookie & notifikasi LEBIH AGRESIF (banyak cara)
    2. Tunggu halaman benar-benar tampil
    3. Periksa hasilnya: kalau masih ada kata "cookie"/"privacy policy"
       yang menutupi layar, ULANGI dengan cara lain
    4. Kalau tetap gagal, JANGAN pakai -- lebih baik tanpa gambar

  Sumber yang diambil (Mobile Legends):
    mobilelegends.com       halaman utama
    m.mobilelegends.com/en  versi mobile
    moonton.com             sudah bagus (tribun esports)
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

/** Tutup semua dialog/popup yang menutupi layar. */
async function tutupDialog(page) {
    return page.evaluate(() => {
        let ditutup = 0;

        // 1. Tombol dengan teks tertentu
        const TEKS = ["accept all", "accept", "terima semua", "terima", "setuju",
            "agree", "allow all", "allow", "ok", "got it", "mengerti",
            "reject all", "close", "tutup", "×", "✕", "lanjutkan"];

        for (const el of document.querySelectorAll("button, a[role='button'], [role='button'], input[type='button'], input[type='submit']")) {
            const t = (el.textContent || el.value || "").trim().toLowerCase();
            if (t.length > 0 && t.length < 30 && TEKS.some((x) => t === x || t.startsWith(x))) {
                try { el.click(); ditutup++; } catch (e) {}
            }
        }

        // 2. Elemen dengan kelas/id yang menandakan cookie/consent/modal
        for (const el of document.querySelectorAll("[class*='cookie'], [id*='cookie'], [class*='consent'], [id*='consent'], [class*='gdpr'], [class*='privacy'], [class*='modal'], [class*='popup'], [class*='overlay'], [class*='notification']")) {
            const g = getComputedStyle(el);
            if (g.display === "none") continue;
            // Sembunyikan kalau menutupi layar
            const r = el.getBoundingClientRect();
            if (r.width > window.innerWidth * 0.3 && r.height > 80) {
                try { el.style.display = "none"; ditutup++; } catch (e) {}
            }
        }

        // 3. Buang elemen yang menempel di atas dengan z-index tinggi
        for (const el of document.querySelectorAll("div, section, aside")) {
            const g = getComputedStyle(el);
            const z = parseInt(g.zIndex) || 0;
            if (z < 1000) continue;
            const r = el.getBoundingClientRect();
            if (r.width > window.innerWidth * 0.3 && r.height > 100 && g.position === "fixed") {
                try { el.style.display = "none"; ditutup++; } catch (e) {}
            }
        }

        return ditutup;
    });
}

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars", "--window-size=1440,900"]
    });

    console.log(`\n  ═══ TANGKAP ULANG SITUS MOBILE LEGENDS ═══\n`);

    for (const [nama, url] of TARGET) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

        try {
            await page.goto(url, { waitUntil: "networkidle2", timeout: 50000 });
            await new Promise((r) => setTimeout(r, 4000));

            // Tutup dialog 3 kali dengan jeda
            let total = 0;
            for (let i = 0; i < 3; i++) {
                total += await tutupDialog(page);
                await new Promise((r) => setTimeout(r, 1500));
            }
            console.log(`  [${nama}] ${total} dialog ditutup`);

            // Periksa: apakah layar masih tertutup popup?
            const masihTertutup = await page.evaluate(() => {
                const teks = (document.body.innerText || "").toLowerCase();
                const adaCookie = /accept cookies|privacy policy update|cookie|kebijakan privasi/i.test(teks);
                // Hitung elemen yang menutupi layar
                let penutup = 0;
                for (const el of document.querySelectorAll("div, section")) {
                    const g = getComputedStyle(el);
                    if (g.display === "none" || g.visibility === "hidden") continue;
                    if (g.position !== "fixed" && g.position !== "absolute") continue;
                    const r = el.getBoundingClientRect();
                    if (r.width > window.innerWidth * 0.5 && r.height > window.innerHeight * 0.4 && (parseInt(g.zIndex) || 0) > 100) penutup++;
                }
                return { adaCookie, penutup, panjangTeks: (document.body.innerText || "").trim().length };
            });

            console.log(`      teks halaman: ${masihTertutup.panjangTeks} kar, penutup layar: ${masihTertutup.penutup}, ada kata cookie: ${masihTertutup.adaCookie}`);

            // Simpan sementara untuk diperiksa
            const sementara = path.join(process.cwd(), "tmp", nama.replace(".webp", "-uji.png"));
            await page.screenshot({ path: sementara, clip: { x: 0, y: 0, width: 1440, height: 810 } });

            // Pindah ke folder images hanya kalau layar sudah bersih
            if (masihTertutup.penutup === 0 && masihTertutup.panjangTeks > 200) {
                const jalur = path.join(FOLDER, nama);
                fs.copyFileSync(sementara, jalur);
                const ukuran = fs.statSync(jalur).size;
                console.log(`      ✅ disimpan: ${nama} (${(ukuran / 1024).toFixed(0)} KB)`);
            } else {
                console.log(`      ❌ layar masih tertutup -- TIDAK dipakai`);
                // Hapus file lama yang isinya popup
                const lama = path.join(FOLDER, nama);
                if (fs.existsSync(lama)) { fs.unlinkSync(lama); console.log(`      🗑️  file lama dihapus`); }
            }
        } catch (e) {
            console.log(`  ❌ [${nama}] ${e.message.slice(0, 60)}`);
        }

        await page.close();
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
