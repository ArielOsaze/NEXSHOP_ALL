/**
 * redaksi.js
 * Halaman Redaksi & Pedoman Pemberitaan NexShop News.
 *
 * KENAPA ADA
 *   Portal berita sungguhan selalu membuka siapa redaksinya dan apa pedoman
 *   pemberitaannya. Selain untuk kepercayaan pembaca, halaman seperti ini
 *   juga yang diperiksa calon pemasang iklan sebelum bekerja sama.
 *
 * YANG DIKERJAKAN SKRIP INI
 *   1. Menuliskan tanggal hari ini di bar atas
 *   2. Menambahkan kontak WhatsApp toko (diambil dari /api/news/media-kit
 *      supaya nomornya selalu sama dengan yang dipakai halaman pasang iklan)
 *   3. Menuliskan waktu pembaruan halaman
 */

(function () {
    "use strict";

    var h = window.location.hostname;
    var API_BASE = (h === "localhost" || h === "127.0.0.1")
        ? "http://localhost:3000/api"
        : "/api";

    function el(id) { return document.getElementById(id); }

    function esc(s) {
        return String(s === null || s === undefined ? "" : s)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    document.addEventListener("DOMContentLoaded", function () {
        var t = el("rdkToday");
        if (t) {
            t.textContent = new Date().toLocaleDateString("id-ID", {
                weekday: "long", day: "numeric", month: "long", year: "numeric"
            });
        }

        var d = el("rdkDiperbarui");
        if (d) {
            d.textContent = new Date().toLocaleDateString("id-ID", {
                day: "numeric", month: "long", year: "numeric"
            });
        }

        /* Kontak toko diambil dari media kit. Kalau gagal, bagian kontak tetap
           berguna karena tiga tautan di atas sudah ada di markup. */
        fetch(API_BASE + "/news/media-kit", { headers: { Accept: "application/json" } })
            .then(function (r) { return r.json(); })
            .then(function (j) {
                var data = (j && j.data) || {};
                var daftar = el("rdkKontak");
                var bagian = [];

                if (data.kontakWa) {
                    bagian.push('<li><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> WhatsApp redaksi: '
                        + '<a href="https://wa.me/' + esc(data.kontakWa) + '" target="_blank" rel="noopener">'
                        + esc("+" + data.kontakWa) + "</a></li>");
                }
                if (data.kontakEmail) {
                    bagian.push('<li><i class="fa-regular fa-envelope" aria-hidden="true"></i> Email: '
                        + '<a href="mailto:' + esc(data.kontakEmail) + '">' + esc(data.kontakEmail) + "</a></li>");
                }
                if (daftar && bagian.length) {
                    daftar.insertAdjacentHTML("afterbegin", bagian.join(""));
                }

                var catatan = el("rdkCatatan");
                if (catatan && data.totalArtikel) {
                    catatan.textContent = "Saat ini ada " + Number(data.totalArtikel).toLocaleString("id-ID")
                        + " berita yang sudah diterbitkan di NexShop News.";
                }
            })
            .catch(function () { /* halaman tetap utuh tanpa kontak tambahan */ });
    });
})();
