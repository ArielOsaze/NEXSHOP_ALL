/*
  SISTEM WARNA KETIGA DI HALAMAN AKSES -> ARAH BARU

  MASALAH: `portal-reseller-auth-dark.css` mendefinisikan SISTEM WARNA
  SENDIRI yang tidak memakai token sama sekali -- semua nilai ditulis mentah:

      --bg-panel-2: #202020    (abu NETRAL)
      --line:       #3D3D3D    (abu NETRAL)
      --text:       #F0F0F0    (abu NETRAL)
      color:        #B8B8B8    (abu NETRAL)

  Itu sebabnya teks judul & paragraf tetap rgb(240,240,240) walau token
  sudah diganti: aturan-aturan ini MENANG dan tidak memakai token.

  Jadi halaman akses punya TIGA sistem warna bertumpuk:
    1. portal-reseller-ui.css          (:root, terang + cyan)
    2. portal-reseller-auth-pro.css    (--ax-*, gelap + cyan)
    3. portal-reseller-auth-dark.css   (mentah, gelap + abu netral)  <- MENANG
    4. portal-reseller-arah-baru.css   (--nx-*, gelap HANGAT + amber)

  Perbaikan: semua warna mentah di berkas ke-3 diganti token arah baru.
  Warna SEMANTIK (berhasil/gagal/peringatan) dan warna khusus (mis. warna
  kamera KTP) TIDAK disentuh.

  Peta (nilai diambil dari komentar berkasnya sendiri):
      #0F0F0F  latar paling belakang  -> var(--nx-void)
      #181818  panel                  -> var(--nx-surface)
      #202020  panel hover            -> var(--nx-surface-2)
      #292929  panel tertekan         -> var(--nx-surface-3)
      #2A2A2A  garis halus            -> var(--nx-line)
      #3D3D3D  garis                  -> var(--nx-line-2)
      #333333  garis (varian)         -> var(--nx-line-2)
      #F0F0F0  teks utama             -> var(--nx-ink)
      #B8B8B8  teks kedua             -> var(--nx-ink-2)
*/

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const BERKAS = [
    "portal-reseller-auth-dark.css",
    "portal-reseller-auth-pro.css",
    "portal-reseller-auth.css",
    "portal-reseller-dark.css",
    "portal-reseller-responsif.css",
    "portal-reseller-selaras-admin.css",
    "portal-reseller-ui.css",
    "portal-reseller-dashboard.css",
    "portal-reseller-item-admin.css"
];

const PETA = [
    // Latar (paling gelap -> paling terang)
    [/#0[fF]0[fF]0[fF]\b/g, "var(--nx-void)"],
    [/#101010\b/g, "var(--nx-void)"],
    [/#121212\b/g, "var(--nx-canvas)"],
    [/#181818\b/g, "var(--nx-surface)"],
    [/#1[aA]1[aA]1[aA]\b/g, "var(--nx-surface)"],
    [/#202020\b/g, "var(--nx-surface-2)"],
    [/#292929\b/g, "var(--nx-surface-3)"],
    [/#2[aA]2[aA]2[aA]\b/g, "var(--nx-line)"],
    [/#333333\b/g, "var(--nx-line-2)"],
    [/#3[dD]3[dD]3[dD]\b/g, "var(--nx-line-2)"],
    // Teks
    [/#[fF]0[fF]0[fF]0\b/g, "var(--nx-ink)"],
    [/#[eE]8[eE]8[eE]8\b/g, "var(--nx-ink)"],
    [/#[bB]8[bB]8[bB]8\b/g, "var(--nx-ink-2)"],
    [/#[cC]0[cC]0[cC]0\b/g, "var(--nx-ink-2)"],
    [/#[aA]0[aA]0[aA]0\b/g, "var(--nx-ink-3)"],
    [/#[dD]0[dD]0[dD]0\b/g, "var(--nx-ink-2)"]
];

let total = 0;
const rincian = [];

for (const nama of BERKAS) {
    const p = path.join(ROOT, "nexshop-frontend", nama);
    if (!fs.existsSync(p)) continue;
    const asli = fs.readFileSync(p, "utf8");
    let isi = asli;
    let n = 0;

    for (const [pola, ganti] of PETA) {
        const sebelum = isi;
        isi = isi.replace(pola, ganti);
        if (isi !== sebelum) n += (sebelum.match(pola) || []).length;
    }

    if (isi !== asli) {
        fs.writeFileSync(p, isi);
        total += n;
        rincian.push({ nama, n });
    }
}

console.log("  ═══ WARNA ABU NETRAL -> TOKEN HANGAT ═══");
rincian.sort((a, b) => b.n - a.n).forEach((r) => console.log(`    ${String(r.n).padStart(3)}x  ${r.nama}`));
console.log(`\n    TOTAL: ${total} penggantian di ${rincian.length} berkas`);

// Verifikasi
console.log("\n  ═══ SISA WARNA NETRAL (di luar komentar) ═══");
const SISA = /#(0[fF]0[fF]0[fF]|101010|121212|181818|1[aA]1[aA]1[aA]|202020|292929|2[aA]2[aA]2[aA]|333333|3[dD]3[dD]3[dD]|[fF]0[fF]0[fF]0|[eE]8[eE]8[eE]8|[bB]8[bB]8[bB]8|[cC]0[cC]0[cC]0|[aA]0[aA]0[aA]0|[dD]0[dD]0[dD]0)\b/g;
let adaSisa = false;
for (const nama of BERKAS) {
    const p = path.join(ROOT, "nexshop-frontend", nama);
    if (!fs.existsSync(p)) continue;
    const bersih = fs.readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const m = bersih.match(SISA);
    if (m) {
        console.log(`    ❌ ${nama}: ${[...new Set(m.map((x) => x.toLowerCase()))].join(", ")} (${m.length}x)`);
        adaSisa = true;
    }
}
if (!adaSisa) console.log("    ✅ tidak ada sisa (di luar komentar)");
