/*
  TAMBAH ATURAN NGINX: URL KATEGORI, INDEKS, REDAKSI
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambahin fitur fitur lain yg layaknya berita yg bagus"

  ATURAN YANG DISISIPKAN
    1. /berita/kategori/<nama>  -> halaman kategori (dilayani berita.html,
       penyaringan di peramban). WAJIB di atas aturan artikel karena nginx
       memakai kecocokan regex yang PERTAMA ditemukan.
    2. /berita/kategori         -> dialihkan ke /berita
    3. /berita/indeks           -> halaman indeks (berita-indeks.html)
    4. /redaksi dan /redaksi.html -> halaman redaksi

  KEAMANAN
    Berkas nginx di server TIDAK PERNAH ditimpa utuh (aturan lama dari
    insiden sebelumnya). Penyuntingan menyisipkan blok, membuat cadangan,
    menguji dengan nginx -t, dan mengembalikan berkas kalau uji gagal.

  PEMAKAIAN (di server)
    node /tmp/tambah-nginx-berita.js
*/

const fs = require("fs");
const { execSync } = require("child_process");

const BERKAS = "/etc/nginx/sites-available/nexshop";
const CADANGAN = BERKAS + ".bak-berita-" + Date.now();

// Titik sisip: tepat sebelum aturan artikel (regex) yang sudah ada
const TANDA_ARTIKEL = [
    "    # Clean URL untuk artikel berita (SSR)",
    "    location ~ ^/berita/([^/]+)$ {"
].join("\n");

const SISIPAN_KATEGORI = [
    "    # Halaman kategori berita — URL rapi (/berita/kategori/esports).",
    "    # Penyaringan dilakukan di peramban oleh news-portal.js.",
    "    # WAJIB di atas aturan artikel: nginx memakai kecocokan regex PERTAMA.",
    "    location ~ ^/berita/kategori/([A-Za-z0-9\\-]+)$ {",
    "        expires -1;",
    "        rewrite ^ /berita.html break;",
    "    }",
    "    location = /berita/kategori {",
    "        return 301 /berita;",
    "    }",
    "",
    "    # Indeks berita: daftar SELURUH artikel, disusun per bulan.",
    "    location = /berita/indeks {",
    "        expires -1;",
    "        rewrite ^ /berita-indeks.html break;",
    "    }",
    "",
    ""
].join("\n");

// Titik sisip untuk halaman redaksi: setelah aturan pasang-iklan
const TANDA_PASANG = [
    "    location = /pasang-iklan {",
    "        expires -1;",
    "        rewrite ^ /pasang-iklan.html break;",
    "    }"
].join("\n");

const SISIPAN_REDAKSI = [
    "",
    "    # Halaman redaksi & pedoman pemberitaan",
    "    location = /redaksi {",
    "        expires -1;",
    "        rewrite ^ /redaksi.html break;",
    "    }",
    "    location = /redaksi.html {",
    "        return 301 /redaksi;",
    "    }"
].join("\n");

function jalankan(cmd) {
    return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

let asli = fs.readFileSync(BERKAS, "utf8");

if (asli.includes("location = /berita/indeks") && asli.includes("location = /redaksi {")) {
    console.log("  ⏭️  Semua aturan sudah ada — tidak ada yang diubah.");
    process.exit(0);
}

if (!asli.includes(TANDA_ARTIKEL)) {
    console.log("  ❌ Titik sisip aturan artikel tidak ditemukan — dibatalkan.");
    process.exit(1);
}
if (!asli.includes(TANDA_PASANG)) {
    console.log("  ❌ Titik sisip aturan pasang-iklan tidak ditemukan — dibatalkan.");
    process.exit(1);
}

fs.writeFileSync(CADANGAN, asli);
console.log("  💾 Cadangan: " + CADANGAN);

let baru = asli;

if (!baru.includes("location = /berita/indeks")) {
    baru = baru.replace(TANDA_ARTIKEL, SISIPAN_KATEGORI + TANDA_ARTIKEL);
    console.log("  ✏️  Aturan kategori + indeks disisipkan.");
}

if (!baru.includes("location = /redaksi {")) {
    baru = baru.replace(TANDA_PASANG, TANDA_PASANG + SISIPAN_REDAKSI);
    console.log("  ✏️  Aturan redaksi disisipkan.");
}

fs.writeFileSync(BERKAS, baru);

try {
    jalankan("nginx -t");
    console.log("  ✅ nginx -t lolos");
    jalankan("systemctl reload nginx");
    console.log("  🔄 nginx direload");
} catch (e) {
    console.log("  ❌ nginx -t GAGAL — mengembalikan konfigurasi semula");
    fs.writeFileSync(BERKAS, asli);
    try { jalankan("nginx -t"); console.log("  ↩️  Konfigurasi lama utuh kembali."); } catch (_) {}
    console.log(String(e.stderr || e.message).slice(0, 400));
    process.exit(1);
}
