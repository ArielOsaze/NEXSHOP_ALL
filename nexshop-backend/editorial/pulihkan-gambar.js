const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { fetchBuffer, normalizePhoto, decodeUrl, hashBuffer } = require("./lib-gambar-berita");

const AKAR = path.resolve(__dirname, "..", "..");
const FOLDER_FRONTEND = path.join(AKAR, "nexshop-frontend");
const FOLDER_IMAGES = path.join(FOLDER_FRONTEND, "images");
const FOLDER_UJI = path.join(AKAR, "tmp", "berita-100-uji");
const HILANG = path.join(AKAR, "tmp", "gambar-hilang.json");
const LAPORAN = path.join(AKAR, "tmp", "laporan-pulih-gambar.json");
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

const KATA_KUNCI_7HARI = {
    "7hari-021.jpg": /Midnight Black/i,
    "7hari-023.jpg": /Kaz Hirai/i,
    "7hari-025.jpg": /AnyPS5/i,
    "7hari-026.jpg": /70 Kota|Merza Fachys/i,
    "7hari-029.jpg": /Karyawan OpenAI Ditangkap|Penyadap/i,
    "7hari-030.jpg": /Amazon.*Terbakar|Sang Paru-Paru/i,
    "7hari-032.jpg": /Media Dunia Bergandeng/i,
    "7hari-034.jpg": /Daftar Wilayah Sudah Masuk Musim Hujan/i,
    "7hari-035.jpg": /AI Bisa Menyebar Lewat Perangkat Rumah/i,
    "7hari-037.jpg": /Kulkas Supermarket/i,
    "7hari-038.jpg": /Gerobak Mungil|Mang Den/i,
    "7hari-045.jpg": /Hwasong-20/i,
    "7hari-046.jpg": /Heart Health Score/i,
    "7hari-047.jpg": /Aurora Menari/i,
    "7hari-048.jpg": /Regulasi Produk Susu|Brad Smith/i,
    "7hari-049.jpg": /Lagu AI dan Bot|Taylor Swift/i,
    "7hari-050.jpg": /15 Wilayah|Berpotensi Hujan Hari Ini/i
};

function bacaKumpulanBahan() {
    const folder = path.join(AKAR, "tmp", "tulis");
    const files = fs.readdirSync(folder).filter(f => f.endsWith(".json")).map(f => path.join(folder, f));
    files.push(path.join(AKAR, "nexshop-backend", "editorial", "bahan-7hari.json"));
    const entries = [];
    for (const file of files) {
        let data;
        try { data = JSON.parse(fs.readFileSync(file, "utf8")); } catch (_) { continue; }
        const arr = Array.isArray(data) ? data : Object.values(data);
        for (const row of arr) {
            if (!row || typeof row !== "object") continue;
            const gambar = decodeUrl(row.gambar || row.gambar_url || row.image_url || row.url_gambar || "");
            if (!/^https?:/.test(gambar) || /\.(webp|gif)$/i.test(gambar.split("?")[0]) === false && false) continue;
            if (!/^https?:/.test(gambar)) continue;
            entries.push({ judul: String(row.judulSumber || row.judul || row.title || ""), gambar });
        }
    }
    return entries;
}

async function unduhGambar(url) {
    const buffer = await fetchBuffer(url, { imageOnly: true, timeout: 30000 });
    const meta = await sharp(buffer).metadata();
    return { buffer, width: meta.width || 0, height: meta.height || 0 };
}

async function ogDariHalaman(url) {
    const halaman = await fetchBuffer(url, { imageOnly: false, timeout: 30000, accept: "text/html,*/*;q=0.8" });
    const html = halaman.toString("utf8");
    const pola = [
        /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
        /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
        /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i
    ];
    for (const p of pola) {
        const m = html.match(p);
        if (m && m[1]) return decodeUrl(m[1]);
    }
    return "";
}

async function dariWikimedia(filePage) {
    const judul = decodeURIComponent(filePage.split("/wiki/").pop() || "");
    const api = "https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&titles=" + encodeURIComponent(judul);
    const response = await fetch(api, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error("commons api " + response.status);
    const data = await response.json();
    const pages = data && data.query && data.query.pages ? Object.values(data.query.pages) : [];
    const info = pages[0] && pages[0].imageinfo && pages[0].imageinfo[0];
    if (!info || !info.url) throw new Error("commons tanpa url");
    return info.url;
}

function naikkanDetik(url) {
    if (!/akcdn\.detik\.net\.id/.test(url)) return null;
    const dasar = url.split("?")[0];
    const besar = dasar.replace(/_169(\.\w+)$/i, "_600$1");
    return besar !== dasar ? besar + "?w=1200&q=90" : dasar;
}

async function simpan(file, urlAwal) {
    const tujuan = path.join(FOLDER_IMAGES, file);
    let url = urlAwal;
    let hasil = null;
    try {
        hasil = await unduhGambar(url);
    } catch (first) {
        const lain = naikkanDetik(url);
        if (lain) {
            url = lain;
            hasil = await unduhGambar(url);
        } else throw first;
    }
    if (hasil.width && hasil.width < 300) {
        const lain = naikkanDetik(url);
        if (lain) {
            const coba = await unduhGambar(lain);
            if (!coba.width || coba.width > hasil.width) { hasil = coba; url = lain; }
        }
    }
    let output;
    if (hasil.width >= 480 && hasil.height >= 270) {
        const normal = await normalizePhoto(hasil.buffer);
        output = normal.output;
    } else {
        output = await sharp(hasil.buffer).rotate().jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    }
    fs.mkdirSync(path.dirname(tujuan), { recursive: true });
    fs.writeFileSync(tujuan, output);
    return { bytes: output.length, width: hasil.width, height: hasil.height, url };
}

(async () => {
    const hilang = JSON.parse(fs.readFileSync(HILANG, "utf8"));
    const bahan = bacaKumpulanBahan();
    const laporan = [];
    let sukses = 0;
    let gagal = 0;
    let dariUji = 0;

    for (const row of hilang) {
        const tujuan = path.join(FOLDER_IMAGES, row.file);
        if (fs.existsSync(tujuan)) { laporan.push({ ...row, hasil: "sudah ada" }); continue; }

        if (/^berita-20261130-/.test(row.file)) {
            const uji = path.join(FOLDER_UJI, row.file);
            if (fs.existsSync(uji)) {
                fs.copyFileSync(uji, tujuan);
                dariUji += 1; sukses += 1;
                laporan.push({ ...row, hasil: "salin dari foto uji" });
                console.log("COPY", row.file);
                continue;
            }
        }

        let sumber = "";
        const kunci = KATA_KUNCI_7HARI[row.file];
        if (kunci) {
            const hit = bahan.find(b => kunci.test(b.judul));
            if (hit) sumber = hit.gambar;
        }
        if (!sumber && row.src) {
            try {
                if (/commons\.wikimedia\.org\/wiki\/File:/.test(row.src)) sumber = await dariWikimedia(row.src);
                else if (/\.(jpe?g|png|webp|avif)(\?|$)/i.test(row.src)) sumber = row.src;
                else sumber = await ogDariHalaman(row.src);
            } catch (e) {
                laporan.push({ ...row, hasil: "riset gagal: " + e.message });
                gagal += 1;
                console.log("GAGAL-SRC", row.file, e.message);
                continue;
            }
        }
        if (!sumber) {
            laporan.push({ ...row, hasil: "tanpa sumber" });
            gagal += 1;
            console.log("GAGAL-NOSRC", row.file);
            continue;
        }
        try {
            const info = await simpan(row.file, sumber);
            sukses += 1;
            laporan.push({ ...row, hasil: "dipulihkan", dari: info.url, ukuran: info.width + "x" + info.height });
            console.log("OK", row.file, info.width + "x" + info.height, info.url.slice(0, 90));
        } catch (e) {
            gagal += 1;
            laporan.push({ ...row, hasil: "unduh gagal: " + e.message, dari: sumber });
            console.log("GAGAL", row.file, e.message);
        }
        await new Promise(r => setTimeout(r, 150));
    }

    fs.writeFileSync(LAPORAN, JSON.stringify(laporan, null, 2));
    console.log("selesai. sukses:", sukses, "(dari uji:", dariUji + ")", "gagal:", gagal, "total:", hilang.length);
})().catch(e => { console.error(e.stack || e.message); process.exitCode = 1; });
