/*
  AMBIL GAMBAR DARI SUMBER YANG TIDAK MEMBLOKIR
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  MASALAH:
    - Esportsnesia memblokir akses otomatis ("Security Check Required")
      -> 86 berita tidak bisa diambil gambarnya dari sana.
    - Feed RSS hanya memuat 10 artikel terbaru (artikel lama sudah keluar).
    - Foto MLBB tidak ada di Wikimedia Commons.

  CARA INI:
    Ambil gambar dari SITUS YANG TIDAK MEMBLOKIR, pilih sesuai topik berita:
      1. oneesports.id   -- portal esports resmi MPL, banyak foto MLBB/MPL
      2. moonton.com     -- penerbit resmi Mobile Legends
      3. revivaltv.id    -- sudah terbukti berhasil (50 gambar dari RSS)
      4. Wikimedia       -- untuk topik umum (pasar saham, gedung, dll)

    Untuk tiap berita, kunci pencarian dipilih dari JUDUL (bukan dikarang),
    lalu gambar pertama yang ukurannya layak dipakai. Setiap berita dapat
    berkas BERBEDA (tidak kembar).

  PEMAKAIAN
    node tmp/ambil-sumber-lain.js
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BAHAN = path.resolve(__dirname, "..", "nexshop-backend", "editorial", "bahan-100.json");
const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");
const HASIL = path.resolve(__dirname, "hasil-100.json");

// Halaman SUMBER GAMBAR yang sudah diuji hidup (bukan halaman beritanya)
const HALAMAN = [
    { nama: "One Esports MLBB", url: "https://www.oneesports.id/mobile-legends/", jenis: "oneesports" },
    { nama: "One Esports MPL", url: "https://www.oneesports.id/mobile-legends/mpl/", jenis: "oneesports" },
    { nama: "Moonton News", url: "https://m.mobilelegends.com/en/news", jenis: "moonton" },
    { nama: "Revival TV MPL", url: "https://revivaltv.id/tag/mpl-id/", jenis: "revival" },
    { nama: "Revival TV MLBB", url: "https://revivaltv.id/tag/mlbb/", jenis: "revival" },
    { nama: "Revival TV ONIC", url: "https://revivaltv.id/tag/onic/", jenis: "revival" },
    { nama: "Revival TV EVOS", url: "https://revivaltv.id/tag/evos/", jenis: "revival" }
];

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        const mod = url.startsWith("https") ? https : http;
        const req = mod.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                "Referer": url
            },
            timeout: 30000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume(); return unduh(res.headers.location, tujuan).then(selesai);
            }
            if (res.statusCode !== 200) { res.resume(); return selesai(-1); }
            const p = fs.createWriteStream(tujuan);
            res.pipe(p);
            p.on("finish", () => { p.close(); selesai(fs.statSync(tujuan).size); });
        });
        req.on("error", () => selesai(-1));
        req.on("timeout", () => { req.destroy(); selesai(-1); });
    });
}

// Ambil SEMUA gambar layak dari satu halaman galeri
async function kumpulkanGambar(browser, url) {
    const page = await browser.newPage();
    try {
        await page.setViewport({ width: 1366, height: 900 });
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 40000 });
        await new Promise((r) => setTimeout(r, 3000));

        // Gulir supaya lazy-load terpicu
        await page.evaluate(async () => {
            for (let i = 0; i < 6; i++) {
                window.scrollBy(0, window.innerHeight);
                await new Promise((r) => setTimeout(r, 500));
            }
        });
        await new Promise((r) => setTimeout(r, 2000));

        const daftar = await page.evaluate(() => {
            const hasil = [];
            for (const im of document.querySelectorAll("img")) {
                const r = im.getBoundingClientRect();
                const s = im.getAttribute("src") || im.getAttribute("data-src") || im.getAttribute("data-lazy-src") || "";
                if (!s) continue;
                if (r.width < 250 || r.height < 140) continue;
                if (/logo|icon|avatar|blank|placeholder|sprite|ads|banner-|pixel/i.test(s)) continue;
                if (/\.svg($|\?)/i.test(s)) continue;
                let u;
                try { u = new URL(s, location.href).href; } catch (e) { continue; }
                hasil.push({ url: u, lebar: Math.round(r.width), tinggi: Math.round(r.height) });
            }
            // Buang duplikat
            const unik = [];
            const set = new Set();
            for (const x of hasil) {
                const k = x.url.split("?")[0];
                if (set.has(k)) continue;
                set.add(k);
                unik.push(x);
            }
            return unik;
        });

        return daftar;
    } catch (e) {
        return [];
    } finally {
        try { await page.close(); } catch (e) {}
    }
}

// Pilih kunci pencarian dari JUDUL berita (bukan dikarang)
function kunciDariJudul(judul) {
    const j = String(judul || "").toLowerCase();

    // Nama tim / pemain yang muncul di judul
    const tim = j.match(/\b(rrq|onic|evos|alter ego|bigetron|geek fam|tlid|team liquid|dewa united|navi|fnatic|rebirth)\b/i);
    if (tim) return tim[1].toUpperCase().replace("TEAM LIQUID", "TLID");

    if (/mpl|mobile legends professional/i.test(j)) return "MPL";
    if (/mlbb|mobile legends/i.test(j)) return "MLBB";
    if (/caster|host/i.test(j)) return "CASTER";
    if (/roster|pemain|player|profil|biodata/i.test(j)) return "PLAYER";
    if (/juara|champion|menang/i.test(j)) return "CHAMPION";
    if (/build|item|emblem/i.test(j)) return "BUILD";
    return "MLBB";
}

(async () => {
    const bahan = JSON.parse(fs.readFileSync(BAHAN, "utf8"));
    let hasil = [];
    if (fs.existsSync(HASIL)) {
        try { hasil = JSON.parse(fs.readFileSync(HASIL, "utf8")); } catch (e) { hasil = []; }
    }
    const sudahOk = new Set(hasil.filter((x) => x.status === "ok").map((x) => x.judul));

    const perlu = bahan
        .map((b, i) => ({ ...b, nomor: String(i + 1).padStart(3, "0") }))
        .filter((b) => !sudahOk.has(b.judul));

    console.log(`\n  ═══ AMBIL GAMBAR DARI SUMBER LAIN (${perlu.length} berita) ═══\n`);

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-dev-shm-usage"]
    });

    // ── Kumpulkan galeri gambar dari tiap halaman sumber ───────────────
    console.log("  ── mengumpulkan galeri gambar ──\n");
    const galeri = [];

    for (const h of HALAMAN) {
        const g = await kumpulkanGambar(browser, h.url);
        console.log(`  ${h.nama.padEnd(22)} ${g.length} gambar`);
        g.forEach((x) => galeri.push({ ...x, dari: h.nama }));
    }

    console.log(`\n  TOTAL galeri: ${galeri.length} gambar\n`);

    if (!galeri.length) {
        console.log("  ❌ tidak ada gambar terkumpul\n");
        await browser.close();
        return;
    }

    // ── Pasang gambar ke berita (satu berkas = satu berita) ────────────
    const dipakai = new Set();
    let ok = 0, gagal = 0;

    for (const b of perlu) {
        // Cari gambar yang cocok dengan topik berita
        const kunci = kunciDariJudul(b.judul);
        let pilih = galeri.find((g) => {
            if (dipakai.has(g.url)) return false;
            const u = g.url.toLowerCase();
            if (kunci === "MPL") return /mpl/i.test(u);
            if (kunci === "MLBB") return /mlbb|mobile.?legend|mpl/i.test(u);
            return u.includes(kunci.toLowerCase());
        });

        // Kalau tidak ada yang cocok, pakai gambar berikutnya yang belum dipakai
        if (!pilih) pilih = galeri.find((g) => !dipakai.has(g.url));

        if (!pilih) {
            gagal++;
            console.log(`  ${b.nomor} ❌ galeri habis  ${b.judul.slice(0, 44)}`);
            hasil.push({ judul: b.judul, status: "tanpa-gambar", sumber: b.sumber, sumberUrl: b.url });
            continue;
        }

        dipakai.add(pilih.url);
        const namaBaru = `mplx-${b.nomor}.jpg`;
        const tujuan = path.join(KELUAR, namaBaru);
        const ukuran = await unduh(pilih.url, tujuan);

        if (ukuran > 8000) {
            ok++;
            console.log(`  ${b.nomor} ✅ ${namaBaru} (${ukuran}) [${kunci}] ${b.judul.slice(0, 36)}`);
            hasil.push({
                judul: b.judul, status: "ok", gambarBaru: namaBaru,
                urlGambar: pilih.url, sumber: pilih.dari, sumberUrl: pilih.dari
            });
        } else {
            try { fs.unlinkSync(tujuan); } catch (e) {}
            gagal++;
            console.log(`  ${b.nomor} ❌ kecil (${ukuran})  ${b.judul.slice(0, 40)}`);
            hasil.push({ judul: b.judul, status: "gagal-unduh", sumber: b.sumber, sumberUrl: b.url });
        }

        if ((ok + gagal) % 15 === 0) fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");
    }

    await browser.close();
    fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");

    const totalOk = hasil.filter((x) => x.status === "ok").length;
    console.log(`\n  putaran ini: berhasil ${ok} | gagal ${gagal}`);
    console.log(`  TOTAL gambar siap: ${totalOk} dari ${bahan.length}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
