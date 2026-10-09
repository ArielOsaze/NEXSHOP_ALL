/*
  TANGKAP SITUS RESMI UNTUK BERITA YANG BELUM PUNYA FOTO
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "xinet atau nexshop harusnya pake capture web yg berhubungan lah dari
     xinet.id sama nexshop.cloud"
    "gambarnya wajib berkaitan dengan isi berita jika pakai foto gunakan
     credit"

  Prinsip yang dipakai di sini SAMA seperti arahan itu, diperluas ke berita
  lain: kalau berita membahas sebuah perusahaan atau produk, foto yang
  paling berhubungan adalah TANGKAPAN LAYAR halaman resmi perusahaan atau
  produk itu sendiri.

  Contoh:
    berita OpenAI      -> tangkapan openai.com
    berita Gemini      -> tangkapan blog.google / deepmind.google
    berita MPL ID      -> tangkapan situs resmi MPL
    berita Genshin     -> tangkapan situs resmi Genshin
    berita Hostinger   -> tangkapan hostinger.com

  Ini foto ASLI (bukan hasil generate), berhubungan langsung dengan isi
  berita, dan sumbernya jelas sehingga kreditnya bisa ditulis dengan benar.

  Hasilnya disimpan ke nexshop-frontend/images/ supaya disajikan dari
  server sendiri, bukan bergantung layanan luar.
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const KELUAR = path.join(__dirname, "..", "nexshop-frontend", "images");

const TANGKAPAN = [
    // ── Xinet & NexShop: masing-masing berita dapat gambar berbeda ──
    { nama: "xinet-produk.webp", url: "https://xinet.id/products", ket: "Halaman produk Xinet" },

    // ── Perusahaan teknologi: halaman resminya sendiri ──
    { nama: "openai-situs.webp", url: "https://openai.com", ket: "Situs resmi OpenAI" },
    { nama: "google-gemini.webp", url: "https://deepmind.google/technologies/gemini/", ket: "Halaman resmi Google Gemini" },
    { nama: "microsoft-situs.webp", url: "https://www.microsoft.com/en-us/surface", ket: "Halaman resmi Microsoft Surface" },
    { nama: "hostinger-situs.webp", url: "https://www.hostinger.com", ket: "Situs resmi Hostinger" },
    { nama: "anthropic-situs.webp", url: "https://www.anthropic.com", ket: "Situs resmi Anthropic" },
    { nama: "xendit-situs.webp", url: "https://www.xendit.co", ket: "Situs resmi Xendit" },
    { nama: "sony-playstation.webp", url: "https://www.playstation.com", ket: "Situs resmi PlayStation" },
    { nama: "rockstar-situs.webp", url: "https://www.rockstargames.com", ket: "Situs resmi Rockstar Games" },
    { nama: "samsung-situs.webp", url: "https://www.samsung.com/id/smartphones/", ket: "Halaman resmi Samsung Galaxy" },
    { nama: "apple-situs.webp", url: "https://www.apple.com/id/", ket: "Situs resmi Apple Indonesia" },
    { nama: "vinfast-situs.webp", url: "https://vinfastauto.co.id", ket: "Situs resmi VinFast Indonesia" },
    { nama: "genshin-situs.webp", url: "https://genshin.hoyoverse.com/id/", ket: "Situs resmi Genshin Impact" },

    // ── Esports: situs resmi liga & penyelenggara ──
    { nama: "mpl-indonesia.webp", url: "https://mpl.id", ket: "Situs resmi MPL Indonesia" },
    { nama: "moonton-situs.webp", url: "https://www.moonton.com", ket: "Situs resmi MOONTON Games" },
    { nama: "komdigi-situs.webp", url: "https://www.komdigi.go.id", ket: "Situs resmi Kementerian Komunikasi dan Digital" }
];

/** Tutup dialog cookie / persetujuan apa pun yang menutupi halaman. */
async function tutupDialog(page) {
    const diklik = await page.evaluate(() => {
        const kata = ["terima semua", "accept all", "hanya esensial", "essential only",
            "setuju", "agree", "oke", "ok", "mengerti", "got it", "tutup", "close",
            "allow all", "accept", "saya setuju", "izinkan"];
        let n = 0;
        for (const el of Array.from(document.querySelectorAll("button, a, [role='button']"))) {
            const t = (el.textContent || "").trim().toLowerCase();
            if (!t || t.length > 30 || !kata.includes(t)) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 4 || r.height < 4) continue;
            try { el.click(); n++; } catch (e) {}
        }
        return n;
    });
    await new Promise((r) => setTimeout(r, 1500));
    return diklik;
}

/** Ukur lapisan yang masih menutupi layar. */
async function ukurPenutup(page) {
    return page.evaluate(() => {
        const L = innerWidth, T = innerHeight;
        let besar = null;
        for (const el of Array.from(document.querySelectorAll("div, section, dialog"))) {
            const g = getComputedStyle(el);
            if (g.position !== "fixed" && g.position !== "absolute") continue;
            if (g.display === "none" || g.visibility === "hidden" || Number(g.opacity) < 0.3) continue;
            const r = el.getBoundingClientRect();
            if (r.width < L * 0.35 || r.height < T * 0.25) continue;
            const luas = r.width * r.height;
            if (!besar || luas > besar.luas) besar = { luas, persen: Math.round(luas / (L * T) * 100) };
        }
        return besar ? besar.persen : 0;
    });
}

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    console.log(`\n  ═══ TANGKAP ${TANGKAPAN.length} SITUS RESMI ═══\n`);

    const hasil = [];

    for (const t of TANGKAPAN) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 2 });

        try {
            await page.goto(t.url, { waitUntil: "domcontentloaded", timeout: 40000 });
            await new Promise((r) => setTimeout(r, 3000));

            await tutupDialog(page);
            const penutup = await ukurPenutup(page);

            const tujuan = path.join(KELUAR, t.nama);
            await page.screenshot({ path: tujuan, type: "webp", quality: 86 });

            const kb = (fs.statSync(tujuan).size / 1024).toFixed(1);
            // Halaman yang benar-benar kosong biasanya sangat kecil
            const tanda = penutup > 60 ? "⚠️ " : (kb < 12 ? "⚠️ " : "✅");

            console.log(`  ${tanda}${t.nama.padEnd(26)} ${kb.padStart(6)} KB  penutup ${penutup}%`);
            console.log(`      ${t.ket}`);

            hasil.push({ nama: t.nama, url: t.url, ket: t.ket, kb: Number(kb), penutup });
        } catch (e) {
            console.log(`  ❌ ${t.nama.padEnd(26)} GAGAL -- ${e.message.slice(0, 52)}`);
            hasil.push({ nama: t.nama, url: t.url, ket: t.ket, gagal: e.message.slice(0, 60) });
        }

        await page.close();
    }

    await browser.close();

    fs.writeFileSync(path.join(__dirname, "hasil-tangkapan.json"),
        JSON.stringify(hasil, null, 2), "utf8");

    const ok = hasil.filter((h) => !h.gagal && h.penutup <= 60 && h.kb >= 12).length;
    console.log(`\n  berhasil layak pakai: ${ok} dari ${TANGKAPAN.length}`);
    console.log(`  daftar: tmp/hasil-tangkapan.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
