"use strict";

/**
 * Pulihkan sisa gambar Commons via satu panggilan API batch.
 *
 * Pendekatan per-berkas (FilePath + retry) terus kena 429 setelah beberapa
 * unduhan. API imageinfo menerima hingga 50 judul sekali panggil dan
 * mengembalikan thumburl upload.wikimedia.org, sehingga jumlah request ke
 * Commons turun drastis dan unduhan bisa diberi jeda antarb berkas.
 */

const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { normalizePhoto, decodeUrl } = require("./lib-gambar-berita");

const AKAR = path.resolve(__dirname, "..", "..");
const FOLDER_IMAGES = path.join(AKAR, "nexshop-frontend", "images");
const HILANG = path.join(AKAR, "tmp", "gambar-hilang.json");
const LAPORAN = path.join(AKAR, "tmp", "laporan-commons-batch.json");
const UA = "NexShopEditorial/1.0 (https://nexshop.cloud; editorial@nexshop.cloud) node-fetch";

function tidur(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function panggilApi(judulList) {
    const params = new URLSearchParams({
        action: "query",
        format: "json",
        prop: "imageinfo",
        iiprop: "url",
        iiurlwidth: "1400",
        titles: judulList.join("|"),
    });
    const url = "https://commons.wikimedia.org/w/api.php?" + params.toString();
    for (let attempt = 0; attempt < 5; attempt += 1) {
        const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(40000) });
        if (res.status === 429) {
            const jeda = Number(res.headers.get("retry-after")) * 1000 || 15000 * (attempt + 1);
            console.log(`API 429, tunggu ${jeda} ms`);
            await tidur(jeda);
            continue;
        }
        if (!res.ok) throw new Error("API HTTP " + res.status);
        const data = await res.json();
        const map = new Map();
        for (const page of Object.values((data.query && data.query.pages) || {})) {
            const info = page.imageinfo && page.imageinfo[0];
            map.set(String(page.title || ""), info ? (info.thumburl || info.url) : null);
        }
        return map;
    }
    throw new Error("API tetap 429 setelah 5 percobaan");
}

async function unduh(url) {
    for (let attempt = 0; attempt < 4; attempt += 1) {
        const res = await fetch(url, {
            redirect: "follow",
            headers: { "User-Agent": UA, Accept: "image/*,*/*;q=0.8" },
            signal: AbortSignal.timeout(60000),
        });
        if (res.status === 429) {
            const jeda = Number(res.headers.get("retry-after")) * 1000 || 20000 * (attempt + 1);
            console.log(`unduh 429, tunggu ${jeda} ms`);
            await tidur(jeda);
            continue;
        }
        if (!res.ok) throw new Error("HTTP " + res.status);
        const tipe = String(res.headers.get("content-type") || "");
        if (!tipe.startsWith("image/")) throw new Error("bukan gambar (" + tipe + ")");
        const buffer = Buffer.from(await res.arrayBuffer());
        if (buffer.length < 4096) throw new Error("berkas terlalu kecil");
        return buffer;
    }
    throw new Error("unduh tetap 429 setelah 4 percobaan");
}

function judulDari(filePage) {
    const mentah = filePage.split("/wiki/").pop() || "";
    return decodeURIComponent(mentah).replace(/_/g, " ");
}

(async () => {
    const hilang = JSON.parse(fs.readFileSync(HILANG, "utf8"));
    const sisa = hilang.filter((row) =>
        !fs.existsSync(path.join(FOLDER_IMAGES, row.file)) &&
        /commons\.wikimedia\.org\/wiki\/File:/.test(row.src)
    );
    console.log("sisa commons:", sisa.length);
    if (!sisa.length) return;

    const laporan = [];
    const perJudul = new Map();
    for (const row of sisa) {
        const judul = judulDari(row.src);
        perJudul.set(judul, row);
    }
    const judulList = [...perJudul.keys()];
    const urlMap = new Map();
    for (let i = 0; i < judulList.length; i += 50) {
        const potong = judulList.slice(i, i + 50);
        console.log(`API batch ${i / 50 + 1}: ${potong.length} judul`);
        const hasil = await panggilApi(potong);
        for (const [judul, url] of hasil) urlMap.set(judul, url);
        if (i + 50 < judulList.length) await tidur(8000);
    }

    let sukses = 0;
    let gagal = 0;
    for (const judul of judulList) {
        const row = perJudul.get(judul);
        const url = urlMap.get(judul) || urlMap.get(judul.replace(/_/g, " ")) || null;
        const tujuan = path.join(FOLDER_IMAGES, row.file);
        if (fs.existsSync(tujuan)) { laporan.push({ file: row.file, hasil: "sudah ada" }); continue; }
        if (!url) {
            laporan.push({ file: row.file, judul, hasil: "tidak ditemukan di Commons" });
            gagal += 1;
            continue;
        }
        try {
            const buffer = await unduh(url);
            const meta = await sharp(buffer).metadata();
            const lebar = meta.width || 0;
            const tinggi = meta.height || 0;
            let output;
            if (lebar >= 480 && tinggi >= 270) {
                output = (await normalizePhoto(buffer)).output;
            } else {
                output = await sharp(buffer).rotate().jpeg({ quality: 88, mozjpeg: true }).toBuffer();
            }
            fs.writeFileSync(tujuan, output);
            laporan.push({ file: row.file, judul, hasil: "ok", ukuran: `${lebar}x${tinggi}` });
            sukses += 1;
            console.log(`OK ${row.file} ${lebar}x${tinggi}`);
        } catch (e) {
            laporan.push({ file: row.file, judul, hasil: "gagal: " + e.message });
            gagal += 1;
            console.log(`GAGAL ${row.file}: ${e.message}`);
        }
        await tidur(2500);
    }

    fs.writeFileSync(LAPORAN, JSON.stringify(laporan, null, 2));
    console.log(`selesai: sukses ${sukses}, gagal ${gagal}, laporan ${LAPORAN}`);
})().catch((e) => { console.error(e); process.exit(1); });
