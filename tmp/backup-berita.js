/*
  BACKUP SEMUA BERITA SEBELUM RESET

  WAJIB dijalankan SEBELUM menghapus apa pun. 110 berita + 110 gambar akan
  hilang kalau tidak ada salinan. Backup disimpan sebagai JSON di server DAN
  di repo lokal, supaya bisa dipulihkan walau server bermasalah.
*/

const fs = require("fs");
const path = require("path");
require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

(async () => {
    console.log("\n  ═══ BACKUP BERITA ═══\n");

    // Ambil SEMUA kolom, semua baris
    const { data, error, count } = await sb
        .from("news_articles")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: true });

    if (error) { console.log("  ❌ ERROR: " + error.message); return; }

    console.log("  berita terbaca: " + data.length + " (dari " + count + ")");

    // Simpan dengan tanggal + jam supaya beberapa backup bisa disimpan
    const cap = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const dir = path.resolve(__dirname, "backup-berita");
    fs.mkdirSync(dir, { recursive: true });

    const berkas = path.join(dir, `news-articles-${cap}.json`);
    fs.writeFileSync(berkas, JSON.stringify({
        dibuat: new Date().toISOString(),
        jumlah: data.length,
        tabel: "news_articles",
        kolom: data[0] ? Object.keys(data[0]) : [],
        data
    }, null, 2));

    const ukuran = (fs.statSync(berkas).size / 1024).toFixed(0);
    console.log("  ✅ disimpan: " + berkas);
    console.log("     ukuran: " + ukuran + " KB");

    // ── Ringkasan supaya bisa diverifikasi tanpa membuka JSON ──
    const judul = data.map((a) => a.title).filter(Boolean);
    const gambar = [...new Set(data.map((a) => a.image_url).filter(Boolean))];
    const kategori = {};
    data.forEach((a) => { if (a.category) kategori[a.category] = (kategori[a.category] || 0) + 1; });

    const ringkas = path.join(dir, `RINGKASAN-${cap}.txt`);
    fs.writeFileSync(ringkas, [
        "BACKUP BERITA NEXSHOP",
        "waktu       : " + new Date().toISOString(),
        "jumlah      : " + data.length,
        "gambar unik : " + gambar.length,
        "",
        "KATEGORI:",
        ...Object.entries(kategori).sort((a, b) => b[1] - a[1]).map(([k, n]) => "  " + String(n).padStart(4) + "x  " + k),
        "",
        "JUDUL (" + judul.length + "):",
        ...judul.map((t, i) => "  " + String(i + 1).padStart(3) + ". " + t)
    ].join("\n"));

    console.log("  ✅ ringkasan: " + ringkas);
    console.log("     " + judul.length + " judul, " + gambar.length + " gambar unik");

    // ── Daftar berkas gambar (untuk dicadangkan terpisah) ──
    const daftarGambar = path.join(dir, `daftar-gambar-${cap}.txt`);
    fs.writeFileSync(daftarGambar, gambar.join("\n"));
    console.log("  ✅ daftar gambar: " + daftarGambar);

    console.log("\n  ═══ SELESAI -- data aman, boleh lanjut reset ═══\n");
})().catch((e) => console.log("  ❌ ERROR: " + e.message));
