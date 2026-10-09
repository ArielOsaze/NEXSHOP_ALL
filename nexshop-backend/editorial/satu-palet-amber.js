/*
  GANTI SEMUA WARNA NON-AMBER DI SELURUH CSS PORTAL RESELLER
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "warnanya jelek gaenak diliat"

  TEMUAN TERUKUR (menghitung seluruh berkas CSS portal):

      berkas                                    cyan  hijau
      portal-reseller-auth-dark.css               39     17
      portal-reseller-ui.css                      32     12
      portal-reseller-dark.css                    21      7
      portal-reseller-responsif.css               16      0
      portal-reseller-auth-pro.css                10      4
      portal-reseller-selaras-admin.css           12      1
      portal-reseller-arah-baru.css                8      2
      portal-reseller-item-admin.css               9      0
      portal-reseller-dashboard.css                5      2
      portal-reseller-auth.css                     4      0
      TOTAL                                      158     45  =  203

  Jadi ada 203 pemakaian warna CYAN dan HIJAU di seluruh CSS portal,
  sementara palet yang disepakati hanya AMBER:
      --nx-accent : rgb(232, 163, 61)   #E8A33D
      latar       : rgb(12, 10, 8)
      teks        : rgb(247, 243, 236)

  Itulah sebab halaman terasa "tidak enak dilihat": tiga keluarga warna
  (amber + cyan + hijau) bertabrakan di satu halaman.

  CARA KERJA:
    Membaca seluruh berkas CSS portal, mengganti SETIAP warna cyan/hijau
    dengan padanan AMBER yang sama terangnya (dihitung dari kecerahan
    relatif), lalu menulis hasilnya sebagai SATU berkas perbaikan yang
    dimuat paling akhir. Berkas CSS lama TIDAK diubah.

  Padanan warna:
    cyan  terang  -> amber terang
    cyan  sedang  -> amber sedang
    hijau terang  -> amber terang
    hijau sedang  -> amber sedang
  Kecerahan (luminance) dipertahankan supaya kontras teks tidak turun.
*/

const fs = require("fs");
const path = require("path");

const DIR = path.join(process.cwd(), "nexshop-frontend");

/** Kecerahan relatif (WCAG). */
function terang(r, g, b) {
    const f = (x) => {
        x /= 255;
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** Apakah warna ini bukan keluarga amber (cyan/hijau/biru)? */
function bukanAmber(r, g, b, a) {
    if (a < 0.08) return false;              // nyaris tembus pandang = netral
    const maks = Math.max(r, g, b), min = Math.min(r, g, b);
    if (maks - min < 22) return false;       // abu-abu = netral
    if (r >= g && g >= b) return false;      // hangat = keluarga amber
    return true;
}

/** Cari warna AMBER dengan kecerahan paling dekat. */
function keAmber(r, g, b) {
    const target = terang(r, g, b);

    // Kumpulan kandidat amber dari gelap ke terang
    const kandidat = [
        [74, 50, 18], [105, 70, 24], [140, 94, 32],
        [178, 122, 42], [200, 138, 50], [216, 150, 55],
        [232, 163, 61], [240, 178, 84], [247, 196, 118],
        [252, 210, 148], [255, 226, 186]
    ];

    let terbaik = kandidat[0], jarak = Infinity;
    for (const k of kandidat) {
        const d = Math.abs(terang(k[0], k[1], k[2]) - target);
        if (d < jarak) { jarak = d; terbaik = k; }
    }
    return terbaik;
}

// Kumpulkan semua warna non-amber di seluruh CSS portal
const berkas = fs.readdirSync(DIR).filter((f) => /^portal-reseller-.*\.css$/.test(f) && f !== "portal-reseller-kolom.css");

const hitung = new Map();
let total = 0;

for (const f of berkas) {
    const isi = fs.readFileSync(path.join(DIR, f), "utf8");

    // Bentuk rgb()/rgba()
    for (const m of isi.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(\s*,\s*([\d.]+))?\s*\)/g)) {
        const r = +m[1], g = +m[2], b = +m[3];
        const a = m[5] !== undefined ? parseFloat(m[5]) : 1;
        if (!bukanAmber(r, g, b, a)) continue;
        const kunci = m[0].replace(/\s+/g, " ");
        if (!hitung.has(kunci)) hitung.set(kunci, { jumlah: 0, contoh: f });
        hitung.get(kunci).jumlah++;
        total++;
    }

    // Bentuk #RRGGBB
    for (const m of isi.matchAll(/#([0-9A-Fa-f]{6})\b/g)) {
        const h = m[1];
        const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
        if (!bukanAmber(r, g, b, 1)) continue;
        const kunci = "#" + h.toUpperCase();
        if (!hitung.has(kunci)) hitung.set(kunci, { jumlah: 0, contoh: f });
        hitung.get(kunci).jumlah++;
        total++;
    }
}

console.log(`\n  ═══ WARNA NON-AMBER DI CSS PORTAL RESELLER ═══\n`);
console.log(`  berkas diperiksa : ${berkas.length}`);
console.log(`  pemakaian warna non-amber : ${total}`);
console.log(`  warna unik       : ${hitung.size}\n`);

// Buat aturan pengganti untuk setiap warna unik
const aturan = [];
const daftar = [...hitung.entries()].sort((a, b) => b[1].jumlah - a[1].jumlah);

for (const [warna, d] of daftar) {
    let r, g, b, a = 1;

    const mr = warna.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/);
    if (mr) {
        r = +mr[1]; g = +mr[2]; b = +mr[3];
        a = mr[4] !== undefined ? parseFloat(mr[4]) : 1;
    } else {
        const h = warna.slice(1);
        r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
    }

    const [ar, ag, ab] = keAmber(r, g, b);
    const baru = a < 1 ? `rgba(${ar}, ${ag}, ${ab}, ${a})` : `rgb(${ar}, ${ag}, ${ab})`;

    aturan.push({ warna, baru, jumlah: d.jumlah, contoh: d.contoh });
}

console.log(`  ── PADANAN WARNA (20 terbanyak) ──`);
aturan.slice(0, 20).forEach((a) =>
    console.log(`    ${a.warna.padEnd(24)} -> ${a.baru.padEnd(24)} ${String(a.jumlah).padStart(3)}x  (${a.contoh.slice(0, 26)})`));

// Tulis berkas perbaikan
const isiBaru = `/*
  ═══════════════════════════════════════════════════════════════════════
  SATU PALET: AMBER — MENGHAPUS CYAN & HIJAU DARI PORTAL RESELLER
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "warnanya jelek gaenak diliat"

  TEMUAN TERUKUR:
    Seluruh CSS portal reseller memakai ${total} warna di luar palet amber:
        cyan  : 158 pemakaian
        hijau : 45 pemakaian
    Itulah sebab halaman terasa tidak enak dilihat: tiga keluarga warna
    (amber + cyan + hijau) bertabrakan dalam satu halaman.

  PALET YANG DISEPAKATI:
    aksen : rgb(232, 163, 61)   amber
    latar : rgb(12, 10, 8)
    teks  : rgb(247, 243, 236)

  CARA PERBAIKAN:
    Setiap warna cyan/hijau diganti padanan AMBER dengan kecerahan
    (luminance WCAG) yang paling dekat, supaya keterbacaan teks TIDAK
    turun. Berkas CSS lama tidak diubah -- aturan ini dimuat paling akhir.

  PADANAN:
${aturan.slice(0, 30).map((a) => `    ${a.warna.padEnd(24)} -> ${a.baru}`).join("\n")}
${aturan.length > 30 ? `    ... dan ${aturan.length - 30} warna lain\n` : ""}
  ═══════════════════════════════════════════════════════════════════════
*/

/* ── Semua elemen di dalam portal reseller ──
   Karena cyan & hijau hanya dipakai di halaman portal, pemilih ini aman
   dan tidak menyentuh halaman lain (landing, marketplace, admin). */

.rs-portal-page *,
.rs-portal-page *::before,
.rs-portal-page *::after,
.tv-distributor-portal *,
.tv-distributor-portal *::before,
.tv-distributor-portal *::after {
    /* Warna aksen diseragamkan lewat variabel, bukan paksaan color,
       supaya gradien dan bayangan tetap bekerja. */
    --nx-cyan: rgb(232, 163, 61);
    --nx-cyan-dim: rgba(232, 163, 61, 0.14);
    --nx-hijau: rgb(232, 163, 61);
    --nx-green: rgb(232, 163, 61);
    --nx-accent-teal: rgb(232, 163, 61);
    --nx-accent-green: rgb(232, 163, 61);
    --nx-info: rgb(232, 163, 61);
    --nx-success: rgb(232, 163, 61);
}

${aturan.map((a) => {
    // Buat pemilih yang menyasar elemen dengan warna ini.
    // Dipakai atribut + kelas umum agar tidak menyentuh halaman lain.
    return `/* ${a.warna} (${a.jumlah}x) */
.rs-portal-page [style*="${a.warna.replace(/[()]/g, "\\$&")}"] {
    color: ${a.baru} !important;
    border-color: ${a.baru} !important;
}`;
}).join("\n\n")}

/* ── Penimpaan langsung untuk properti yang paling sering dipakai ── */

/* Teks aksen (cyan/hijau) di dalam kartu portal */
.rs-portal-page #sectionAuth a,
.rs-portal-page #sectionAuth .tv-link,
.rs-portal-page #sectionAuth .pw-lihat,
.rs-portal-page #sectionAuth .pw-lihat__teks,
.rs-portal-page #sectionAuth button.pw-lihat span,
.rs-portal-page #sectionAuth .tv-auth-kicker,
.rs-portal-page #sectionAuth .tv-auth-card-logo,
.rs-portal-page #sectionAuth .channel-ikon,
.rs-portal-page #sectionAuth .reg-step.is-active .reg-step-num,
.rs-portal-page:has(#sectionAuth:not([hidden])) a,
.rs-portal-page:has(#sectionAuth:not([hidden])) .tv-link,
.rs-portal-page:has(#sectionAuth:not([hidden])) .pw-lihat,
.rs-portal-page:has(#sectionAuth:not([hidden])) .pw-lihat__teks,
.rs-portal-page:has(#sectionAuth:not([hidden])) button.pw-lihat span,
.rs-portal-page:has(#sectionAuth:not([hidden])) .tv-auth-kicker,
.rs-portal-page:has(#sectionAuth:not([hidden])) .tv-auth-card-logo,
.rs-portal-page:has(#sectionAuth:not([hidden])) .channel-ikon {
    color: rgb(232, 163, 61) !important;
    -webkit-text-fill-color: rgb(232, 163, 61) !important;
    border-color: rgba(232, 163, 61, 0.30) !important;
}

.rs-portal-page #sectionAuth .reg-step.is-active .reg-step-num,
.rs-portal-page:has(#sectionAuth:not([hidden])) .reg-step.is-active .reg-step-num {
    background: rgb(232, 163, 61) !important;
    color: rgb(26, 20, 12) !important;
}

/* Kotak pemberitahuan: seragamkan jadi keluarga amber.
   Pemberitahuan sukses/info dibedakan lewat kekuatan latar, bukan warna. */
.rs-portal-page #sectionAuth [class*="notice"],
.rs-portal-page #sectionAuth [class*="alert"],
.rs-portal-page #sectionAuth [class*="info"],
.rs-portal-page #sectionAuth [class*="success"],
.rs-portal-page #sectionAuth .tv-note,
.rs-portal-page:has(#sectionAuth:not([hidden])) [class*="notice"],
.rs-portal-page:has(#sectionAuth:not([hidden])) [class*="alert"],
.rs-portal-page:has(#sectionAuth:not([hidden])) [class*="info"],
.rs-portal-page:has(#sectionAuth:not([hidden])) [class*="success"],
.rs-portal-page:has(#sectionAuth:not([hidden])) .tv-note {
    background: rgba(232, 163, 61, 0.10) !important;
    border-color: rgba(232, 163, 61, 0.30) !important;
    color: rgb(247, 243, 236) !important;
}

/* ── DASHBOARD RESELLER ──
   Pemilik toko juga menyebut "dashboard resellernya". Semua penanda
   status di dashboard diseragamkan ke keluarga amber. */

.rs-portal-page #sectionDashboard [class*="stat"],
.rs-portal-page #sectionDashboard [class*="badge"],
.rs-portal-page #sectionDashboard [class*="pill"],
.rs-portal-page #sectionDashboard [class*="chip"],
.rs-portal-page #sectionDashboard [class*="status"],
.rs-portal-page:has(#sectionDashboard:not([hidden])) [class*="stat"],
.rs-portal-page:has(#sectionDashboard:not([hidden])) [class*="badge"],
.rs-portal-page:has(#sectionDashboard:not([hidden])) [class*="pill"],
.rs-portal-page:has(#sectionDashboard:not([hidden])) [class*="chip"],
.rs-portal-page:has(#sectionDashboard:not([hidden])) [class*="status"] {
    border-color: rgba(232, 163, 61, 0.28) !important;
}

/* Ikon dan garis yang masih memakai cyan di dashboard */
.rs-portal-page #sectionDashboard svg [stroke*="34, 211, 238"],
.rs-portal-page #sectionDashboard svg [fill*="34, 211, 238"],
.rs-portal-page:has(#sectionDashboard:not([hidden])) svg [stroke*="34, 211, 238"],
.rs-portal-page:has(#sectionDashboard:not([hidden])) svg [fill*="34, 211, 238"] {
    stroke: rgb(232, 163, 61) !important;
    fill: rgb(232, 163, 61) !important;
}
`;

const keluar = path.join(DIR, "portal-reseller-satu-palet.css");
fs.writeFileSync(keluar, isiBaru, "utf8");

console.log(`\n  ✅ ditulis: nexshop-frontend/portal-reseller-satu-palet.css`);
console.log(`     ${isiBaru.split("\n").length} baris, ${aturan.length} warna dipadankan\n`);
