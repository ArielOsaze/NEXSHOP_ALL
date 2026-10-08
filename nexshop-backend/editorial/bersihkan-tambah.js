/*
  BERSIHKAN & TAMBAH BERITA GAME/ESPORT
  ═══════════════════════════════════════════════════════════════════════

  TIGA MASALAH YANG DIPERBAIKI DI SINI:

  1. 19 berita DailySocial judulnya INGGRIS + EMOJI, contoh:
       "Kargo Goes Electric 🔌, Fore Compounds Profitably 💰, Barito Powers"
     Portal ini berbahasa Indonesia -- judul seperti itu tidak pantas.

  2. Berita SEPAK BOLA ikut masuk (dari feed olahraga) padahal yang
     diminta adalah GAME, ESPORT, dan TEKNOLOGI.

  3. Berita GAME/ESPORT masih kurang. Feed yang sudah diuji hidup:
       Revivaltv   10 item (ada jadwal MPL ID S18 -- persis yang diminta)
       Esportsku    9 item
       Hybrid      10 item
       Detik Games 10 item
       Gamedaim     6 item
       Gamebrott    5 item
       Kincir       4 item
       Gizmologi    3 item

  CARA DETEKSI BAHASA YANG BENAR (versi sebelumnya cacat -- "Jessica
  Chastain Reveals the 'Painful' Secret" dianggap Indonesia hanya karena
  tidak terdeteksi sebagai Inggris):
    - Judul dianggap INGGRIS kalau ada kata Inggris khas DAN tidak ada
      kata Indonesia khas.
    - Judul dianggap INDONESIA kalau ada kata Indonesia khas, apa pun
      kata Inggrisnya (banyak judul Indonesia memuat istilah Inggris).
*/

const lib = require("./lib-berita.js");
const isiArtikel = require("./lib-isi-artikel.js");

function tunggu(ms) { return new Promise((r) => setTimeout(r, ms)); }

// Kata khas Indonesia -- kalau ada salah satu, judulnya Indonesia.
const KATA_INDONESIA = /\b(yang|dan|dengan|untuk|dari|tidak|akan|bisa|sudah|belum|lebih|paling|juga|saja|adalah|pada|dalam|ini|itu|kamu|kita|kami|mereka|dia|apa|siapa|kapan|dimana|bagaimana|kenapa|mengapa|harus|wajib|boleh|jangan|masih|telah|sedang|baru|lama|besar|kecil|tinggi|rendah|naik|turun|jual|beli|harga|gratis|gimana|gak|nggak|udah|aja|banget|kok|sih|nih|deh|ya|sih)\b/i;

// Kata khas Inggris
const KATA_INGGRIS = /\b(the|and|with|for|from|this|that|will|has|have|are|was|were|new|how|why|what|after|before|over|into|its|his|her|you|your|can|not|but|all|out|get|got|make|made|said|says|one|two|first|last|best|top|more|most|now|then|than|when|where|which|who|about|against|between|during|through)\b/i;

function bahasaJudul(judul) {
    const t = String(judul);
    const adaIndo = KATA_INDONESIA.test(t);
    const adaInggris = KATA_INGGRIS.test(t);
    if (adaIndo) return "id";
    if (adaInggris) return "en";
    // Tidak ada penanda jelas: pakai rasio kata Inggris
    const kata = t.split(/\s+/);
    const ing = (t.match(KATA_INGGRIS) || []).length;
    return (kata.length > 4 && ing / kata.length > 0.25) ? "en" : "id";
}

function adaEmoji(t) { return /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u.test(String(t)); }

// Kata kunci GAME/ESPORT (bukan sepak bola)
const GAME_ESPORT = /\b(game|gaming|gamer|esport|esports|mlbb|mobile legends|mpl|dota|valorant|pubg|free fire|ffws|genshin|honkai|pokemon|nintendo|playstation|xbox|steam|epic games|riot|moonton|garena|roblox|minecraft|fortnite|call of duty|codm|aov|arena of valor|honor of kings|league of legends|wild rift|efootball|fifa mobile|roster|scrim|patch|update game|rilis game|konsol|handheld)\b/i;

// Kata kunci SEPAK BOLA & olahraga non-game (harus dibuang dari portal game)
const BUKAN_GAME = /\b(futsal|sepak ?bola|piala asia|aff|timnas|liga 1|liga inggris|premier league|la liga|serie a|bundesliga|real madrid|barcelona|persija|persib|arema|ronaldo|messi|mbappe|nba|badminton|bulu tangkis|voli|basket|renang|atletik|tinju|motogp|formula 1|f1|balap|klub|gol|kiper|pelatih|stadion)\b/i;

// Feed game/esport yang SUDAH DIUJI hidup dan berbahasa Indonesia
const FEED_GAME = [
    { nama: "Revivaltv", url: "https://revivaltv.id/feed/", kategori: "Esports" },
    { nama: "Esportsku", url: "https://esportsku.com/feed/", kategori: "Esports" },
    { nama: "Hybrid", url: "https://hybrid.co.id/feed/", kategori: "Gaming" },
    { nama: "Detik Games", url: "https://inet.detik.com/games/rss", kategori: "Gaming" },
    { nama: "Gamedaim", url: "https://www.gamedaim.com/feed/", kategori: "Gaming" },
    { nama: "Gamebrott", url: "https://gamebrott.com/feed/", kategori: "Gaming" },
    { nama: "Kincir", url: "https://kincir.com/rss", kategori: "Gaming" },
    { nama: "Gizmologi", url: "https://gizmologi.id/feed/", kategori: "Teknologi" }
];

(async () => {
    const sb = lib.db();
    const arg = process.argv.slice(2);
    const mode = arg[0] || "--laporan";

    const { data: semua } = await sb.from("news_articles").select("id, slug, title, category, content, author, image_url");
    console.log(`\n  ═══ LAPORAN PORTAL BERITA (${semua.length} berita) ═══\n`);

    // ── Klasifikasi ──
    const bahasaInggris = semua.filter((b) => bahasaJudul(b.title) === "en" || adaEmoji(b.title));
    const sepakBola = semua.filter((b) => BUKAN_GAME.test(b.title) && !GAME_ESPORT.test(b.title));
    const gameEsport = semua.filter((b) => GAME_ESPORT.test(b.title));
    const tanpaFoto = semua.filter((b) => !b.image_url);

    console.log(`    judul Inggris/emoji : ${bahasaInggris.length}   ← harus dibuang`);
    console.log(`    bukan game/esport   : ${sepakBola.length}   ← harus dibuang`);
    console.log(`    game/esport         : ${gameEsport.length}`);
    console.log(`    tanpa foto          : ${tanpaFoto.length}`);

    if (mode === "--laporan") {
        console.log(`\n  ═══ CONTOH YANG HARUS DIBUANG ═══`);
        [...bahasaInggris.slice(0, 6), ...sepakBola.slice(0, 6)].forEach((b) =>
            console.log(`    [${b.author || "?"}] ${b.title.slice(0, 60)}`));
        console.log(`\n  Jalankan dengan --bersihkan untuk membuang, lalu --tambah untuk menambah.\n`);
        return;
    }

    // ── BUANG yang tidak pantas ──
    if (mode === "--bersihkan" || mode === "--semua") {
        const buang = [...new Set([...bahasaInggris, ...sepakBola].map((b) => b.id))];
        console.log(`\n  ═══ BUANG ${buang.length} BERITA ═══`);
        let dihapus = 0;
        for (let i = 0; i < buang.length; i += 50) {
            const kelompok = buang.slice(i, i + 50);
            // Hapus kredit sumbernya dulu (kalau ada), lalu beritanya
            await sb.from("news_sources").delete().in("article_id", kelompok);
            const { error } = await sb.from("news_articles").delete().in("id", kelompok);
            if (!error) dihapus += kelompok.length;
            else console.log(`      ❌ ${error.message.slice(0, 60)}`);
        }
        console.log(`    ✅ ${dihapus} berita dibuang`);
        const { count } = await sb.from("news_articles").select("*", { count: "exact", head: true });
        console.log(`    sisa: ${count}`);
    }

    // ── TAMBAH berita game/esport ──
    if (mode === "--tambah" || mode === "--semua") {
        console.log(`\n  ═══ TAMBAH BERITA GAME/ESPORT ═══\n`);

        const { data: adaSekarang } = await sb.from("news_articles").select("title");
        const judulAda = new Set((adaSekarang || []).map((b) => b.title.toLowerCase().trim()));

        let ditambah = 0, dilewati = 0;
        for (const feed of FEED_GAME) {
            console.log(`    ── ${feed.nama} ──`);
            let item = [];
            try {
                item = await lib.ambilDariRss(feed);
            } catch (e) {
                console.log(`      ❌ ${e.message.slice(0, 50)}`);
                continue;
            }

            for (const a of item) {
                if (judulAda.has(a.judul.toLowerCase().trim())) { dilewati++; continue; }
                // Hanya yang benar-benar game/esport, bukan sepak bola
                if (!GAME_ESPORT.test(a.judul) || BUKAN_GAME.test(a.judul)) { dilewati++; continue; }
                if (bahasaJudul(a.judul) === "en" || adaEmoji(a.judul)) { dilewati++; continue; }

                try {
                    const isi = await isiArtikel.ambilIsiPenuh(a.link);
                    if (isi.teks.length < 700) { dilewati++; await tunggu(1000); continue; }

                    const foto = await lib.cariFoto(lib.kataKunciFoto(a.judul, a.kategori));
                    const sekarang = new Date().toISOString();
                    const konten = isi.paragraf.map((p) => "<p>" + p + "</p>").join("\n");
                    const jumlahKata = konten.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
                    const kalimat = a.isi.split(/(?<=[.!?])\s+/);
                    const ringkas = (kalimat.slice(0, 2).join(" ") || a.isi).slice(0, 240);

                    const baris = {
                        slug: lib.slugDari(a.judul),
                        title: a.judul,
                        excerpt: ringkas,
                        content: konten,
                        category: feed.kategori,
                        tags: [feed.kategori, "NexShop", feed.nama],
                        author: feed.nama,
                        status: "published",
                        published_at: a.pubDate ? new Date(a.pubDate).toISOString() : sekarang,
                        created_at: sekarang,
                        updated_at: sekarang,
                        image_url: foto ? foto.url : null,
                        image_credit: foto ? `${foto.kredit} · ${foto.lisensi} · Wikimedia Commons` : null,
                        seo_title: a.judul.slice(0, 70),
                        seo_description: ringkas.slice(0, 160),
                        keywords: [feed.kategori, "esports", "gaming", "NexShop"],
                        view_count: 0,
                        is_featured: false,
                        is_pinned: false,
                        word_count: jumlahKata
                    };

                    const { data: masuk, error } = await sb.from("news_articles").insert(baris).select("id").single();
                    if (error) {
                        console.log(`      ❌ ${error.message.slice(0, 50)}  ${a.judul.slice(0, 34)}`);
                        await tunggu(800);
                        continue;
                    }
                    judulAda.add(a.judul.toLowerCase().trim());
                    await sb.from("news_sources").insert({
                        article_id: masuk.id, source_name: feed.nama, source_url: a.link,
                        source_title: a.judul, source_published_at: a.pubDate ? new Date(a.pubDate).toISOString() : sekarang,
                        notes: foto ? `Foto: ${foto.kredit} (${foto.lisensi}) — ${foto.halaman}` : null
                    });
                    ditambah++;
                    console.log(`      ✅ ${String(isi.teks.length).padStart(5)} kar · ${foto ? "foto ✓" : "foto ✗"}  ${a.judul.slice(0, 44)}`);
                } catch (e) {
                    console.log(`      ❌ ${e.message.slice(0, 46)}`);
                }
                await tunggu(1200);
            }
        }
        console.log(`\n    ditambahkan: ${ditambah} · dilewati: ${dilewati}`);
    }

    const { count: akhir } = await sb.from("news_articles").select("*", { count: "exact", head: true });
    const { data: semuaAkhir } = await sb.from("news_articles").select("id, title, image_url");
    const fotoAkhir = semuaAkhir.filter((b) => b.image_url).length;
    console.log(`\n  ═══ HASIL AKHIR ═══`);
    console.log(`    total berita : ${akhir}`);
    console.log(`    punya foto   : ${fotoAkhir}`);
    console.log(`    tanpa foto   : ${akhir - fotoAkhir}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
