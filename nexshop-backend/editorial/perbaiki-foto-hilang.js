const fs = require("fs");
const path = require("path");
const sb = require("../config/db");
const { collectImageHashes, savePhoto } = require("./lib-gambar-berita");

const MODE_UJI = process.argv[2] === "uji";
const AKAR = path.resolve(__dirname, "..", "..");
const FOLDER_FOTO = MODE_UJI
    ? path.join(AKAR, "tmp", "berita-foto-uji")
    : path.join(AKAR, "nexshop-frontend", "images");
const FOLDER_LAMA = path.join(AKAR, "nexshop-frontend", "images");

function bacaTemuan() {
    const rows = [];
    for (let batch = 1; batch <= 5; batch += 1) {
        const file = path.join(AKAR, "tmp", "image-fix-hasil-" + batch + ".json");
        if (!fs.existsSync(file)) throw new Error("Belum ada " + file);
        rows.push(...JSON.parse(fs.readFileSync(file, "utf8")));
    }
    const map = new Map();
    for (const row of rows) {
        if (row && Number.isInteger(row.id) && !map.has(row.id)) map.set(row.id, row);
    }
    return map;
}

(async () => {
    console.log(MODE_UJI ? "UJI PERBAIKAN FOTO: database tidak diubah" : "PERBAIKI FOTO BERITA");
    const temuan = bacaTemuan();
    const { data: semua, error } = await sb.from("news_articles")
        .select("id,title,slug,image_url,image_source_url,image_credit")
        .eq("status", "published")
        .order("id");
    if (error) throw error;

    const target = semua.filter(row => {
        if (!/^\/images\//.test(row.image_url || "")) return false;
        const file = path.join(AKAR, "nexshop-frontend", row.image_url);
        return !fs.existsSync(file);
    });
    console.log("gambar hilang:", target.length, "temuan riset:", temuan.size);

    const hashes = collectImageHashes(FOLDER_LAMA);
    const urlDipakai = new Set();
    const laporan = [];
    let dipasang = 0;
    let tanpaTemuan = 0;
    let gagal = 0;

    for (const row of target) {
        const hasil = temuan.get(row.id);
        if (!hasil || !hasil.gambar_url) {
            tanpaTemuan += 1;
            laporan.push({ id: row.id, judul: row.title, image_url: row.image_url, hasil: "tanpa foto riset" });
            continue;
        }
        if (urlDipakai.has(hasil.gambar_url)) {
            gagal += 1;
            laporan.push({ id: row.id, judul: row.title, image_url: row.image_url, hasil: "URL foto kembar antarberita" });
            continue;
        }
        const nama = path.basename(row.image_url);
        const tujuan = path.join(FOLDER_FOTO, nama);
        try {
            const disimpan = await savePhoto(hasil.gambar_url, tujuan, hashes);
            if (!disimpan.ok) throw new Error(disimpan.duplicate ? "foto kembar: " + disimpan.duplicate : "gagal unduh");
            urlDipakai.add(hasil.gambar_url);
            if (!MODE_UJI) {
                const kredit = String(hasil.credit || "").trim()
                    || (() => { try { return new URL(hasil.sumber_url).hostname.replace(/^www\./, ""); } catch (_) { return "sumber"; } })();
                const { error: errorUpdate } = await sb.from("news_articles").update({
                    image_alt: row.title,
                    image_credit: "Foto: " + kredit + " — diolah NexShop Editorial",
                    image_source_url: hasil.sumber_url || row.image_source_url,
                    updated_at: new Date().toISOString()
                }).eq("id", row.id);
                if (errorUpdate) throw errorUpdate;
            }
            dipasang += 1;
            laporan.push({ id: row.id, judul: row.title, image_url: row.image_url, hasil: MODE_UJI ? "siap" : "dipasang", sumber_url: hasil.sumber_url, gambar_url: hasil.gambar_url });
            console.log(MODE_UJI ? "SIAP" : "PASANG", row.id, nama);
        } catch (failure) {
            gagal += 1;
            laporan.push({ id: row.id, judul: row.title, image_url: row.image_url, hasil: failure.message, sumber_url: hasil.sumber_url, gambar_url: hasil.gambar_url });
        }
    }

    fs.writeFileSync(path.join(AKAR, "tmp", MODE_UJI ? "laporan-uji-foto.json" : "laporan-perbaiki-foto.json"), JSON.stringify(laporan, null, 2));
    console.log("dipasang/siap:", dipasang, "tanpa temuan:", tanpaTemuan, "gagal:", gagal);
    if (tanpaTemuan || gagal) {
        console.log(laporan.filter(item => item.hasil !== "dipasang" && item.hasil !== "siap").slice(0, 20));
    }
})().catch(error => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
});
