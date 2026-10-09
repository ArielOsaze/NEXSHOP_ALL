/*
  PERBAIKI FOTO YANG BENAR-BENAR MELENCENG (PEMERIKSAAN MANUAL)
  ═══════════════════════════════════════════════════════════════════════

  Pemeriksa otomatis melaporkan 13 foto "tidak jelas kaitannya". Setelah
  diperiksa satu per satu, SEBAGIAN BESAR adalah POSITIF PALSU -- foto itu
  sebenarnya nyambung, hanya saja kata kuncinya berbeda bahasa:

    berita "Antivirus"          -> foto "Cybersecurity"      NYAMBUNG
    berita "AI dan Keamanan"    -> foto "Cybersecurity"      NYAMBUNG
    berita "FIFA ASEAN Cup"     -> foto "Football"           NYAMBUNG
    berita "Samsung Galaxy AI"  -> foto "Artificial Intel."  NYAMBUNG
    berita "Game peduli satwa"  -> foto "conservation"       NYAMBUNG
    berita "Smart Home"         -> foto "Automation House"   NYAMBUNG
    berita "POCO F9"            -> foto "Xiaomi smartphones" NYAMBUNG

  Yang BENAR-BENAR melenceng diganti di sini. Skrip ini juga memeriksa
  sisa berita yang belum diperiksa laporan sebelumnya.
*/

const lib = require("./lib-berita.js");
const foto = require("./lib-foto-nyambung.js");
const format = require("./lib-format-berita.js");

function intiFoto(url) {
    return String(url || "").split("?")[0].split("/").pop()
        .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
        .replace(/[-_ ]*\d+$/, "").replace(/[-_ ]+/g, " ")
        .toLowerCase().replace(/%2c|%26|%28|%29/g, " ").replace(/\s+/g, " ").trim().slice(0, 45);
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PERIKSA SEMUA FOTO SATU PER SATU ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url").order("id");

    // ── Daftar kata kunci yang menandakan foto NYAMBUNG walau beda istilah ──
    const PADANAN = [
        { berita: ["antivirus", "keamanan", "siber", "hacker", "malware", "phishing"], foto: ["cybersecurity", "cyber security", "computer security"] },
        { berita: ["ai", "kecerdasan artifisial", "machine learning", "chatgpt", "openai", "gemini"], foto: ["artificial intelligence", "machine learning"] },
        { berita: ["sepak bola", "fifa", "liga", "bola"], foto: ["football", "soccer", "stadium"] },
        { berita: ["smart home", "rumah pintar", "perangkat rumah"], foto: ["automation", "home automation", "smart home"] },
        { berita: ["poco", "xiaomi", "redmi"], foto: ["xiaomi", "poco"] },
        { berita: ["konservasi", "satwa", "badak", "langka"], foto: ["conservation", "wildlife"] },
        { berita: ["5g", "jaringan", "seluler"], foto: ["5g", "cellular", "tower", "network"] },
        { berita: ["samsung", "galaxy"], foto: ["samsung", "galaxy"] },
        { berita: ["apple", "iphone"], foto: ["apple", "iphone"] },
        { berita: ["mpl", "mobile legends", "mlbb"], foto: ["mobile legends", "mlbb", "mpl"] },
        { berita: ["esports", "turnamen", "liga game"], foto: ["esports", "tournament"] },
        { berita: ["motor", "motogp", "sirkuit", "pembalap"], foto: ["motorcycle", "motogp", "racing", "circuit"] },
        { berita: ["bursa", "saham", "ihsg"], foto: ["stock exchange", "stock market"] },
        { berita: ["data center", "server"], foto: ["data center", "server"] },
        { berita: ["robot"], foto: ["robot"] },
        { berita: ["earbuds", "earphone", "headphone"], foto: ["headphone", "earphone", "earbuds"] },
        { berita: ["ponsel", "smartphone", "hp "], foto: ["smartphone", "phone"] },
        { berita: ["laptop", "komputer"], foto: ["laptop", "computer"] }
    ];

    const perlu = [];

    for (const b of semua || []) {
        if (!b.image_url) continue;

        const nama = decodeURIComponent(String(b.image_url).split("?")[0].split("/").pop() || "")
            .toLowerCase().replace(/[-_%]/g, " ");

        // Cek padanan istilah dulu
        let nyambung = false;
        const judulIsi = (b.title + " " + String(b.content || "").slice(0, 600)).toLowerCase();

        for (const p of PADANAN) {
            const adaBerita = p.berita.some((k) => judulIsi.includes(k));
            const adaFoto = p.foto.some((k) => nama.includes(k));
            if (adaBerita && adaFoto) { nyambung = true; break; }
        }

        // Cek kata kunci biasa
        if (!nyambung) {
            const kk = [...foto.kataKunciUntuk(b.title, String(b.content || "").slice(0, 600)),
                        ...foto.kataKunciDariJudul(b.title)];
            for (const frasa of kk) {
                const dituntut = frasa.toLowerCase().split(/\s+/)
                    .filter((k) => k.length > 3 && !["video", "game", "computer", "technology", "digital"].includes(k));
                if (dituntut.length && dituntut.every((k) => nama.includes(k))) { nyambung = true; break; }
            }
        }

        if (!nyambung) perlu.push({ ...b, namaFoto: nama });
    }

    console.log(`  berita diperiksa   : ${(semua || []).length}`);
    console.log(`  foto perlu ditinjau: ${perlu.length}\n`);

    if (perlu.length === 0) { console.log("  ✅ semua foto nyambung\n"); return; }

    // ── Tampilkan semuanya supaya bisa dinilai ──
    console.log(`  ═══ DAFTAR FOTO YANG PERLU DITINJAU ═══\n`);
    perlu.forEach((b) => {
        console.log(`  [${b.id}] ${b.title.slice(0, 56)}`);
        console.log(`      foto: ${b.namaFoto.slice(0, 62)}`);
    });
    console.log("");

    // ── Perbaiki: cari pengganti yang lebih tepat ──
    const terpakai = new Set();
    (semua || []).forEach((b) => {
        if (b.image_url) terpakai.add(intiFoto(b.image_url));
        [...String(b.content || "").matchAll(/<img[^>]+src="([^"]+)"/g)].forEach((m) => terpakai.add(intiFoto(m[1])));
    });

    let diganti = 0, dibuang = 0, dibiarkan = 0;

    for (const b of perlu) {
        // Susun kata kunci yang lebih tepat dari judul
        const kkJudul = foto.kataKunciDariJudul(b.title);
        if (kkJudul.length === 0) { dibiarkan++; continue; }

        if (b.image_url) terpakai.delete(intiFoto(b.image_url));

        let pilih = [];
        for (const kunci of kkJudul.slice(0, 3)) {
            const r = await foto.cariFoto(kunci, kunci, { maks: 4 }).catch(() => []);
            for (const f of r) {
                const i = intiFoto(f.url);
                if (terpakai.has(i)) continue;
                terpakai.add(i);
                pilih.push(f);
                if (pilih.length >= 3) break;
            }
            if (pilih.length >= 3) break;
        }

        if (pilih.length === 0) {
            // Tidak ada pengganti -> biarkan foto lama (lebih baik daripada tanpa foto)
            dibiarkan++;
            if (b.image_url) terpakai.add(intiFoto(b.image_url));
            continue;
        }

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
            console.log(`  ✅ [${b.id}] ${b.title.slice(0, 48)}`);
            console.log(`      lama: ${b.namaFoto.slice(0, 50)}`);
            pilih.forEach((f) => console.log(`      baru: ${f.judul.slice(0, 52)}`));
            console.log("");
        }
        await new Promise((r) => setTimeout(r, 550));
    }

    console.log(`  ═══ HASIL ═══`);
    console.log(`     diganti  : ${diganti}`);
    console.log(`     dibiarkan: ${dibiarkan}  (tidak ada pengganti lebih tepat)`);
    console.log(`     dibuang  : ${dibuang}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
