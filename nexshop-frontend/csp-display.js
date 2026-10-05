/**
 * csp-display.js — Pengganti `element.style.display` yang lolos CSP.
 *
 * ============================================================================
 * MASALAH YANG DIPERBAIKI
 * ============================================================================
 * Halaman portal memakai CSP `style-src-attr 'none'`, yang MEMBLOCK atribut
 * style inline sepenuhnya. JS halaman itu menampilkan/menyembunyikan elemen
 * dengan:
 *
 *     secDash.style.display = "flex";
 *
 * Penulisan seperti itu DIBLOKIR CSP tanpa pesan error yang terlihat. Jadi:
 *   - Dashboard tidak pernah muncul setelah login.
 *   - Panel lupa-password tidak bisa disembunyikan.
 *   - Notifikasi (toast) tidak pernah tampil.
 *   - Tombol ganti tampilan grid/tabel tidak bekerja.
 *
 * Ada 37 tempat di halaman itu yang memakai cara ini — semuanya diam-diam
 * tidak bekerja.
 *
 * ============================================================================
 * PENYELESAIAN
 * ============================================================================
 * Tampilkan/sembunyikan lewat ATRIBUT `hidden` + kelas, bukan lewat gaya
 * inline. Keduanya tidak dibatasi CSP.
 *
 * Cara pakai (menggantikan style.display):
 *
 *     prTampil(el, "flex");   // tampilkan sebagai flex
 *     prSembunyi(el);         // sembunyikan
 *     prTampil(el);           // tampilkan sebagai blok (bawaan)
 *
 * Fungsi ini juga MENGUNCI tampilan agar tidak bisa tertimpa aturan lain:
 * gaya sebenarnya diambil dari stylesheet (bukan inline), jadi CSP aman.
 *
 * ============================================================================
 * CATATAN UNTUK PENGGUNAAN BERIKUTNYA
 * ============================================================================
 * JANGAN pakai `el.style.display = ...` di halaman dengan CSP ini. Selalu
 * pakai prTampil/prSembunyi. Kalau butuh jenis tampilan selain blok/flex,
 * tambahkan kelasnya di CSS lalu panggil prTampilKelas(el, "nama-kelas").
 */
(function () {
    "use strict";

    // Nilai display yang didukung. Ditulis sebagai kelas CSS di
    // csp-display.css supaya tidak perlu gaya inline.
    var DIDUKUNG = ["block", "flex", "grid", "inline-flex", "inline-block", "none"];

    function bersihkan(el) {
        if (!el || !el.classList) return;
        DIDUKUNG.forEach(function (d) {
            el.classList.remove("pr-d-" + d);
        });
    }

    /**
     * Tampilkan elemen.
     * @param {Element|string} target elemen atau id-nya
     * @param {string} [display="block"] block | flex | grid | inline-flex | inline-block
     */
    function prTampil(target, display) {
        var el = typeof target === "string" ? document.getElementById(target) : target;
        if (!el) return null;
        var d = DIDUKUNG.indexOf(display) >= 0 ? display : "block";
        bersihkan(el);
        el.removeAttribute("hidden");
        if (d !== "block") el.classList.add("pr-d-" + d);
        // Tandai supaya CSS tahu elemen ini dikendalikan JS dan harus
        // mengabaikan aturan display bawaan.
        el.classList.add("pr-tampil");
        return el;
    }

    /**
     * Sembunyikan elemen.
     * @param {Element|string} target elemen atau id-nya
     */
    function prSembunyi(target) {
        var el = typeof target === "string" ? document.getElementById(target) : target;
        if (!el) return null;
        bersihkan(el);
        el.classList.remove("pr-tampil");
        el.setAttribute("hidden", "");
        return el;
    }

    /**
     * Tampilkan/sembunyikan sekaligus (menggantikan pola if/else).
     * @param {boolean} tampil
     */
    function prAtur(target, tampil, display) {
        return tampil ? prTampil(target, display) : prSembunyi(target);
    }

    /**
     * Tampilkan dengan kelas khusus (untuk tata letak yang lebih rumit).
     */
    function prTampilKelas(target, kelas) {
        var el = typeof target === "string" ? document.getElementById(target) : target;
        if (!el) return null;
        el.removeAttribute("hidden");
        if (kelas) el.classList.add(kelas);
        return el;
    }

    // Ekspor ke global supaya bisa dipanggil dari handler CSP maupun skrip lain.
    window.prTampil = prTampil;
    window.prSembunyi = prSembunyi;
    window.prAtur = prAtur;
    window.prTampilKelas = prTampilKelas;
})();
