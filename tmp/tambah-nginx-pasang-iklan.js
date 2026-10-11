/*
  TAMBAH ATURAN NGINX UNTUK /pasang-iklan (EDIT PRESISI, BUKAN TIMPA)
  ═══════════════════════════════════════════════════════════════════════

  KENAPA SKRIP INI
    Berkas nginx di server tidak boleh ditimpa utuh (sudah jadi aturan
    sejak lama — pernah ada insiden konfigurasi produksi tertimpa). Jadi
    penyuntingan dilakukan dengan MENYISIPKAN dua blok kecil:

      1. location = /pasang-iklan.html  -> alihkan ke /pasang-iklan
      2. location = /pasang-iklan       -> layani pasang-iklan.html

    Cadangan dibuat dulu, konfigurasi diuji dengan nginx -t, dan kalau
    GAGAL maka berkas dikembalikan seperti semula (tidak pernah
    meninggalkan nginx dalam keadaan rusak).

  PEMAKAIAN (di server)
    node tmp/tambah-nginx-pasang-iklan.js
*/

const fs = require("fs");
const { execSync } = require("child_process");

const BERKAS = "/etc/nginx/sites-available/nexshop";
const CADANGAN = BERKAS + ".bak-pasang-iklan-" + Date.now();

const TANDA1 = "    location = /legalitas.html { return 301 /legalitas; }";
const SISIPAN1 = "\n    location = /pasang-iklan.html { return 301 /pasang-iklan$is_args$args; }";

const TANDA2 = [
    "    location = /berita {",
    "        expires -1;",
    "        rewrite ^ /berita.html break;",
    "    }"
].join("\n");

const SISIPAN2 = [
    "",
    "    # Halaman pasang iklan (media kit untuk calon pengiklan)",
    "    location = /pasang-iklan {",
    "        expires -1;",
    "        rewrite ^ /pasang-iklan.html break;",
    "    }"
].join("\n");

function jalankan(cmd) {
    return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

let asli = fs.readFileSync(BERKAS, "utf8");

if (asli.includes("location = /pasang-iklan {")) {
    console.log("  ⏭️  Aturan /pasang-iklan sudah ada — tidak ada yang diubah.");
    process.exit(0);
}

if (!asli.includes(TANDA1)) {
    console.log("  ❌ Titik sisip 1 (legalitas.html) tidak ditemukan — dibatalkan demi keamanan.");
    process.exit(1);
}
if (!asli.includes(TANDA2)) {
    console.log("  ❌ Titik sisip 2 (blok /berita) tidak ditemukan — dibatalkan demi keamanan.");
    process.exit(1);
}

fs.writeFileSync(CADANGAN, asli);
console.log("  💾 Cadangan: " + CADANGAN);

let baru = asli.replace(TANDA1, TANDA1 + SISIPAN1);
baru = baru.replace(TANDA2, TANDA2 + SISIPAN2);
fs.writeFileSync(BERKAS, baru);
console.log("  ✏️  Dua blok disisipkan.");

try {
    jalankan("nginx -t");
    console.log("  ✅ nginx -t lolos");
    jalankan("systemctl reload nginx");
    console.log("  🔄 nginx direload — /pasang-iklan aktif");
} catch (e) {
    console.log("  ❌ nginx -t GAGAL — mengembalikan konfigurasi semula");
    fs.writeFileSync(BERKAS, asli);
    try { jalankan("nginx -t"); console.log("  ↩️  Konfigurasi lama utuh kembali."); } catch (_) {}
    console.log(String(e.stderr || e.message).slice(0, 400));
    process.exit(1);
}
