/*
  PASANG GAMBAR FITUR MENGGANTIKAN CAPTURE WEB
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak web yg pake thumbnail foto yg ga nyambung dan kebanyakan
     pake capture web yg bkin aneh itu"

  YANG DIGANTI:
    21 berita yang tadinya memakai CAPTURE WEB (tangkapan layar seluruh
    halaman situs -- ikut menangkap menu, popup, iklan, footer sehingga
    terlihat seperti gambar rusak di kartu berita).

  GANTINYA:
    GAMBAR FITUR artikel (og:image) -- dipilih penulis artikel untuk
    mewakili beritanya, jadi pasti berkaitan dan bersih tanpa antarmuka.

  BUKTI: berita-851.jpg = FOTO ASLI dua kartu debit BRI Junio edisi khusus
  Mobile Legends (bukan tangkapan layar). Persis nyambung dengan judul
  "BRI Junio Gandeng Mobile Legends: Bang Bang, Hadirkan Kartu Debit".

  KREDIT:
    Diperbarui menyebut sumber aslinya + NexShop Editorial, karena gambar
    sekarang berasal dari artikel sumber (bukan tangkapan layar kami).

  PEMAKAIAN
    node pasang-gambar-capture.js uji
    node pasang-gambar-capture.js
*/

const fs = require("fs");
const path = require("path");
const L = require("./lib-berita.js");

const MODE_UJI = process.argv[2] === "uji";
const HASIL = path.resolve(__dirname, "..", "..", "tmp", "hasil-gambar-capture.json");

(async () => {
    console.log(`\n  ═══ PASANG GAMBAR FITUR (ganti capture web) ═══\n`);

    if (!fs.existsSync(HASIL)) {
        console.log(`  ❌ ${HASIL} tidak ada. Jalankan tmp/ambil-gambar-capture.js dulu.`);
        return;
    }

    const hasil = JSON.parse(fs.readFileSync(HASIL, "utf8"));
    const ok = hasil.filter((x) => x.status === "ok");

    console.log(`  mode      : ${MODE_UJI ? "UJI (tidak disimpan)" : "SIMPAN"}`);
    console.log(`  akan ganti: ${ok.length} berita\n`);

    const sb = L.db();

    for (const x of ok) {
        const kreditBaru = `Foto: ${x.sumber} (${String(x.sumberUrl).replace(/^https?:\/\//, "").slice(0, 60)}) — diolah NexShop Editorial`;
        console.log(`  [${x.id}] ${x.judul.slice(0, 54)}`);
        console.log(`      ${x.gambarLama}  ->  ${x.gambarBaru}`);
        console.log(`      kredit: ${kreditBaru.slice(0, 76)}`);
    }

    if (MODE_UJI) {
        console.log(`\n  (mode uji -- tidak disimpan)\n`);
        return;
    }

    console.log(`\n  ── MENYIMPAN ──\n`);

    let sukses = 0, gagal = 0;

    for (const x of ok) {
        const kreditBaru = `Foto: ${x.sumber} (${String(x.sumberUrl).replace(/^https?:\/\//, "").slice(0, 60)}) — diolah NexShop Editorial`;

        const { error } = await sb.from("news_articles")
            .update({
                image_url: `/images/${x.gambarBaru}`,
                image_credit: kreditBaru,
                image_source_url: x.sumberUrl
            })
            .eq("id", x.id);

        if (error) {
            console.log(`  ❌ [${x.id}] ${error.message.slice(0, 52)}`);
            gagal++;
        } else {
            sukses++;
        }
    }

    console.log(`  berhasil : ${sukses}`);
    console.log(`  gagal    : ${gagal}\n`);

    // ── Verifikasi: berapa capture web yang tersisa ────────────────────
    const { data: semua } = await sb.from("news_articles").select("id,image_url");
    const sisaCapture = (semua || []).filter((x) => {
        const u = String(x.image_url || "");
        return u.startsWith("/images/") && !/mpl-\d|berita-\d/.test(u);
    });

    console.log(`  ═══ SISA CAPTURE WEB: ${sisaCapture.length} ═══`);
    sisaCapture.forEach((x) => console.log(`    [${x.id}] ${x.image_url}`));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
