/**
 * berita-indeks.js
 * Indeks berita NexShop News — daftar SELURUH artikel, disusun per bulan.
 *
 * KENAPA ADA
 *   Portal berita sungguhan punya halaman indeks/arsip: pembaca bisa
 *   menelusuri semua yang pernah diterbitkan, dan mesin pencari punya satu
 *   halaman yang menautkan seluruh artikel. Sebelumnya berita hanya bisa
 *   ditelusuri lewat halaman utama yang menampilkan 18 artikel sekali muat.
 *
 * CARA KERJA
 *   1. Ambil seluruh artikel dari /api/news/articles (dipenggal 100 per
 *      permintaan sampai habis)
 *   2. Kelompokkan per bulan terbit
 *   3. Saring per kategori kalau pembaca memilih kategori
 *   4. Tautan judul memakai URL rapi /berita/<slug>
 */

(function () {
    "use strict";

    var PAGE = 100;          // jumlah artikel per permintaan
    var MAKS_HALAMAN = 40;   // pengaman supaya tidak memutar tanpa henti

    var h = window.location.hostname;
    var API_BASE = (h === "localhost" || h === "127.0.0.1")
        ? "/api"
        : "/api";

    var semua = [];
    var kategoriTerpilih = new URLSearchParams(window.location.search).get("kategori") || "";
    var kategoriDaftar = [];

    function el(id) { return document.getElementById(id); }

    function esc(s) {
        return String(s === null || s === undefined ? "" : s)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    var NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

    function tanggalRingkas(iso) {
        if (!iso) return "";
        try {
            var d = new Date(iso);
            return d.getDate() + " " + NAMA_BULAN[d.getMonth()] + " " + d.getFullYear();
        } catch (_) { return ""; }
    }

    function kunciBulan(iso) {
        var d = new Date(iso);
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    }

    function judulBulan(kunci) {
        var bagian = kunci.split("-");
        return NAMA_BULAN[Number(bagian[1]) - 1] + " " + bagian[0];
    }

    /* ── Ambil seluruh berita ── */
    function ambilSemua() {
        var hasil = [];
        var halaman = 1;

        function lanjut() {
            if (halaman > MAKS_HALAMAN) return Promise.resolve(hasil);
            return fetch(API_BASE + "/news/articles?page=" + halaman + "&limit=" + PAGE, {
                headers: { Accept: "application/json" }
            })
                .then(function (r) { return r.json(); })
                .then(function (j) {
                    var data = (j && j.data) || [];
                    hasil = hasil.concat(data);
                    var meta = (j && j.meta) || {};
                    var totalHalaman = Number(meta.total_pages) || 1;
                    if (halaman >= totalHalaman || !data.length) return hasil;
                    halaman += 1;
                    return lanjut();
                });
        }
        return lanjut();
    }

    /* ── Render ── */
    function render() {
        var daftar = kategoriTerpilih
            ? semua.filter(function (a) { return a.category === kategoriTerpilih; })
            : semua;

        if (el("idxHitung")) {
            el("idxHitung").textContent = daftar.length + " berita"
                + (kategoriTerpilih ? " · kategori " + kategoriTerpilih : "")
                + " dari " + semua.length + " berita yang sudah terbit";
        }

        var wadah = el("idxDaftar");
        if (!wadah) return;

        if (!daftar.length) {
            wadah.innerHTML = '<p class="idx-kosong">Belum ada berita untuk pilihan ini.</p>';
            return;
        }

        // Kelompokkan per bulan
        var kelompok = {};
        daftar.forEach(function (a) {
            var k = kunciBulan(a.published_at || a.created_at);
            if (!kelompok[k]) kelompok[k] = [];
            kelompok[k].push(a);
        });

        var bulan = Object.keys(kelompok).sort().reverse();
        wadah.innerHTML = bulan.map(function (k) {
            var isi = kelompok[k].sort(function (a, b) {
                return new Date(b.published_at || b.created_at) - new Date(a.published_at || a.created_at);
            });
            return '<section class="idx-bulan">'
                + '<h2 class="idx-bulan__judul">' + esc(judulBulan(k))
                    + '<span class="idx-bulan__jumlah">' + isi.length + '</span></h2>'
                + '<ul class="idx-senarai">'
                + isi.map(function (a) {
                    var tautan = "/berita/" + encodeURIComponent(a.slug || "");
                    return '<li class="idx-item">'
                        + '<span class="idx-item__tanggal">' + esc(tanggalRingkas(a.published_at || a.created_at)) + '</span>'
                        + '<a class="idx-item__judul" href="' + esc(tautan) + '">' + esc(a.title) + '</a>'
                        + '<span class="idx-item__kategori">' + esc(a.category || "") + "</span>"
                        + "</li>";
                }).join("")
                + "</ul></section>";
        }).join("");
    }

    function renderFilter() {
        var wadah = el("idxFilter");
        if (!wadah) return;
        var tombol = [{ label: "Semua", value: "" }].concat(
            kategoriDaftar.map(function (k) { return { label: k, value: k }; })
        );
        wadah.innerHTML = tombol.map(function (t) {
            var aktif = kategoriTerpilih === t.value;
            return '<button type="button" class="cat-btn' + (aktif ? " active" : "") + '"'
                + ' data-idx-cat="' + esc(t.value) + '" aria-pressed="' + (aktif ? "true" : "false") + '">'
                + esc(t.label) + "</button>";
        }).join("");

        wadah.querySelectorAll("[data-idx-cat]").forEach(function (b) {
            b.addEventListener("click", function () {
                kategoriTerpilih = b.getAttribute("data-idx-cat") || "";
                var url = new URL(window.location.href);
                if (kategoriTerpilih) url.searchParams.set("kategori", kategoriTerpilih);
                else url.searchParams.delete("kategori");
                window.history.replaceState(null, "", url);
                renderFilter();
                render();
            });
        });
    }

    function muat() {
        ambilSemua()
            .then(function (data) {
                semua = data;
                var set = {};
                semua.forEach(function (a) { if (a.category) set[a.category] = true; });
                kategoriDaftar = Object.keys(set).sort();
                if (kategoriTerpilih && !kategoriDaftar.includes(kategoriTerpilih)) kategoriTerpilih = "";
                renderFilter();
                render();
            })
            .catch(function () {
                if (el("idxMuat")) {
                    el("idxMuat").innerHTML = '<span class="idx-galat">Gagal memuat indeks. Coba muat ulang halaman.</span>';
                }
            });
    }

    document.addEventListener("DOMContentLoaded", function () {
        var t = el("idxToday");
        if (t) {
            t.textContent = new Date().toLocaleDateString("id-ID", {
                weekday: "long", day: "numeric", month: "long", year: "numeric"
            });
        }
        muat();
    });
})();
