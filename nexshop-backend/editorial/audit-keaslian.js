/*
  AUDIT KEASLIAN ISI BERITA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original foto hanya penmdukung tuagsmu hanyalah
     scraping dan buat dri ulang dr awal berita yg original pembuatnya
     wajib nexshop editorial"

  KENAPA AUDIT INI ADA
    Sebagian berita lama disimpan dengan paragraf yang diambil apa adanya
    dari sumber (fungsi paragrafDari() menyalin kalimat sumber, bukan
    menulis ulang). Itu melanggar aturan di atas. Audit ini menghitung
    berapa banyak dan yang mana, supaya perbaikannya terukur -- bukan
    menebak.

  CARA MENGUKUR
    Menandai pola kalimat yang khas tulisan sumber (bukan tulisan sendiri):
      - "Temukan ... di sini"  (gaya pembuka One Esports)
      - "Simak ... di bawah ini"
      - "Baca juga:", "Baca Juga"
      - "Klik di sini", "selengkapnya di"
      - Kalimat yang memakai kata ganti orang kedua menyapa pembaca
        ("kamu bisa", "kalian") di awal paragraf
    Ditambah: berapa banyak berita yang isinya masih memuat potongan
    HTML/atribut sumber.

  PEMAKAIAN (di server)
    node editorial/audit-keaslian.js
*/

const fs = require("fs");
const path = require("path");
const sb = require("../config/db");

const POLA_SALINAN = [
    { nama: "pembuka Temukan di sini", uji: /Temukan\s+[^.]{5,120}\s+di sini/i },
    { nama: "pembuka Simak di bawah", uji: /Simak\s+[^.]{5,120}\s+(di bawah ini|selengkapnya)/i },
    { nama: "ajakan baca juga", uji: /(Baca juga|Baca Juga|baca juga:)/ },
    { nama: "klik di sini", uji: /(Klik di sini|klik di sini|selengkapnya di sini)/ },
    { nama: "sapaan kamu bisa", uji: /(Kamu bisa|kamu bisa|kalian bisa|Anda bisa menyimak)/ },
    { nama: "penanda sumber", uji: /(dilansir dari|melansir dari|mengutip dari)\s+[A-Z]/ },
    { nama: "sisa atribut HTML", uji: /(class=|style=|&nbsp;|&#\d+;|<div|<span|<img)/i },
    { nama: "penanda iklan sumber", uji: /(ADVERTISEMENT|SCROLL TO CONTINUE|Baca berita tanpa iklan)/i }
];

(async () => {
    const semua = [];
    let dari = 0;
    while (true) {
        const { data, error } = await sb
            .from("news_articles")
            .select("id,title,slug,content,image_source_url,author,word_count")
            .order("id", { ascending: true })
            .range(dari, dari + 499);
        if (error) { console.log("  ❌ " + error.message); return; }
        if (!data || !data.length) break;
        semua.push(...data);
        dari += data.length;
        if (data.length < 500) break;
    }

    console.log(`\n  ═══ AUDIT KEASLIAN ISI (${semua.length} berita) ═══\n`);

    const kena = {};
    const daftarKena = [];
    POLA_SALINAN.forEach((p) => { kena[p.nama] = 0; });

    for (const a of semua) {
        const teks = String(a.content || "").replace(/<[^>]+>/g, " ");
        const tanda = POLA_SALINAN.filter((p) => p.uji.test(teks)).map((p) => p.nama);
        if (tanda.length) {
            daftarKena.push({ id: a.id, judul: a.title, tanda, sumber: a.image_source_url || "-" });
            tanda.forEach((t) => { kena[t] += 1; });
        }
    }

    console.log("  penanda yang ditemukan:");
    Object.entries(kena).forEach(([k, v]) => {
        console.log(`    ${k.padEnd(24)} ${String(v).padStart(4)} berita`);
    });

    console.log(`\n  berita yang masih memuat penanda salinan: ${daftarKena.length} dari ${semua.length}`);
    console.log(`  berita yang bersih                        : ${semua.length - daftarKena.length}`);

    // Kelompokkan per sumber, untuk tahu batch mana yang perlu ditulis ulang
    const perSumber = {};
    daftarKena.forEach((x) => {
        let h = "tanpa sumber";
        try { h = new URL(x.sumber).hostname.replace("www.", ""); } catch (_) {}
        perSumber[h] = (perSumber[h] || 0) + 1;
    });
    console.log("\n  sebaran sumber berita bermasalah:");
    Object.entries(perSumber).sort((a, b) => b[1] - a[1]).forEach(([h, n]) => {
        console.log(`    ${h.padEnd(28)} ${n}`);
    });

    const keluar = path.resolve(__dirname, "audit-keaslian.json");
    fs.writeFileSync(keluar, JSON.stringify({ dibuat: new Date().toISOString(), total: semua.length, kena: daftarKena.length, perPenanda: kena, daftar: daftarKena }, null, 2));
    console.log(`\n  📄 rincian: ${keluar}\n`);

    // Contoh 3 berita terparah
    const contoh = daftarKena.slice(0, 3);
    if (contoh.length) {
        console.log("  contoh yang perlu ditulis ulang:");
        contoh.forEach((c) => console.log(`    [${c.id}] ${c.judul.slice(0, 60)} → ${c.tanda.join(", ")}`));
        console.log("");
    }
})().catch((e) => console.log("  ❌ " + e.message));
