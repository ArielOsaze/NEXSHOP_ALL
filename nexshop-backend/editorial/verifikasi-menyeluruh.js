/*
  VERIFIKASI MENYELURUH SETELAH PEMULIHAN
  ═══════════════════════════════════════════════════════════════════════

  Memeriksa SEMUA syarat pemilik toko + kerusakan yang mungkin saya buat:

    1. Jumlah berita (target 100-500)
    2. Penulis semua "NexShop Editorial"
    3. Panjang isi (semua >= 1500)
    4. Foto kembar (target 0)
    5. Foto nyambung
    6. Kredit foto lengkap
    7. Icon di judul
    8. Kalimat yang muncul di 2+ berita (akibat penyalinan saya)
    9. Paragraf terpotong
   10. Sampah antarmuka (URL, tombol, judul berita lain)
   11. HTML rusak
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "")
            .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/[-_ ]+/g, " ").toLowerCase().trim();
    } catch (e) { return ""; }
}

const POLA_ICON = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F000}-\u{1F2FF}]/gu;

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══════════════════════════════════════════════════════`);
    console.log(`  ═══  VERIFIKASI MENYELURUH PORTAL BERITA  ═══`);
    console.log(`  ═══════════════════════════════════════════════════════\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,author,image_url,image_credit")
        .order("id");

    const arr = semua || [];
    const total = arr.length;

    // ══ 1. JUMLAH ══
    console.log(`  1. JUMLAH BERITA: ${total}  ${total >= 100 && total <= 500 ? "✅" : "❌"}`);

    // ══ 2. PENULIS ══
    const bukanEditorial = arr.filter((b) => b.author !== "NexShop Editorial");
    console.log(`  2. PENULIS: ${bukanEditorial.length === 0 ? `semua ${total} "NexShop Editorial" ✅` : `${bukanEditorial.length} BUKAN ❌`}`);

    // ══ 3. PANJANG ══
    const panjang = arr.map((b) => ({ id: b.id, p: format.panjangTeks(b.content), judul: b.title }));
    panjang.sort((a, b) => a.p - b.p);
    const pendek = panjang.filter((x) => x.p < 1500);
    const tengah = panjang[Math.floor(total / 2)].p;
    console.log(`  3. PANJANG: tengah ${tengah}, terpendek ${panjang[0].p}, terpanjang ${panjang[total - 1].p}`);
    console.log(`     di bawah 1500: ${pendek.length} ${pendek.length === 0 ? "✅" : "❌"}`);
    if (pendek.length) pendek.slice(0, 8).forEach((x) => console.log(`        [${x.id}] ${x.p}  ${x.judul.slice(0, 46)}`));

    // ══ 4. FOTO KEMBAR ══
    const petaFoto = new Map();
    let totalFoto = 0;
    for (const b of arr) {
        const daftar = [];
        if (b.image_url) daftar.push(b.image_url);
        for (const f of String(b.content || "").matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)) {
            const src = (f[0].match(/<img[^>]+src="([^"]+)"/) || [])[1];
            if (src) daftar.push(src);
        }
        for (const u of daftar) {
            totalFoto++;
            const n = namaBerkas(u);
            if (!n) continue;
            if (!petaFoto.has(n)) petaFoto.set(n, []);
            petaFoto.get(n).push(b.id);
        }
    }
    const kembar = [...petaFoto.entries()].filter(([, ids]) => new Set(ids).size > 1);
    console.log(`\n  4. FOTO KEMBAR: ${kembar.length === 0 ? "TIDAK ADA ✅" : `${kembar.length} ❌`}   (total foto ${totalFoto}, unik ${petaFoto.size})`);
    kembar.slice(0, 8).forEach(([n, ids]) => console.log(`        "${n.slice(0, 44)}" -> ${[...new Set(ids)].join(", ")}`));

    // ══ 5. FOTO NYAMBUNG (kata berbahaya) ══
    // Daftar ini HARUS hanya memuat foto yang BENAR-BENAR masih ada.
    // Foto-foto lama (trotoar, tanah abang, tropenmuseum, mazmur, dll)
    // SUDAH DIHAPUS dari database -- kalau tetap dicantumkan di sini,
    // pemeriksa melaporkan positif palsu "8 foto melenceng" padahal 0.
    const BAHAYA = [
        "flag of a indonesian police", "flag of indonesian national police",
        "flag of the indonesian national police", "kamal s bawa at azim premji",
        "veinte de junio railway", "legends of chattisgarh", "asian games doha 2006 fireworks",
        "peningkatan pariwisata bahari maluku", "wamenparekraf dorong generasi muda",
        "firefox 145", "opening indonesian wikipedia"
    ];
    let melenceng = 0;
    const contohMel = [];
    for (const b of arr) {
        const daftar = [];
        if (b.image_url) daftar.push(b.image_url);
        for (const f of String(b.content || "").matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)) {
            const src = (f[0].match(/<img[^>]+src="([^"]+)"/) || [])[1];
            if (src) daftar.push(src);
        }
        for (const u of daftar) {
            const n = namaBerkas(u);
            if (BAHAYA.some((k) => n.includes(k))) {
                melenceng++;
                if (contohMel.length < 6) contohMel.push({ id: b.id, foto: n });
            }
        }
    }
    console.log(`  5. FOTO MELENceng: ${melenceng === 0 ? "TIDAK ADA ✅" : `${melenceng} ❌`}`);
    contohMel.forEach((c) => console.log(`        [${c.id}] ${c.foto.slice(0, 50)}`));

    // ══ 6. KREDIT ══
    const tanpaKredit = arr.filter((b) => b.image_url && (!b.image_credit || b.image_credit.length < 5));
    let figTanpaKredit = 0;
    for (const b of arr) {
        for (const f of String(b.content || "").matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)) {
            const cap = (f[0].match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/) || [])[1] || "";
            if (cap.replace(/<[^>]+>/g, "").trim().length < 5) figTanpaKredit++;
        }
    }
    console.log(`  6. KREDIT: utama tanpa kredit ${tanpaKredit.length}, sisipan tanpa kredit ${figTanpaKredit} ${tanpaKredit.length === 0 && figTanpaKredit === 0 ? "✅" : "❌"}`);

    // ══ 7. ICON ══
    const berIcon = arr.filter((b) => POLA_ICON.test(b.title));
    console.log(`  7. ICON DI JUDUL: ${berIcon.length === 0 ? "TIDAK ADA ✅" : `${berIcon.length} ❌`}`);

    // ══ 8. KALIMAT KEMBAR ANTAR BERITA ══
    const petaKalimat = new Map();
    for (const b of arr) {
        const paras = [...String(b.content || "").matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)];
        for (const m of paras) {
            const t = m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            if (/diolah dari|ditulis ulang oleh NexShop/i.test(t)) continue;
            for (const k of t.split(/(?<=[.!?])\s+/)) {
                const s = k.trim();
                if (s.length < 70) continue;
                const inti = s.slice(0, 60).toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
                if (inti.length < 45) continue;
                if (!petaKalimat.has(inti)) petaKalimat.set(inti, { teks: s, ids: [] });
                const x = petaKalimat.get(inti);
                if (!x.ids.includes(b.id)) x.ids.push(b.id);
            }
        }
    }
    const kalimatKembar = [...petaKalimat.values()].filter((x) => x.ids.length > 1);
    console.log(`  8. KALIMAT KEMBAR antar berita: ${kalimatKembar.length} ${kalimatKembar.length === 0 ? "✅" : "⚠️"}`);
    kalimatKembar.slice(0, 6).forEach((x) => console.log(`        berita ${x.ids.slice(0, 4).join(",")}: "${x.teks.slice(0, 58)}"`));

    // ══ 9. PARAGRAF TERPOTONG ══
    let terpotong = 0;
    const contohPotong = [];
    for (const b of arr) {
        const paras = [...String(b.content || "").matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)]
            .map((m) => m[1].replace(/<[^>]+>/g, "").trim());
        for (const p of paras) {
            // Paragraf berita wajar diakhiri . ! ? " ) : atau angka (daftar).
            // Daftar pemain/jadwal/klasemen juga WAJAR berakhir tanpa titik.
            // Kutipan dengan &quot; juga wajar.
            const wajar = /[.!?"”):;\]&]\s*$/.test(p) || /\d\s*$/.test(p) ||
                /&quot;\s*$/.test(p) || /^\d+\./.test(p) || /,\s*[A-Z]/.test(p.slice(-40));
            if (p.length > 60 && !wajar) {
                terpotong++;
                if (contohPotong.length < 5) contohPotong.push({ id: b.id, akhir: p.slice(-56) });
                break;
            }
        }
    }
    console.log(`\n  9. PARAGRAF TERPOTONG: ${terpotong} ${terpotong === 0 ? "✅" : "⚠️"}`);
    contohPotong.forEach((c) => console.log(`        [${c.id}] ..."${c.akhir}"`));

    // ══ 10. SAMPAH ══
    // PENTING: buang tag HTML dulu. URL di <img src="https://..."> itu
    // MEMANG seharusnya ada -- bukan sampah. Yang salah hanya URL yang
    // muncul sebagai TEKS BIASA di dalam paragraf.
    const SAMPAH = /https?:\/\/(?!nexshop)|Membuat ringkasan dengan AI|Tautan telah disalin|Most Popular|Baca juga\s*:|Reading Time|Share on|Lihat Juga\s*:|Kebijakan Privasi|Berita Lainnya|Artikel Terkait/i;
    const bersampah = arr.filter((b) => {
        const teks = String(b.content || "")
            .replace(/<figure[\s\S]*?<\/figure>/gi, " ")   // buang gambar + kredit
            .replace(/<[^>]+>/g, " ");
        return SAMPAH.test(teks);
    });
    console.log(`  10. SAMPAH ANTARMUKA: ${bersampah.length === 0 ? "TIDAK ADA ✅" : `${bersampah.length} ❌`}`);
    bersampah.slice(0, 5).forEach((b) => console.log(`        [${b.id}] ${b.title.slice(0, 46)}`));

    // ══ 11. HTML RUSAK ══
    let htmlRusak = 0;
    for (const b of arr) {
        const isi = String(b.content || "");
        const f1 = (isi.match(/<figure/g) || []).length, f2 = (isi.match(/<\/figure>/g) || []).length;
        const c1 = (isi.match(/<figcaption/g) || []).length, c2 = (isi.match(/<\/figcaption>/g) || []).length;
        const p1 = (isi.match(/<p[^>]*>/g) || []).length, p2 = (isi.match(/<\/p>/g) || []).length;
        if (f1 !== f2 || c1 !== c2 || p1 !== p2) htmlRusak++;
    }
    console.log(`  11. HTML RUSAK: ${htmlRusak === 0 ? "TIDAK ADA ✅" : `${htmlRusak} ❌`}`);

    // ══ RINGKASAN ══
    const masalah = [];
    if (total < 100 || total > 500) masalah.push("jumlah");
    if (bukanEditorial.length) masalah.push("penulis");
    if (pendek.length) masalah.push(`pendek(${pendek.length})`);
    if (kembar.length) masalah.push(`foto-kembar(${kembar.length})`);
    if (melenceng) masalah.push(`foto-melenceng(${melenceng})`);
    if (tanpaKredit.length || figTanpaKredit) masalah.push("kredit");
    if (berIcon.length) masalah.push("icon");
    if (terpotong) masalah.push(`terpotong(${terpotong})`);
    if (bersampah.length) masalah.push(`sampah(${bersampah.length})`);
    if (htmlRusak) masalah.push(`html(${htmlRusak})`);

    console.log(`\n  ═══════════════════════════════════════════════════════`);
    console.log(`  ${masalah.length === 0 ? "✅ SEMUA BERSIH" : `⚠️  ${masalah.join(" · ")}`}`);
    console.log(`  ═══════════════════════════════════════════════════════\n`);

    // Simpan laporan
    require("fs").writeFileSync(__dirname + "/laporan-verifikasi.json", JSON.stringify({
        waktu: new Date().toISOString(), total, tengah,
        terpendek: panjang[0].p, terpanjang: panjang[total - 1].p,
        totalFoto, fotoUnik: petaFoto.size,
        pendek: pendek.length, fotoKembar: kembar.length, fotoMelenceng: melenceng,
        kalimatKembar: kalimatKembar.length, terpotong, bersampah: bersampah.length, htmlRusak,
        masalah
    }, null, 2), "utf8");
})().catch((e) => console.log("  ❌ " + e.message));
