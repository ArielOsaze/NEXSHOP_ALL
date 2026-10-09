/*
  PERBAIKAN AKHIR FOTO — KEMBAR, MELENCENG, DAN URL KOTOR
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "sama foto berita gabole ada foto yg sama di berita yg beda"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "dan ini aku nemuoin banyak yg ga muncul fotonya benerin"

  HASIL PEMERIKSAAN (angka nyata, bukan dugaan):
    - 16 foto dipakai berulang antar berita (satu foto dipakai 9 kali)
    - 61 dari 259 foto tidak jelas kaitannya dengan beritanya
    - 52 URL foto masih memuat parameter pelacak yang merusak gambar

  KENAPA TERJADI: berita LAMA (yang dibuat sebelum mesin foto diperketat)
  masih menyimpan foto dari pencocokan lama yang longgar.

  PERBAIKAN: untuk SETIAP berita, foto diperiksa ulang:
    1. URL dibersihkan dari parameter pelacak
    2. Kalau foto kembar / tidak nyambung -> dicari pengganti yang benar
    3. Kalau tidak ada pengganti yang nyambung -> foto DIBUANG
       (berita tanpa foto lebih baik daripada foto kembar atau melenceng)

  Dijalankan bertahap:  node perbaiki-foto-akhir.js 50
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const foto = require("./lib-foto-nyambung.js");
const format = require("./lib-format-berita.js");

const BATAS = Number(process.argv[2] || 50);

function bersihkanUrl(u) { return u ? String(u).split("?")[0] : u; }

function intiFoto(url) {
    return String(url || "").split("?")[0].split("/").pop()
        .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
        .replace(/[-_ ]*\d+$/, "").replace(/[-_ ]+/g, " ")
        .toLowerCase().replace(/%2c|%26|%28|%29/g, " ").replace(/\s+/g, " ").trim().slice(0, 45);
}

function namaBerkas(url) {
    try { return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "").toLowerCase().replace(/[-_]/g, " "); }
    catch (e) { return ""; }
}

/** Apakah foto ini benar-benar berkaitan dengan berita? */
function fotoNyambung(judul, isi, urlFoto) {
    const nama = namaBerkas(urlFoto);
    if (!nama) return false;

    const kk = [...foto.kataKunciUntuk(judul, isi), ...foto.kataKunciDariJudul(judul)];

    for (const frasa of kk) {
        const dituntut = frasa.toLowerCase().split(/\s+/)
            .filter((k) => k.length > 3 && !["video", "game", "computer", "technology", "digital"].includes(k));
        if (dituntut.length && dituntut.every((k) => nama.includes(k))) return true;
    }

    // Kata panjang dari judul juga jadi bukti
    const kataJudul = judul.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((k) => k.length > 5);
    return kataJudul.filter((k) => nama.includes(k)).length >= 2;
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PERBAIKAN AKHIR FOTO (batas ${BATAS}) ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit")
        .order("id");

    // ── 1. Hitung foto yang dipakai berulang ──
    const pemakai = {};
    (semua || []).forEach((b) => {
        if (!b.image_url) return;
        const i = intiFoto(b.image_url);
        if (!pemakai[i]) pemakai[i] = [];
        pemakai[i].push(b.id);
    });

    const kembar = new Set(Object.entries(pemakai).filter(([, ids]) => ids.length > 1).map(([k]) => k));

    console.log(`  berita            : ${(semua || []).length}`);
    console.log(`  foto kembar       : ${kembar.size} jenis\n`);

    // ── 2. Cari berita yang perlu diperbaiki ──
    const perlu = [];

    for (const b of semua || []) {
        if (!b.image_url) continue;

        const i = intiFoto(b.image_url);
        const teksIsi = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 900);

        const alasan = [];
        if (b.image_url.includes("?")) alasan.push("URL kotor");
        if (kembar.has(i)) alasan.push("foto kembar");
        if (!fotoNyambung(b.title, teksIsi, b.image_url)) alasan.push("tidak nyambung");

        if (alasan.length) perlu.push({ ...b, alasan, inti: i });
    }

    console.log(`  perlu diperbaiki  : ${perlu.length}`);
    console.log(`  dikerjakan        : ${Math.min(BATAS, perlu.length)}\n`);

    if (perlu.length === 0) { console.log("  ✅ semua foto sudah benar\n"); return; }

    // ── 3. Foto yang sudah dipakai (untuk mencegah kembar baru) ──
    const terpakai = new Set();
    const aman = new Set(perlu.map((p) => p.id));

    (semua || []).forEach((b) => {
        if (!b.image_url) return;
        if (aman.has(b.id)) return;              // berita ini sedang diperbaiki
        terpakai.add(intiFoto(b.image_url));
    });

    let diganti = 0, dibuang = 0, dibersihkan = 0;

    for (const b of perlu.slice(0, BATAS)) {
        const teksIsi = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 900);

        // Kalau hanya URL kotor, cukup dibersihkan
        if (b.alasan.length === 1 && b.alasan[0] === "URL kotor") {
            let htmlBaru = String(b.content || "").replace(
                /(<img[^>]+src=")([^"]+)([^>]*>)/g,
                (m, depan, url, ekor) => depan + bersihkanUrl(url) + ekor);

            const { error } = await sb.from("news_articles").update({
                content: htmlBaru,
                image_url: bersihkanUrl(b.image_url),
                updated_at: new Date().toISOString()
            }).eq("id", b.id);

            if (!error) {
                dibersihkan++;
                terpakai.add(intiFoto(bersihkanUrl(b.image_url)));
                console.log(`  🧹 [${b.id}] URL dibersihkan`);
            }
            continue;
        }

        // Cari pengganti yang benar
        let kandidat = [];
        try {
            kandidat = await foto.cariFoto(b.title, teksIsi, { maks: 12 });
        } catch (e) { kandidat = []; }

        const pilih = [];
        for (const f of kandidat) {
            const i = intiFoto(f.url);
            if (terpakai.has(i) || kembar.has(i)) continue;
            terpakai.add(i);
            pilih.push(f);
            if (pilih.length >= 3) break;
        }

        if (pilih.length === 0) {
            // Tidak ada pengganti -> buang fotonya
            const htmlBaru = String(b.content || "")
                .replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, "")
                .replace(/\n{3,}/g, "\n\n");

            const { error } = await sb.from("news_articles").update({
                content: htmlBaru,
                image_url: null, image_alt: null, image_credit: null, image_source_url: null,
                updated_at: new Date().toISOString()
            }).eq("id", b.id);

            if (!error) {
                dibuang++;
                console.log(`  ○ [${b.id}] foto dibuang (${b.alasan.join(", ")}) -- tidak ada pengganti nyambung`);
            }
        } else {
            // Ganti dengan foto baru
            let htmlBaru = String(b.content || "");
            let n = 0;
            const adaFigure = /<figure class="article-inline-image"/.test(htmlBaru);

            if (adaFigure) {
                htmlBaru = htmlBaru.replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, () => {
                    if (n >= pilih.length) return "";
                    const f = pilih[n++];
                    return `<figure class="article-inline-image">` +
                        `<img src="${f.url}" alt="${f.judul}" loading="lazy">` +
                        `<figcaption>${f.judul.replace(/\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " ")} ` +
                        `<em>Foto: ${f.kredit} / ${f.lisensi} (Wikimedia Commons)</em></figcaption>` +
                        `</figure>`;
                });
            } else {
                // Belum ada figure -> sisipkan
                const paragraf = htmlBaru.split(/(?<=<\/p>)\s*/);
                const keluaran = [];
                const selang = Math.max(2, Math.floor(paragraf.length / (pilih.length + 1)));
                paragraf.forEach((p, i) => {
                    keluaran.push(p);
                    if (i > 0 && i % selang === 0 && n < pilih.length) {
                        const f = pilih[n++];
                        keluaran.push(`<figure class="article-inline-image">` +
                            `<img src="${f.url}" alt="${f.judul}" loading="lazy">` +
                            `<figcaption>${f.judul.replace(/\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " ")} ` +
                            `<em>Foto: ${f.kredit} / ${f.lisensi} (Wikimedia Commons)</em></figcaption>` +
                            `</figure>`);
                    }
                });
                htmlBaru = keluaran.join("\n");
            }

            const utama = pilih[0];
            const { error } = await sb.from("news_articles").update({
                content: htmlBaru,
                image_url: utama.url,
                image_alt: utama.judul,
                image_credit: `${utama.kredit} / ${utama.lisensi} (Wikimedia Commons)`,
                image_source_url: utama.halaman,
                updated_at: new Date().toISOString()
            }).eq("id", b.id);

            if (!error) {
                diganti++;
                console.log(`  ✅ [${b.id}] ${b.title.slice(0, 42)}`);
                console.log(`       (${b.alasan.join(", ")}) -> ${pilih.length} foto baru`);
            }
        }

        await new Promise((r) => setTimeout(r, 500));
    }

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles").select("id,image_url,content");

    const hitungInti = {};
    (akhir || []).forEach((b) => {
        if (b.image_url) { const i = intiFoto(b.image_url); hitungInti[i] = (hitungInti[i] || 0) + 1; }
    });
    const sisaKembar = Object.values(hitungInti).filter((n) => n > 1).length;
    const sisaUrlKotor = (akhir || []).filter((b) => b.image_url && b.image_url.includes("?")).length;
    const berfoto = (akhir || []).filter((b) => b.image_url).length;

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     diganti      : ${diganti}`);
    console.log(`     dibuang      : ${dibuang}`);
    console.log(`     dibersihkan  : ${dibersihkan}`);
    console.log(`     berfoto      : ${berfoto}`);
    console.log(`     foto kembar  : ${sisaKembar}`);
    console.log(`     URL kotor    : ${sisaUrlKotor}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
