/*
  SIMPAN HASIL TULIS ULANG KE BASIS DATA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original ... buat dri ulang dr awal berita yg
     original pembuatnya wajib nexshop editorial"

  APA YANG DIKERJAKAN
    Mengambil hasil penulisan ulang (berkas rw2-hasil-*.json dan
    tulis-ulang-selesai.json), memeriksa mutunya, lalu MENGGANTI judul, isi,
    dan ringkasan berita lama di basis data.

  YANG TIDAK DIUBAH
    - slug  : dibiarkan supaya tautan lama yang sudah tersebar tetap hidup
    - foto  : dibiarkan supaya tidak ada foto kembar dan tidak ada foto yang
              tiba-tiba hilang dari berita yang sudah dibaca orang
    - published_at : dibiarkan supaya urutan terbit tidak berubah

  PEMERIKSAAN SEBELUM MENYIMPAN
    1. id harus ada di basis data
    2. panjang isi 350-900 kata (di bawah 350 terlalu tipis untuk berita)
    3. tidak ada emoji/ikon di judul maupun isi
    4. tidak menyebut nama media sumber
    5. judul maksimal 120 karakter, tidak memakai tanda kutip
    6. tidak ada judul kembar dengan berita lain

  PEMAKAIAN (di server)
    node editorial/simpan-tulis-ulang.js uji     # periksa saja
    node editorial/simpan-tulis-ulang.js         # simpan
*/

const fs = require("fs");
const path = require("path");
const sb = require("../config/db");

const MODE_UJI = process.argv[2] === "uji";
const FOLDER = __dirname;

const MEDIA = /(one esports|kincir|gamebrott|hybrid\.co|revival ?tv|esportsnesia|selular|gizmologi|jagat ?review|dilansir|melansir|mengutip dari|duniaku|uzone)/i;
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;

function bacaSemua() {
    const hasil = new Map();
    const berkas = fs.readdirSync(FOLDER).filter((f) => /^(rw2-hasil-\d+|tulis-ulang-selesai)\.json$/.test(f));
    for (const f of berkas) {
        try {
            const d = JSON.parse(fs.readFileSync(path.join(FOLDER, f), "utf8"));
            if (!Array.isArray(d)) continue;
            d.forEach((x) => { if (x && x.id) hasil.set(Number(x.id), x); });
        } catch (e) {
            console.log(`  ⚠️  ${f} tidak terbaca: ${e.message.slice(0, 60)}`);
        }
    }
    return hasil;
}

function bersihkanJudul(j) {
    return String(j || "")
        .replace(/[\u201C\u201D"]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
}

(async () => {
    console.log(`\n  ═══ SIMPAN TULIS ULANG ${MODE_UJI ? "(UJI — tidak disimpan)" : ""} ═══\n`);

    const hasil = bacaSemua();
    console.log(`  hasil terkumpul: ${hasil.size} berita`);

    if (!hasil.size) return;

    // Judul yang sudah ada di basis data (untuk cek judul kembar)
    const { data: ada } = await sb.from("news_articles").select("id,title,slug");
    const idAda = new Set((ada || []).map((x) => x.id));
    const judulAda = new Map();
    (ada || []).forEach((x) => judulAda.set(String(x.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), x.id));

    const siap = [];
    const ditolak = [];

    for (const [id, x] of hasil) {
        const alasan = [];
        if (!idAda.has(id)) alasan.push("id tidak ada di basis data");

        const paragraf = Array.isArray(x.paragraf) ? x.paragraf.map((p) => String(p).trim()).filter(Boolean) : [];
        const teks = paragraf.join(" ");
        const kata = teks.split(/\s+/).filter(Boolean).length;
        const judul = bersihkanJudul(x.judul);

        if (paragraf.length < 5) alasan.push("paragraf kurang dari 5");
        if (kata < 350) alasan.push(`terlalu pendek (${kata} kata)`);
        if (kata > 900) alasan.push(`terlalu panjang (${kata} kata)`);
        if (!judul || judul.length < 25) alasan.push("judul terlalu pendek");
        if (EMOJI.test(judul) || EMOJI.test(teks)) alasan.push("ada emoji/ikon");
        if (MEDIA.test(teks) || MEDIA.test(judul)) alasan.push("menyebut media sumber");

        const kunciJudul = judul.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        const pemilik = judulAda.get(kunciJudul);
        if (pemilik && pemilik !== id) alasan.push("judul kembar dengan berita lain");

        if (alasan.length) ditolak.push({ id, judul, alasan });
        else siap.push({ id, judul, paragraf, kata, ringkas: String(x.ringkas || paragraf[0] || "").slice(0, 300) });
    }

    console.log(`  siap disimpan : ${siap.length}`);
    console.log(`  ditolak       : ${ditolak.length}`);
    if (ditolak.length) {
        console.log("\n  yang ditolak (perlu diperbaiki):");
        ditolak.slice(0, 12).forEach((d) => console.log(`    [${d.id}] ${d.alasan.join(", ")} — ${String(d.judul).slice(0, 46)}`));
        if (ditolak.length > 12) console.log(`    ... dan ${ditolak.length - 12} lainnya`);
    }

    const rentang = siap.map((x) => x.kata);
    if (rentang.length) {
        console.log(`\n  panjang isi: ${Math.min(...rentang)}-${Math.max(...rentang)} kata (rata-rata ${Math.round(rentang.reduce((a, b) => a + b, 0) / rentang.length)})`);
    }

    if (MODE_UJI) { console.log("\n  (mode uji — tidak ada yang disimpan)\n"); return; }

    let sukses = 0;
    for (const x of siap) {
        const isiHtml = x.paragraf.map((p) => `<p>${p}</p>`).join("\n");
        const { error } = await sb.from("news_articles").update({
            title: x.judul,
            content: isiHtml,
            excerpt: x.ringkas,
            word_count: x.kata,
            author: "NexShop Editorial",
            updated_at: new Date().toISOString()
        }).eq("id", x.id);

        if (error) {
            console.log(`    ❌ [${x.id}] ${error.message.slice(0, 60)}`);
        } else {
            sukses += 1;
        }
        await new Promise((r) => setTimeout(r, 90));
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    berita ditulis ulang & disimpan: ${sukses}`);
    console.log(`    ditolak (belum diperbaiki)     : ${ditolak.length}`);
    console.log(`    sisa yang belum ada hasilnya   : ${180 - hasil.size}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
