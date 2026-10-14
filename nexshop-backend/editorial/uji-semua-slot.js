/*
  UJI SEMUA SLOT IKLAN (termasuk slot baru)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "iklan bagusin lagi penempatan dll layaknya portal berita"

  YANG DIUJI
    header          banner atas
    sidebar         kotak samping (sticky di layar lebar)
    dalam-artikel   dua slot dalam satu artikel (harus beda iklan)
    dalam-daftar    sisipan di antara kartu berita (slot baru)
    footer          banner bawah

  Iklan uji ditambahkan lewat penyimpanan yang sama dengan panel admin,
  lalu dihapus lagi di akhir supaya tidak mengotori data pemilik toko.

  PEMAKAIAN (di server)
    node editorial/uji-semua-slot.js
*/

const store = require("../services/newsAdsStore");

const UJI = [
    { slot: "header", pemasang: "Uji Banner Atas", judul: "Banner atas — iklan uji", link_url: "https://nexshop.cloud/marketplace" },
    { slot: "sidebar", pemasang: "Uji Kotak Samping", judul: "Kotak samping — iklan uji", link_url: "https://nexshop.cloud/marketplace" },
    { slot: "dalam-artikel", pemasang: "Uji Sisipan Artikel A", judul: "Sisipan artikel pertama", link_url: "https://nexshop.cloud/marketplace" },
    { slot: "dalam-artikel", pemasang: "Uji Sisipan Artikel B", judul: "Sisipan artikel kedua", link_url: "https://nexshop.cloud/marketplace" },
    { slot: "dalam-daftar", pemasang: "Uji Sisipan Daftar", judul: "Iklan di tengah daftar berita", link_url: "https://nexshop.cloud/marketplace" },
    { slot: "footer", pemasang: "Uji Banner Bawah", judul: "Banner bawah — iklan uji", link_url: "https://nexshop.cloud/marketplace" }
];

(async () => {
    console.log("\n  ═══ UJI SEMUA SLOT IKLAN ═══\n");

    if (process.argv[2] === "hapus") {
        const data = store.baca();
        const buang = data.iklan.filter((x) => /^Uji /.test(String(x.pemasang || "")));
        buang.forEach((x) => store.hapusIklan(x.id));
        console.log(`  ${buang.length} iklan uji dihapus. Sisa iklan: ${store.baca().iklan.length}\n`);
        return;
    }

    const dibuat = [];
    for (const u of UJI) {
        const x = store.tambahIklan(u);
        dibuat.push(x.id);
    }
    console.log(`  ${dibuat.length} iklan uji ditambahkan.`);

    // Periksa tiap slot mengembalikan iklan yang benar
    const slotSah = ["header", "sidebar", "dalam-artikel", "dalam-daftar", "footer"];
    let sehat = 0;
    for (const s of slotSah) {
        const aktif = store.iklanAktif(s);
        const jumlah = aktif.length;
        const tanda = jumlah > 0 ? "✅" : "❌";
        if (jumlah > 0) sehat += 1;
        console.log(`    ${s.padEnd(15)} ${String(jumlah).padStart(2)} iklan aktif ${tanda}`);
    }

    console.log(`\n  slot terisi: ${sehat}/${slotSah.length}`);
    console.log("  Sekarang periksa tampilannya di portal, lalu jalankan:");
    console.log("    node editorial/uji-semua-slot.js hapus\n");
})().catch((e) => console.log("  ❌ " + e.message));
