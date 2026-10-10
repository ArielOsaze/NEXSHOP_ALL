/*
  PASANG GAMBAR FITUR HASIL PENGAMBILAN (umum)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak web yg pake thumbnail foto yg ga nyambung dan kebanyakan
     pake capture web yg bkin aneh itu"

  Skrip ini memasang gambar fitur yang sudah diambil oleh:
    tmp/ambil-gambar-capture.js  -> tmp/hasil-gambar-capture.json
    tmp/ambil-gambar-66.js       -> tmp/hasil-gambar-66.json

  PEMAKAIAN
    node pasang-gambar.js <berkas.json> uji
    node pasang-gambar.js <berkas.json>
*/

const fs = require("fs");
const path = require("path");
const L = require("./lib-berita.js");

const ARG = process.argv.slice(2);
const BERKAS = ARG[0];
const MODE_UJI = ARG.includes("uji");

(async () => {
    console.log(`\n  ═══ PASANG GAMBAR FITUR ═══\n`);

    if (!BERKAS || !fs.existsSync(BERKAS)) {
        console.log(`  ❌ berkas tidak ada: ${BERKAS}`);
        console.log(`  pakai: node pasang-gambar.js <berkas.json> [uji]\n`);
        return;
    }

    const hasil = JSON.parse(fs.readFileSync(BERKAS, "utf8"));
    const ok = hasil.filter((x) => x.status === "ok");

    console.log(`  berkas    : ${path.basename(BERKAS)}`);
    console.log(`  mode      : ${MODE_UJI ? "UJI (tidak disimpan)" : "SIMPAN"}`);
    console.log(`  akan ganti: ${ok.length} berita\n`);

    const sb = L.db();

    let sukses = 0, gagal = 0;

    for (const x of ok) {
        const kreditBaru = `Foto: ${x.sumber} (${String(x.sumberUrl).replace(/^https?:\/\//, "").slice(0, 58)}) — diolah NexShop Editorial`;

        if (MODE_UJI) {
            console.log(`  [${x.id}] ${x.judul.slice(0, 50)}`);
            console.log(`      -> ${x.gambarBaru}`);
            continue;
        }

        const { error } = await sb.from("news_articles")
            .update({
                image_url: `/images/${x.gambarBaru}`,
                image_credit: kreditBaru,
                image_source_url: x.sumberUrl
            })
            .eq("id", x.id);

        if (error) {
            console.log(`  ❌ [${x.id}] ${error.message.slice(0, 50)}`);
            gagal++;
        } else {
            sukses++;
        }
    }

    if (MODE_UJI) {
        console.log(`\n  (mode uji -- tidak disimpan)\n`);
        return;
    }

    console.log(`\n  berhasil : ${sukses}`);
    console.log(`  gagal    : ${gagal}\n`);

    // ── Verifikasi: hitung ulang foto yang masih mencurigakan ──────────
    const { data: semua } = await sb.from("news_articles").select("id,title,image_url");
    const wiki = (semua || []).filter((x) => String(x.image_url || "").includes("wikimedia"));

    function kata(t) {
        return String(t || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3);
    }
    const UMUM = new Set(["yang", "dan", "dengan", "untuk", "dari", "tidak", "akan", "bisa", "sudah", "lebih", "paling", "juga", "saja", "adalah", "pada", "dalam", "ini", "itu", "kata", "para", "bagi", "oleh", "atau", "karena", "saat", "setelah", "seperti", "jadi", "banyak", "tahun", "hari", "kali", "orang", "anak", "cara", "mulai", "sampai", "hanya", "file", "image", "photo", "jpg", "jpeg", "png", "commons", "wikimedia", "upload", "thumb", "1280px", "the", "and", "with", "for", "from", "this", "that", "will", "have", "mobile", "legends", "bang", "mlbb"]);
    function awalanCocok(a, b) {
        const n = Math.min(5, Math.max(4, Math.min(a.length, b.length) - 1));
        if (a.slice(0, n) === b.slice(0, n)) return true;
        return a.startsWith(b) || b.startsWith(a);
    }

    const mencurigakan = [];
    for (const x of wiki) {
        const nama = decodeURIComponent(String(x.image_url).split("/").pop().replace(/\.[a-z]+$/i, "")).replace(/_/g, " ");
        const kj = kata(x.title), kn = kata(nama);
        let cocok = 0;
        for (const w of kj) {
            if (UMUM.has(w)) continue;
            for (const v of kn) {
                if (UMUM.has(v)) continue;
                if (awalanCocok(w, v)) { cocok++; break; }
            }
        }
        if (cocok === 0) mencurigakan.push(x);
    }

    console.log(`  ═══ SISA FOTO MENCURIGAKAN: ${mencurigakan.length} ═══`);
    mencurigakan.slice(0, 20).forEach((x) => {
        console.log(`    [${x.id}] ${x.judul.slice(0, 46)}`);
        console.log(`         ${decodeURIComponent(String(x.image_url).split("/").pop()).slice(0, 60)}`);
    });
    if (mencurigakan.length > 20) console.log(`    ... dan ${mencurigakan.length - 20} lagi`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
