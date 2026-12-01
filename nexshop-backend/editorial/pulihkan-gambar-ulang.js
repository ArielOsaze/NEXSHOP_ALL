const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { fetchBuffer, normalizePhoto, decodeUrl } = require("./lib-gambar-berita");

const AKAR = path.resolve(__dirname, "..", "..");
const FOLDER_IMAGES = path.join(AKAR, "nexshop-frontend", "images");

function commonsFilePath(filePage) {
    const judul = decodeURIComponent(filePage.split("/wiki/").pop() || "");
    return "https://commons.wikimedia.org/wiki/Special:FilePath/" + encodeURIComponent(judul) + "?width=1400";
}

async function unduhTahan(url) {
    let terakhir;
    for (let putaran = 0; putaran < 4; putaran += 1) {
        try {
            const buffer = await fetchBuffer(url, { imageOnly: true, timeout: 45000, retries: 0 });
            const meta = await sharp(buffer).metadata();
            return { buffer, width: meta.width || 0, height: meta.height || 0 };
        } catch (e) {
            terakhir = e;
            const pesan = String(e.message || "");
            const tunggu = /429/.test(pesan) ? 6000 * (putaran + 1) : 2500 * (putaran + 1);
            await new Promise(r => setTimeout(r, tunggu));
        }
    }
    throw terakhir;
}

(async () => {
    const hilang = JSON.parse(fs.readFileSync(path.join(AKAR, "tmp", "gambar-hilang.json"), "utf8"));
    const laporan = [];
    let sukses = 0;
    let gagal = 0;

    for (const row of hilang) {
        const tujuan = path.join(FOLDER_IMAGES, row.file);
        if (fs.existsSync(tujuan)) continue;
        if (!row.src || !/commons\.wikimedia\.org\/wiki\/File:/.test(row.src)) continue;

        try {
            const hasil = await unduhTahan(commonsFilePath(row.src));
            let output;
            if (hasil.width >= 480 && hasil.height >= 270) {
                output = (await normalizePhoto(hasil.buffer)).output;
            } else {
                output = await sharp(hasil.buffer).rotate().jpeg({ quality: 88, mozjpeg: true }).toBuffer();
            }
            fs.writeFileSync(tujuan, output);
            sukses += 1;
            laporan.push({ id: row.id, file: row.file, hasil: "dipulihkan", ukuran: hasil.width + "x" + hasil.height });
            console.log("OK", row.file, hasil.width + "x" + hasil.height);
        } catch (e) {
            gagal += 1;
            laporan.push({ id: row.id, file: row.file, hasil: "gagal: " + e.message });
            console.log("GAGAL", row.file, String(e.message).slice(0, 80));
        }
        await new Promise(r => setTimeout(r, 2200));
    }

    fs.writeFileSync(path.join(AKAR, "tmp", "laporan-pulih-ulang.json"), JSON.stringify(laporan, null, 2));
    console.log("selesai. sukses:", sukses, "gagal:", gagal);
})().catch(e => { console.error(e.stack || e.message); process.exitCode = 1; });
