/*
  UJI ALUR IKLAN DARI UJUNG KE UJUNG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambahkan siapa tau ada pihak yg mau isi iklan"

  YANG DIUJI
    1. Tambah iklan lewat penyimpanan (jalur yang sama dengan panel admin)
    2. Endpoint publik mengembalikan iklan yang sedang tayang
    3. Penghitung tayangan bertambah
    4. Endpoint klik mengalihkan ke tautan + menghitung klik
    5. Hapus iklan uji

  PEMAKAIAN (di server)
    node editorial/uji-alur-iklan.js
*/

const store = require("../services/newsAdsStore");

(async () => {
    console.log("\n  ═══ UJI ALUR IKLAN ═══\n");

    // 1. Tambah iklan uji
    const uji = store.tambahIklan({
        slot: "sidebar",
        pemasang: "Uji Internal NexShop",
        judul: "Iklan uji otomatis",
        teks: "Kalau kamu melihat ini, sistem iklan bekerja.",
        link_url: "https://nexshop.cloud/marketplace",
        gambar_url: ""
    });
    console.log(`  1. iklan dibuat      : ${uji.id} (slot ${uji.slot})`);

    // 2. Iklan aktif terbaca?
    const aktif = store.iklanAktif("sidebar");
    const ketemu = aktif.find((x) => x.id === uji.id);
    console.log(`  2. terbaca di slot   : ${ketemu ? "ya ✅" : "TIDAK ❌"} (total aktif: ${aktif.length})`);

    // 3. Hitung tayangan
    const sebelumTayang = ketemu ? ketemu.tayang : 0;
    store.catatTayang(uji.id, 3);
    const setelah = store.baca().iklan.find((x) => x.id === uji.id);
    console.log(`  3. tayangan          : ${sebelumTayang} -> ${setelah.tayang} ${setelah.tayang === sebelumTayang + 3 ? "✅" : "❌"}`);

    // 4. Hitung klik
    const tujuan = store.catatKlik(uji.id);
    const setelahKlik = store.baca().iklan.find((x) => x.id === uji.id);
    console.log(`  4. klik -> tujuan    : ${tujuan} (klik: ${setelahKlik.klik}) ${tujuan && setelahKlik.klik === 1 ? "✅" : "❌"}`);

    // 5. Iklan kedaluwarsa TIDAK boleh tayang
    const kedaluwarsa = store.tambahIklan({
        slot: "sidebar",
        pemasang: "Uji Kedaluwarsa",
        judul: "Sudah berakhir",
        link_url: "https://nexshop.cloud/",
        selesai: new Date(Date.now() - 86400000).toISOString()
    });
    const aktif2 = store.iklanAktif("sidebar");
    const bocor = aktif2.find((x) => x.id === kedaluwarsa.id);
    console.log(`  5. iklan berakhir    : ${bocor ? "MASIH TAYANG ❌" : "tidak tayang ✅"}`);

    // 6. Bersihkan
    const hapus1 = store.hapusIklan(uji.id);
    const hapus2 = store.hapusIklan(kedaluwarsa.id);
    console.log(`  6. dibersihkan       : ${hapus1 + hapus2} iklan dihapus`);
    console.log(`     sisa iklan di penyimpanan: ${store.baca().iklan.length}`);

    console.log("\n  ✅ selesai\n");
})().catch((e) => console.log("  ❌ " + e.message));
