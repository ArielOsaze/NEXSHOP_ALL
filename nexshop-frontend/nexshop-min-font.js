/**
 * Penjaga ukuran teks minimum untuk halaman publik.
 *
 * Masalah: banyak label kecil di situs (badge promo, meta ticker, label
 * footer) memakai ukuran 8–11px dari berbagai lembar gaya lama. Terlalu
 * kecil untuk dibaca dan gagal ambang aksesibilitas.
 *
 * Solusi: satu skrip yang menaikkan ukuran teks yang terlalu kecil menjadi
 * minimal 11.5px, lalu memantau perubahan DOM (konten dinamis seperti berita
 * dan promo) dengan debounce. Hanya ukuran huruf yang disentuh.
 */
(function () {
    "use strict";

    var MIN = 11.5;
    var JEDA = 120;
    var timer = null;

    function periksaAkar(akar, sudah) {
        var jalan = document.createTreeWalker(akar, NodeFilter.SHOW_TEXT);
        var node;
        while ((node = jalan.nextNode())) {
            var teks = (node.textContent || "").trim();
            if (!teks) continue;
            var el = node.parentElement;
            if (!el || sudah.has(el)) continue;
            sudah.add(el);

            var c = getComputedStyle(el);
            if (c.display === "none" || c.visibility === "hidden") continue;
            // Elemen dengan content-visibility:auto baru punya kotak saat
            // mendekati layar; cukup lewati yang benar-benar tanpa kotak.
            if (!el.getClientRects().length) continue;

            var ukuran = parseFloat(c.fontSize) || 0;
            if (ukuran && ukuran < MIN) {
                el.style.setProperty("font-size", MIN + "px", "important");
            }
        }

        // Widget pihak ketiga kadang memakai shadow DOM.
        var semua = akar.querySelectorAll ? akar.querySelectorAll("*") : [];
        for (var i = 0; i < semua.length; i++) {
            if (semua[i].shadowRoot) periksaAkar(semua[i].shadowRoot, sudah);
        }
    }

    function periksa() {
        periksaAkar(document.body, new Set());
    }

    function jadwalkan() {
        clearTimeout(timer);
        timer = setTimeout(periksa, JEDA);
    }

    function mulai() {
        periksa();
        [400, 1200, 2500, 4000, 6000, 9000].forEach(function (ms) { setTimeout(periksa, ms); });

        // Widget yang muncul belakangan (chat, promo, banner) ikut dijaga.
        var ulang = setInterval(periksa, 3000);
        setTimeout(function () { clearInterval(ulang); }, 30000);
        if (window.MutationObserver) {
            new MutationObserver(jadwalkan).observe(document.body, { childList: true, subtree: true });
        }

        // Konten yang muncul saat digulir (kartu di bawah layar).
        window.addEventListener("scroll", jadwalkan, { passive: true });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", mulai);
    } else {
        mulai();
    }
})();
