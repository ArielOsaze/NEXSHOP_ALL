/*
  SATUKAN PALET PORTAL RESELLER KE AMBER — EDIT LANGSUNG BERKAS CSS
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "warnanya jelek gaenak diliat"

  TEMUAN TERUKUR:
    Seluruh CSS portal memakai 203 warna di luar palet amber:
        cyan  : 158 pemakaian
        hijau :  45 pemakaian
    Tiga keluarga warna (amber + cyan + hijau) bertabrakan di satu halaman.

  KENAPA PENDEKATAN SEBELUMNYA SALAH:
    Percobaan pertama membuat aturan seperti
        .rs-portal-page [style*="rgb(15, 23, 42)"] { ... }
    Aturan itu hanya cocok untuk GAYA INLINE, sedangkan warnanya datang
    dari KELAS CSS. Jadi aturan itu tidak berguna sama sekali.

  PENDEKATAN YANG BENAR:
    Mengedit langsung berkas CSS-nya. Aman karena `portal-reseller-*.css`
    HANYA dimuat oleh portal-reseller.html -- sudah diperiksa:
        reseller.html       memuat 0 berkas portal
        docs-reseller.html  memuat 0 berkas portal
        portal-reseller.html memuat 14 berkas portal
    Jadi /reseller dan /docs-reseller (desain semula) TIDAK tersentuh.

  CARA MEMILIH WARNA PENGGANTI:
    Setiap warna dinilai dari:
      (a) KECERAHAN (luminance WCAG) -- supaya kontras tidak turun
      (b) KEJENUHAN (saturation)      -- menentukan keluarga warna

    - Warna JENUH (cyan/hijau pekat) -> keluarga AMBER
    - Warna KUSAM (abu kebiruan)     -> keluarga ABU HANGAT
      (kalau dipaksa jadi amber, teks abu akan jadi coklat dan malah jelek)

    Warna gelap (luminance < 0,03) selalu jadi abu hangat gelap, supaya
    latar tetap tenang dan tidak jadi coklat menyala.

  Palet acuan yang SUDAH dipakai halaman:
    latar   : rgb(12,10,8)   rgb(26,23,20)   rgb(34,30,25)   rgb(43,38,32)
    teks    : rgb(148,138,120)  rgb(196,186,168)  rgb(247,243,236)
    aksen   : rgb(232,163,61)
*/

const fs = require("fs");
const path = require("path");

const DIR = path.join(process.cwd(), "nexshop-frontend");
const CADANGAN = path.join(process.cwd(), "backup-css-warna");

/** Kecerahan relatif (WCAG). */
function terang(r, g, b) {
    const f = (x) => {
        x /= 255;
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** Kejenuhan sederhana: (maks - min) / maks. */
function jenuh(r, g, b) {
    const maks = Math.max(r, g, b);
    if (maks === 0) return 0;
    return (maks - Math.min(r, g, b)) / maks;
}

/** Apakah warna ini bukan keluarga amber? */
function bukanAmber(r, g, b, a) {
    if (a < 0.08) return false;
    const maks = Math.max(r, g, b), min = Math.min(r, g, b);
    if (maks - min < 22) return false;
    if (r >= g && g >= b) return false;
    return true;
}

// ── Tangga warna ABU HANGAT (luminance -> warna) ──
const TANGGA_ABU = [
    [0.0030, [12, 10, 8]],
    [0.0093, [26, 23, 20]],
    [0.0133, [34, 30, 25]],
    [0.0200, [43, 38, 32]],
    [0.0327, [55, 50, 44]],
    [0.0435, [64, 58, 50]],
    [0.0671, [80, 73, 64]],
    [0.1051, [99, 90, 79]],
    [0.1473, [115, 105, 92]],
    [0.2038, [135, 123, 107]],
    [0.2583, [148, 138, 120]],
    [0.3432, [168, 157, 139]],
    [0.4968, [196, 186, 168]],
    [0.6498, [218, 210, 196]],
    [0.8924, [247, 243, 236]]
];

// ── Tangga warna AMBER (luminance -> warna) ──
const TANGGA_AMBER = [
    [0.0279, [62, 42, 16]],
    [0.0483, [84, 57, 21]],
    [0.0796, [108, 73, 27]],
    [0.1384, [140, 95, 35]],
    [0.1975, [165, 112, 41]],
    [0.3069, [200, 138, 50]],
    [0.4369, [232, 163, 61]],
    [0.5511, [248, 184, 96]],
    [0.7024, [253, 212, 152]],
    [0.8296, [255, 232, 196]]
];

/** Pilih warna pengganti. */
function pengganti(r, g, b) {
    const L = terang(r, g, b);

    // Warna sangat gelap -> selalu abu hangat (latar tenang)
    // Warna kusam (abu kebiruan) -> abu hangat
    // Warna jenuh (cyan/hijau) -> amber
    const pakaiAmber = L >= 0.03 && jenuh(r, g, b) >= 0.35;
    const tangga = pakaiAmber ? TANGGA_AMBER : TANGGA_ABU;

    let terbaik = tangga[0][1], jarak = Infinity;
    for (const [l, w] of tangga) {
        const d = Math.abs(l - L);
        if (d < jarak) { jarak = d; terbaik = w; }
    }
    return terbaik;
}

// ── Siapkan folder cadangan ──
if (!fs.existsSync(CADANGAN)) fs.mkdirSync(CADANGAN, { recursive: true });

const berkas = fs.readdirSync(DIR)
    .filter((f) => /^portal-reseller-.*\.css$/.test(f) && f !== "portal-reseller-satu-palet.css");

let totalGanti = 0;
const ringkas = [];

for (const f of berkas) {
    const jalur = path.join(DIR, f);
    const asli = fs.readFileSync(jalur, "utf8");

    // Cadangkan berkas asli sekali saja
    const jalurCadangan = path.join(CADANGAN, f);
    if (!fs.existsSync(jalurCadangan)) fs.writeFileSync(jalurCadangan, asli, "utf8");

    let jumlah = 0;

    // Ganti bentuk rgb()/rgba()
    let hasil = asli.replace(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(\s*,\s*([\d.]+))?\s*\)/g,
        (utuh, rs, gs, bs, _spasi, as) => {
            const r = +rs, g = +gs, b = +bs;
            const a = as !== undefined ? parseFloat(as) : 1;
            if (!bukanAmber(r, g, b, a)) return utuh;

            const [nr, ng, nb] = pengganti(r, g, b);
            jumlah++;
            return a < 1 ? `rgba(${nr}, ${ng}, ${nb}, ${a})` : `rgb(${nr}, ${ng}, ${nb})`;
        });

    // Ganti bentuk #RRGGBB
    hasil = hasil.replace(/#([0-9A-Fa-f]{6})\b/g, (utuh, h) => {
        const r = parseInt(h.slice(0, 2), 16);
        const g = parseInt(h.slice(2, 4), 16);
        const b = parseInt(h.slice(4, 6), 16);
        if (!bukanAmber(r, g, b, 1)) return utuh;

        const [nr, ng, nb] = pengganti(r, g, b);
        jumlah++;
        return `rgb(${nr}, ${ng}, ${nb})`;
    });

    if (jumlah > 0) {
        fs.writeFileSync(jalur, hasil, "utf8");
        totalGanti += jumlah;
    }
    ringkas.push({ berkas: f, jumlah });
}

console.log(`\n  ═══ GANTI WARNA DI BERKAS CSS PORTAL ═══\n`);
console.log(`  berkas diperiksa : ${berkas.length}`);
console.log(`  cadangan         : backup-css-warna/\n`);
console.log(`  berkas                                 warna diganti`);
ringkas.sort((a, b) => b.jumlah - a.jumlah).forEach((r) =>
    console.log(`  ${r.berkas.padEnd(38)} ${String(r.jumlah).padStart(4)}`));
console.log(`\n  TOTAL warna diganti : ${totalGanti}\n`);

// Periksa sisa warna non-amber
console.log(`  ── sisa warna non-amber ──`);
let sisa = 0;
for (const f of berkas) {
    const isi = fs.readFileSync(path.join(DIR, f), "utf8");
    let n = 0;
    for (const m of isi.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(\s*,\s*([\d.]+))?\s*\)/g)) {
        const a = m[5] !== undefined ? parseFloat(m[5]) : 1;
        if (bukanAmber(+m[1], +m[2], +m[3], a)) n++;
    }
    for (const m of isi.matchAll(/#([0-9A-Fa-f]{6})\b/g)) {
        const h = m[1];
        if (bukanAmber(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1)) n++;
    }
    if (n) { console.log(`    ${f.padEnd(38)} ${n}`); sisa += n; }
}
console.log(`    TOTAL SISA : ${sisa} ${sisa === 0 ? "✅ bersih" : "❌"}\n`);
