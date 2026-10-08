/*
  GANTI SEMUA WARNA CYAN MENTAH -> TOKEN ARAH BARU

  MASALAH: arah visual baru sudah dipasang, tapi 72 warna cyan masih
  ditulis MENTAH (bukan token) di 8 berkas CSS. Aturan yang memakai warna
  mentah tidak bisa dipengaruhi oleh penggantian token -- jadi tombol
  utama, lencana, dan garis masih biru/cyan walau tokennya sudah amber.

  CONTOH NYATA yang terukur:
      .tv-auth-primary { background: var(--ax-accent-ink) }  -> #0E7490 (cyan)
      .tv-auth-primary:hover { background: #0C6680 }         -> cyan MENTAH
      .tv-auth-primary:active { background: #0A5A72 }        -> cyan MENTAH

  Yang diganti HANYA warna aksen/merek. Warna semantik (berhasil/gagal/
  peringatan) TIDAK disentuh -- kalau ikut diganti, user tidak bisa lagi
  membedakan "tombol utama" dari "pesan berhasil".

  Peta warna:
      #22D3EE  #22d3ee  ->  var(--nx-accent)        (aksen utama)
      #38BDF8  #38bdf8  ->  var(--nx-accent-hi)     (aksen hover)
      #00c2e8           ->  var(--nx-accent-hi)
      #0891b2           ->  var(--nx-accent-lo)     (aksen tertekan)
      #0E7490  #0e7490  ->  var(--nx-accent-ink)    (teks di atas aksen)
      #0C6680           ->  var(--nx-accent-lo)
      #0A5A72           ->  var(--nx-accent-lo)
      #a5e8f5           ->  var(--nx-accent-line)
      #e0f7fd           ->  var(--nx-accent-soft)
      #ecfeff           ->  var(--nx-accent-soft)

  `!important` pada nilai var() dipertahankan kalau aslinya ada, supaya
  kekhususan aturan tidak berubah.
*/

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const FRONTEND = path.join(ROOT, "nexshop-frontend");

// Berkas yang TIDAK boleh disentuh: berkas arah baru (sumber kebenaran)
// dan CSS yang dipakai seluruh situs.
const LEWATI = new Set([
    "portal-reseller-arah-baru.css"
]);

const PETA = [
    // Panjang dulu supaya tidak ada penggantian sebagian
    [/rgba\(34,\s*211,\s*238,\s*0\.12\)/gi, "var(--nx-accent-dim)"],
    [/rgba\(34,\s*211,\s*238,\s*0\.30\)/gi, "var(--nx-accent-line)"],
    [/rgba\(34,\s*211,\s*238,\s*0\.32\)/gi, "var(--nx-accent-line)"],
    [/rgba\(34,\s*211,\s*238,\s*0\.14\)/gi, "var(--nx-accent-dim)"],
    [/rgba\(34,\s*211,\s*238,\s*0\.10\)/gi, "var(--nx-accent-soft)"],
    [/rgba\(34,\s*211,\s*238,\s*0\.07\)/gi, "var(--nx-accent-soft)"],
    [/rgba\(34,\s*211,\s*238,\s*0\.4\)/gi, "var(--nx-accent-line)"],
    [/#22d3ee/gi, "var(--nx-accent)"],
    [/#38bdf8/gi, "var(--nx-accent-hi)"],
    [/#00c2e8/gi, "var(--nx-accent-hi)"],
    [/#0891b2/gi, "var(--nx-accent-lo)"],
    [/#0e7490/gi, "var(--nx-accent-ink)"],
    [/#0c6680/gi, "var(--nx-accent-lo)"],
    [/#0a5a72/gi, "var(--nx-accent-lo)"],
    [/#a5e8f5/gi, "var(--nx-accent-line)"],
    [/#e0f7fd/gi, "var(--nx-accent-soft)"],
    [/#ecfeff/gi, "var(--nx-accent-soft)"]
];

let totalGanti = 0;
const rincian = [];

for (const berkas of fs.readdirSync(FRONTEND).filter((f) => f.startsWith("portal-reseller") && f.endsWith(".css"))) {
    if (LEWATI.has(berkas)) continue;
    const p = path.join(FRONTEND, berkas);
    const asli = fs.readFileSync(p, "utf8");
    let isi = asli;
    let n = 0;

    for (const [pola, ganti] of PETA) {
        const sebelum = isi;
        isi = isi.replace(pola, ganti);
        if (isi !== sebelum) {
            const c = (sebelum.match(pola) || []).length;
            n += c;
        }
    }

    if (isi !== asli) {
        fs.writeFileSync(p, isi);
        totalGanti += n;
        rincian.push({ berkas, n });
    }
}

console.log("  ═══ WARNA CYAN MENTAH -> TOKEN ═══");
rincian.sort((a, b) => b.n - a.n).forEach((r) => console.log(`    ${String(r.n).padStart(3)}x  ${r.berkas}`));
console.log(`\n    TOTAL: ${totalGanti} penggantian di ${rincian.length} berkas`);

// Verifikasi: pastikan tidak ada sisa warna cyan mentah
console.log("\n  ═══ SISA WARNA CYAN MENTAH ═══");
const SISA = /#(22d3ee|38bdf8|00c2e8|0891b2|0e7490|0c6680|0a5a72|a5e8f5|e0f7fd|ecfeff)\b/gi;
let adaSisa = false;
for (const berkas of fs.readdirSync(FRONTEND).filter((f) => f.startsWith("portal-reseller") && f.endsWith(".css"))) {
    if (LEWATI.has(berkas)) continue;
    const isi = fs.readFileSync(path.join(FRONTEND, berkas), "utf8");
    // Buang komentar dulu -- warna di dalam komentar adalah dokumentasi
    const bersih = isi.replace(/\/\*[\s\S]*?\*\//g, "");
    const m = bersih.match(SISA);
    if (m) {
        console.log(`    ❌ ${berkas}: ${[...new Set(m.map((x) => x.toLowerCase()))].join(", ")}`);
        adaSisa = true;
    }
}
if (!adaSisa) console.log("    ✅ tidak ada sisa (di luar komentar)");
