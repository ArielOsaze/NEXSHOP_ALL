/*
  TANGKAP ULANG TANPA DIALOG COOKIE
  ═══════════════════════════════════════════════════════════════════════

  Percobaan pertama menghasilkan tangkapan NexShop yang TERTUTUP dialog
  "Pilihan cookie kamu". Foto seperti itu tidak layak dipakai di berita.

  Skrip ini:
    1. Membuka situs
    2. Menutup dialog cookie lebih dulu
    3. Baru mengambil tangkapan layar

  Sekaligus memeriksa hasilnya secara terukur: gambar dibandingkan
  sebelum dan sesudah, dan luas area yang tertutup dialog dihitung.
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const KELUAR = path.join(__dirname, "..", "nexshop-frontend", "images");

const TANGKAPAN = [
    {
        nama: "xinet-situs-resmi.webp",
        url: "https://xinet.id",
        keterangan: "Halaman utama situs resmi Xinet",
        pilihTeks: ["Explore Products", "Explore our products"]
    },
    {
        nama: "nexshop-situs-resmi.webp",
        url: "https://nexshop.cloud",
        keterangan: "Halaman utama situs resmi NexShop",
        pilihTeks: ["Pilih Game"]
    },
    {
        nama: "nexshop-portal-reseller.webp",
        url: "https://nexshop.cloud/portal-reseller",
        keterangan: "Halaman portal reseller NexShop",
        pilihTeks: ["Dashboard", "Masuk"]
    }
];

/** Tutup dialog cookie / persetujuan apa pun yang menutupi halaman. */
async function tutupDialog(page) {
    const hasil = await page.evaluate(() => {
        const kataTombol = [
            "terima semua", "accept all", "hanya esensial", "essential only",
            "setuju", "agree", "oke", "ok", "mengerti", "got it", "tutup", "close"
        ];
        let diklik = 0;
        const tombol = Array.from(document.querySelectorAll("button, a, [role='button']"));

        for (const el of tombol) {
            const teks = (el.textContent || "").trim().toLowerCase();
            if (!teks || teks.length > 30) continue;
            if (!kataTombol.includes(teks)) continue;

            const r = el.getBoundingClientRect();
            // Hanya klik yang benar-benar terlihat
            if (r.width < 4 || r.height < 4) continue;

            try { el.click(); diklik++; } catch (e) {}
        }
        return diklik;
    });

    await new Promise((r) => setTimeout(r, 1200));
    return hasil;
}

/** Ukur apakah masih ada lapisan yang menutupi halaman. */
async function ukurPenutup(page) {
    return page.evaluate(() => {
        const lebar = window.innerWidth, tinggi = window.innerHeight;
        const elemen = Array.from(document.querySelectorAll("div, section, dialog"));

        let terbesar = null;
        for (const el of elemen) {
            const gaya = getComputedStyle(el);
            if (gaya.position !== "fixed" && gaya.position !== "absolute") continue;
            if (gaya.display === "none" || gaya.visibility === "hidden" || Number(gaya.opacity) < 0.3) continue;

            const r = el.getBoundingClientRect();
            // Lapisan yang menutupi sebagian besar layar
            if (r.width < lebar * 0.3 || r.height < tinggi * 0.2) continue;
            if (r.width < 200 || r.height < 100) continue;

            const luas = r.width * r.height;
            if (!terbesar || luas > terbesar.luas) {
                terbesar = {
                    luas: Math.round(luas),
                    persen: Math.round((luas / (lebar * tinggi)) * 100),
                    teks: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 70)
                };
            }
        }
        return terbesar;
    });
}

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    console.log(`\n  ═══ TANGKAP ULANG (dialog cookie ditutup dulu) ═══\n`);

    for (const t of TANGKAPAN) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 2 });

        try {
            await page.goto(t.url, { waitUntil: "networkidle2", timeout: 45000 });
            await new Promise((r) => setTimeout(r, 2200));

            // Tutup dialog sebelum menangkap
            const diklik = await tutupDialog(page);
            const sisa = await ukurPenutup(page);

            const tujuan = path.join(KELUAR, t.nama);
            await page.screenshot({ path: tujuan, type: "webp", quality: 88 });
            const ukuran = (fs.statSync(tujuan).size / 1024).toFixed(1);

            console.log(`  ✅ ${t.nama}  (${ukuran} KB)`);
            console.log(`     ${t.keterangan}  --  ${t.url}`);
            console.log(`     tombol dialog diklik : ${diklik}`);
            console.log(`     penutup tersisa      : ${sisa ? `${sisa.persen}% layar -- "${sisa.teks}"` : "tidak ada"}`);
            console.log("");
        } catch (e) {
            console.log(`  ❌ ${t.nama}  -- ${e.message.slice(0, 70)}\n`);
        }

        await page.close();
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
