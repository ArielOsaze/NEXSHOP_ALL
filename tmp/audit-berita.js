/*
  AUDIT PORTAL BERITA -- SEBELUM RESET

  Tugas: ganti berita lama (gambar AI-generated, isi pendek) dengan 100-500
  berita ASLI: foto asli berlisensi, isi panjang, berkredit, tentang game
  terbaru / esport MPL / teknologi / Xinet. Plus ganti data dummy (indeks
  terkini) dengan data nyata dari web penyedia.

  SEBELUM menghapus apa pun, skrip ini mengumpulkan FAKTA:
    - berapa berita, statusnya apa saja
    - berapa yang gambarnya AI-generated / tidak ada
    - berapa yang isinya pendek
    - sumber (source_name) apa saja
    - kolom apa saja yang ada di tabel (supaya tahu apa yang bisa diisi)

  Jalankan di server (kredensial Supabase hanya ada di sana).
*/

const path = require("path");

// Skrip ini dijalankan dari DALAM nexshop-backend (node tmp/audit-berita.js
// dengan cwd nexshop-backend) supaya `dotenv` dan `@supabase/supabase-js`
// ditemukan di node_modules backend.
require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

(async () => {
    // ── 1. Total & status ──
    const { count: total } = await sb.from("news_articles").select("*", { count: "exact", head: true });
    console.log("\n  ═══ JUMLAH ═══");
    console.log("    total berita: " + total);

    // ── 2. Struktur tabel (kolom apa saja) ──
    const { data: satu } = await sb.from("news_articles").select("*").limit(1);
    console.log("\n  ═══ KOLOM TABEL news_articles ═══");
    if (satu && satu[0]) {
        const kolom = Object.keys(satu[0]);
        console.log("    " + kolom.length + " kolom:");
        kolom.forEach((k) => {
            const v = satu[0][k];
            const tipe = v === null ? "null" : Array.isArray(v) ? "array" : typeof v;
            console.log(`      ${k.padEnd(24)} ${tipe}`);
        });
    }

    // ── 3. Semua berita: analisis gambar & panjang isi ──
    const { data: semua } = await sb.from("news_articles").select("*").order("created_at", { ascending: false });
    if (!semua || !semua.length) { console.log("\n  (tidak ada berita)"); return; }

    let tanpaGambar = 0, gambarAI = 0, gambarAsli = 0, gambarKosong = 0;
    const polaAI = /generate|ai-|dall|midjourney|placeholder|dummy|unsplash|picsum|lorem|example\.com/i;
    const domainGambar = {};

    semua.forEach((a) => {
        const img = String(a.image_url || a.image || a.thumbnail || a.cover_image || "").trim();
        if (!img) { tanpaGambar++; return; }
        if (polaAI.test(img)) gambarAI++;
        else gambarAsli++;
        try {
            const h = new URL(img).hostname;
            domainGambar[h] = (domainGambar[h] || 0) + 1;
        } catch { gambarKosong++; }
    });

    console.log("\n  ═══ GAMBAR ═══");
    console.log("    tanpa gambar      : " + tanpaGambar);
    console.log("    pola AI/placeholder: " + gambarAI);
    console.log("    URL lain          : " + gambarAsli);
    console.log("    URL tidak valid   : " + gambarKosong);
    console.log("    ── domain gambar ──");
    Object.entries(domainGambar).sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([h, n]) => console.log(`      ${String(n).padStart(4)}x  ${h}`));

    // ── 4. Panjang isi ──
    const kolomIsi = ["content", "body", "article", "isi", "description", "summary", "excerpt"].find((k) => k in semua[0]);
    console.log("\n  ═══ PANJANG ISI (kolom: " + (kolomIsi || "tidak ada") + ") ═══");
    if (kolomIsi) {
        const panjang = semua.map((a) => String(a[kolomIsi] || "").length).sort((a, b) => a - b);
        const pendek = panjang.filter((p) => p < 1500).length;
        console.log("    terpendek : " + panjang[0] + " karakter");
        console.log("    tengah    : " + panjang[Math.floor(panjang.length / 2)] + " karakter");
        console.log("    terpanjang: " + panjang[panjang.length - 1] + " karakter");
        console.log("    < 1500 kar (terlalu pendek): " + pendek + " dari " + panjang.length);
    }

    // ── 5. Status ──
    console.log("\n  ═══ STATUS ═══");
    const status = {};
    semua.forEach((a) => { const s = a.status || "(kosong)"; status[s] = (status[s] || 0) + 1; });
    Object.entries(status).forEach(([s, n]) => console.log(`    ${String(n).padStart(4)}x  ${s}`));

    // ── 6. Sumber ──
    console.log("\n  ═══ SUMBER ═══");
    const sumber = {};
    semua.forEach((a) => { const s = a.source_name || a.source || "(kosong)"; sumber[s] = (sumber[s] || 0) + 1; });
    Object.entries(sumber).sort((a, b) => b[1] - a[1]).slice(0, 15).forEach(([s, n]) => console.log(`    ${String(n).padStart(4)}x  ${s}`));

    // ── 7. Kategori ──
    const kolomKat = ["category", "kategori", "tags", "tag"].find((k) => k in semua[0]);
    if (kolomKat) {
        console.log("\n  ═══ KATEGORI (kolom: " + kolomKat + ") ═══");
        const kat = {};
        semua.forEach((a) => {
            const v = a[kolomKat];
            if (Array.isArray(v)) v.forEach((x) => { kat[x] = (kat[x] || 0) + 1; });
            else if (v) kat[v] = (kat[v] || 0) + 1;
        });
        Object.entries(kat).sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([k, n]) => console.log(`    ${String(n).padStart(4)}x  ${k}`));
    }

    // ── 8. Contoh 5 berita (judul + sumber + gambar) ──
    console.log("\n  ═══ CONTOH 5 BERITA TERBARU ═══");
    semua.slice(0, 5).forEach((a, i) => {
        console.log(`    ${i + 1}. ${String(a.title || "").slice(0, 70)}`);
        console.log(`       sumber: ${a.source_name || a.source || "-"}  |  url: ${String(a.source_url || a.url || "-").slice(0, 60)}`);
        console.log(`       gambar: ${String(a.image_url || a.image || "-").slice(0, 80)}`);
    });

    // ── 9. Tabel pendukung (sumber & indeks) ──
    console.log("\n  ═══ TABEL news_sources ═══");
    const { data: src } = await sb.from("news_sources").select("*").limit(20);
    if (src && src.length) {
        console.log("    kolom: " + Object.keys(src[0]).join(", "));
        src.slice(0, 10).forEach((s) => console.log(`      ${s.name || s.source_name || s.id}  ${s.url || s.base_url || ""}`));
    } else console.log("    (kosong)");

    console.log("");
})().catch((e) => console.log("  ERROR: " + e.message));
