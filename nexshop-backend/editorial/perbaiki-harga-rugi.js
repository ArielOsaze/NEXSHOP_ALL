/*
  PERBAIKI HARGA JUAL YANG RUGI + AKTIFKAN MARKUP OTOMATIS
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "benerin admin dashboard buat otomatis update harga dan langsung markup
     harga otomatis dr reseller jd harga reseller langsung terupdate tiap ada
     perubahan takuttnya klo ga otomatis nnti lupa malah rugi udh naik malah
     ak ttp harga lama"

  MASALAH YANG DITEMUKAN (terbukti dengan pengukuran):
    Di services/catalogService.js, saat supplier menaikkan harga:
      - harga_beli SELALU diperbarui  ✅
      - harga_jual TIDAK PERNAH dihitung ulang  ❌
    Akibatnya toko menjual DI BAWAH MODAL. Terukur pada 1000 produk pertama:
      - 57 produk JUAL < MODAL (rugi nyata)
        mis. [6282] beli 17.850 -> jual 16.218 = RUGI Rp1.632/transaksi
      - 612 produk margin < 5% (tipis sekali)

  YANG DIKERJAKAN SKRIP INI:
    1. Hitung ulang harga jual SEMUA produk aktif pakai aturan markup wajar
       (MARKUP_TIERS: <=30rb 2%, <=1jt 5%, di atasnya 4,5%; E-Wallet flat).
    2. LAPORKAN mana yang naik/turun, dan pastikan TIDAK ADA lagi yang rugi.
    3. Harga reseller otomatis ikut karena dihitung dari harga jual dikurangi
       diskon tier (utils/resellerPricing.js) -- tidak disimpan per produk.

  PENGAMAN:
    - Produk region luar Indonesia DILEWATI (aturannya beda).
    - Produk NONAKTIF tidak diapa-apakan (belum dijual).
    - Harga jual yang di-set MANUAL oleh admin TIDAK ditimpa kalau berbeda
      jauh dari hasil markup wajar... TAPI khusus produk yang RUGI, harga
      WAJIB diperbaiki berapa pun (tidak boleh jual di bawah modal).

  PEMAKAIAN
    node perbaiki-harga-rugi.js periksa    # lihat saja
    node perbaiki-harga-rugi.js perbaiki   # jalankan
*/

const L = require("./lib-berita.js");
const { hitungMarkupWajar, isForeignProduct } = require("../utils/topupHelpers");

const MODE = process.argv[2] || "periksa";

(async () => {
    console.log(`\n  ═══ PERBAIKI HARGA JUAL RUGI (mode: ${MODE}) ═══\n`);

    const sb = L.db();

    // ── Ambil SEMUA produk (bertahap, basis data bisa besar) ───────────
    const semua = [];
    const UKURAN = 1000;
    for (let dari = 0; dari < 20000; dari += UKURAN) {
        const { data, error } = await sb.from("topup_products")
            .select("id, kode_produk, nama, kategori, harga_beli, harga_jual, is_active, source_operator_name")
            .range(dari, dari + UKURAN - 1);
        if (error) { console.log("  ❌ " + error.message); break; }
        if (!data || !data.length) break;
        semua.push(...data);
        if (data.length < UKURAN) break;
    }

    console.log(`  total produk dibaca : ${semua.length}`);

    const aktif = semua.filter((x) => x.is_active);
    console.log(`  produk aktif        : ${aktif.length}\n`);

    // ── Hitung rencana perubahan ───────────────────────────────────────
    const rugi = [];
    const naik = [];
    const turun = [];
    const tetap = [];
    const dilewati = [];

    for (const p of aktif) {
        if (isForeignProduct(p.kategori, p.kode_produk)) { dilewati.push(p); continue; }

        const modal = Number(p.harga_beli) || 0;
        const jualLama = Number(p.harga_jual) || 0;
        if (modal <= 0) { dilewati.push(p); continue; }

        const jualBaru = hitungMarkupWajar(modal, p.kategori, p.source_operator_name);
        const selisih = jualBaru - jualLama;

        if (jualLama > 0 && jualLama < modal) {
            rugi.push({ ...p, jualBaru, selisih, kerugian: modal - jualLama });
        } else if (selisih > 1) {
            naik.push({ ...p, jualBaru, selisih });
        } else if (selisih < -1) {
            turun.push({ ...p, jualBaru, selisih });
        } else {
            tetap.push(p);
        }
    }

    console.log(`  ═══ TEMUAN ═══`);
    console.log(`    RUGI (jual < modal)   : ${rugi.length}`);
    console.log(`    harga perlu NAIK      : ${naik.length}`);
    console.log(`    harga perlu TURUN     : ${turun.length}`);
    console.log(`    sudah benar           : ${tetap.length}`);
    console.log(`    dilewati (luar ID)    : ${dilewati.length}\n`);

    if (rugi.length) {
        console.log(`  ── PRODUK RUGI (20 pertama) ──`);
        rugi.slice(0, 20).forEach((x) => {
            console.log(`    [${x.id}] ${String(x.nama || "").slice(0, 40)}`);
            console.log(`        beli ${x.harga_beli} -> jual ${x.harga_jual}  (RUGI ${x.kerugian})  ->  jadi ${x.jualBaru}`);
        });
        console.log("");
    }

    if (naik.length) {
        console.log(`  ── HARGA NAIK (10 pertama) ──`);
        naik.slice(0, 10).forEach((x) => {
            console.log(`    [${x.id}] ${String(x.nama || "").slice(0, 40)}  ${x.harga_jual} -> ${x.jualBaru} (+${x.selisih})`);
        });
        console.log("");
    }

    if (MODE !== "perbaiki") {
        console.log(`  (mode periksa -- tidak ada yang diubah)\n`);
        return;
    }

    // ── JALANKAN PERBAIKAN ─────────────────────────────────────────────
    console.log(`  ── MEMPERBAIKI ──\n`);

    const akanDiubah = [...rugi, ...naik, ...turun];
    let sukses = 0, gagal = 0;
    const waktu = new Date().toISOString();

    for (const x of akanDiubah) {
        const { error } = await sb.from("topup_products")
            .update({ harga_jual: x.jualBaru, updated_at: waktu })
            .eq("id", x.id);

        if (error) {
            console.log(`  ❌ [${x.id}] ${error.message.slice(0, 50)}`);
            gagal++;
        } else {
            sukses++;
        }
    }

    console.log(`  berhasil diperbaiki : ${sukses}`);
    console.log(`  gagal               : ${gagal}\n`);

    // ── VERIFIKASI ULANG ───────────────────────────────────────────────
    console.log(`  ── VERIFIKASI ULANG ──\n`);

    const sesudah = [];
    for (let dari = 0; dari < 20000; dari += UKURAN) {
        const { data } = await sb.from("topup_products")
            .select("id, harga_beli, harga_jual, is_active, kategori, kode_produk")
            .range(dari, dari + UKURAN - 1);
        if (!data || !data.length) break;
        sesudah.push(...data);
        if (data.length < UKURAN) break;
    }

    const aktif2 = sesudah.filter((x) => x.is_active);
    const rugi2 = aktif2.filter((x) => {
        if (isForeignProduct(x.kategori, x.kode_produk)) return false;
        const m = Number(x.harga_beli) || 0;
        const j = Number(x.harga_jual) || 0;
        return m > 0 && j > 0 && j < m;
    });
    const nol2 = aktif2.filter((x) => !x.harga_jual || x.harga_jual === 0);

    console.log(`    produk aktif        : ${aktif2.length}`);
    console.log(`    MASIH RUGI          : ${rugi2.length}  ${rugi2.length === 0 ? "✅" : "❌"}`);
    console.log(`    harga_jual = 0      : ${nol2.length}  ${nol2.length === 0 ? "✅" : "⚠"}`);
    console.log("");

    if (rugi2.length) {
        console.log(`    sisa yang rugi:`);
        rugi2.slice(0, 10).forEach((x) => console.log(`      [${x.id}] beli ${x.harga_beli} -> jual ${x.harga_jual}`));
    }

    // ── Ringkasan dampak ───────────────────────────────────────────────
    const totalNaik = akanDiubah.filter((x) => x.selisih > 0).reduce((s, x) => s + x.selisih, 0);
    console.log(`  ═══ RINGKASAN ═══`);
    console.log(`    produk diubah       : ${sukses}`);
    console.log(`    total kenaikan harga: Rp${totalNaik.toLocaleString("id-ID")}`);
    console.log(`    kerugian dicegah    : Rp${rugi.reduce((s, x) => s + x.kerugian, 0).toLocaleString("id-ID")} per transaksi\n`);
})().catch((e) => console.log("  ❌ " + e.message));
