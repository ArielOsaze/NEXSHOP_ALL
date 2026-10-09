/*
  UJI PARAFRASE: apakah kalimatnya BENAR-BENAR berubah?
  ═══════════════════════════════════════════════════════════════════════

  Membandingkan kalimat ASLI (dari sumber) dengan hasil parafrase,
  dan menghitung berapa persen kata yang berubah.

  Kalau perubahan kata di bawah 15%, berarti parafrasenya terlalu tipis --
  masih terlihat seperti salinan.
*/

const lib = require("./lib-berita.js");
const tulis = require("./lib-tulis-ulang.js");
const parafrase = require("./lib-parafrase.js");

/** Hitung persentase kata yang berbeda antara dua teks */
function persenBeda(asli, baru) {
    const pisah = (t) => String(t).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
    const a = pisah(asli), b = pisah(baru);
    if (!a.length) return 0;
    // Hitung kata di teks asli yang TIDAK muncul di teks baru (per posisi kasar)
    const panjang = Math.max(a.length, b.length);
    let beda = 0;
    for (let i = 0; i < panjang; i++) {
        if (a[i] !== b[i]) beda++;
    }
    return Math.round(beda / panjang * 100);
}

(async () => {
    const sb = lib.db();
    const { data: semua } = await sb.from("news_articles")
        .select("id, title, content, category")
        .order("id")
        .limit(5);

    console.log(`\n  ══════════════════════════════════════════════════════════════════════`);
    console.log(`  UJI PARAFRASE — SEBELUM vs SESUDAH`);
    console.log(`  ══════════════════════════════════════════════════════════════════════\n`);

    for (const b of semua) {
        const bersih = tulis.bersihkanKonten(b.content);
        const kalimat = tulis.kalimatBersih(bersih).slice(0, 4);

        console.log(`  ── ${b.title.slice(0, 64)}`);
        console.log(`  ──────────────────────────────────────────────────────────────────────`);

        for (const k of kalimat) {
            const baru = parafrase.parafraseKalimat(k);
            const beda = persenBeda(k, baru);
            console.log(`  ASLI : ${k.slice(0, 110)}`);
            console.log(`  BARU : ${baru.slice(0, 110)}`);
            console.log(`  beda : ${beda}%  ${beda >= 20 ? "✅" : beda >= 12 ? "⚠️" : "❌ kurang"}`);
            console.log("");
        }
    }
})().catch((e) => console.log("  ❌ " + e.message));
