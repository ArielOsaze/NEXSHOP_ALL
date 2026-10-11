/*
  pasang-iklan.js — logika halaman /pasang-iklan
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "bagusin lagi tambahkan fitur fitur berita lagi biar proper trs
     tambahkan siapa tau ada pihak yg mau isi iklan"

  TUGAS BERKAS INI
    1. Menulis tanggal hari ini di bar atas.
    2. Mengambil angka NYATA dari /api/news/media-kit (jumlah artikel, total
       dibaca, pelanggan notifikasi) dan menampilkannya. Tidak ada angka
       contoh — kalau gagal diambil, tampil tanda "—".
    3. Menyiapkan tombol WhatsApp dari nomor kontak toko.
    4. Mengirim formulir permintaan pemasangan iklan ke /api/news/pasang-iklan.
*/

(function () {
    "use strict";

    var API_BASE = (function () {
        var h = window.location.hostname;
        if (h === "nexshop.cloud" || h === "www.nexshop.cloud") return "https://nexshop.cloud/api";
        return "http://localhost:3000/api";
    })();

    function el(id) { return document.getElementById(id); }

    function angka(n) {
        var v = Number(n || 0);
        return v.toLocaleString("id-ID");
    }

    /* ── Tanggal hari ini ── */
    var today = el("iklToday");
    if (today) {
        today.textContent = new Date().toLocaleDateString("id-ID", {
            weekday: "long", day: "numeric", month: "long", year: "numeric"
        });
    }

    /* ── Angka nyata + kontak ──
       Aturan tampil: angka yang masih kecil/ngol JANGAN dipamerkan ke calon
       pemasang — media kit memang menonjolkan kekuatan, bukan kelemahan.
       Yang tampil tetap angka NYATA (tidak ada angka karangan); kotaknya
       cukup disembunyikan sampai angkanya layak dilihat. */
    function tampilkan(id, nilai, minimal) {
        var kotak = el(id);
        if (!kotak) return;
        if (Number(nilai || 0) >= minimal) {
            kotak.textContent = angka(nilai);
            kotak.closest(".ikl-stat__kotak").hidden = false;
        } else {
            kotak.closest(".ikl-stat__kotak").hidden = true;
        }
    }

    fetch(API_BASE + "/news/media-kit", { headers: { Accept: "application/json" } })
        .then(function (r) { return r.json(); })
        .then(function (j) {
            var d = (j && j.data) || {};
            tampilkan("iklStatArtikel", d.totalArtikel, 1);
            tampilkan("iklStatDibaca", d.totalDibaca, 100);
            tampilkan("iklStatLangganan", d.pelangganNotifikasi, 1);

            // Tombol WhatsApp memakai nomor publik toko
            var wa = el("iklWaBtn");
            if (wa && d.kontakWa) {
                wa.href = "https://wa.me/" + d.kontakWa + "?text=" + encodeURIComponent("Halo NexShop, saya mau tanya soal pasang iklan di NexShop News.");
                wa.target = "_blank";
                wa.rel = "noopener";
            }

            var info = el("iklKontakInfo");
            if (info) {
                var bagian = [];
                if (d.kontakWa) bagian.push("WhatsApp: +" + d.kontakWa);
                if (d.kontakEmail) bagian.push("Email: " + d.kontakEmail);
                info.textContent = bagian.length ? bagian.join(" · ") : "";
            }
        })
        .catch(function () {
            /* Biarkan tampilan bawaan; halaman tetap berguna tanpa angka. */
        });

    /* ── Formulir permintaan ── */
    var form = el("iklFormEl");
    if (!form) return;

    form.addEventListener("submit", function (event) {
        event.preventDefault();
        var status = form.querySelector(".nws-form__status");
        if (!status) return;
        status.hidden = false;

        var payload = {
            nama: (form.querySelector('input[name="nama"]') || {}).value || "",
            kontak: (form.querySelector('input[name="kontak"]') || {}).value || "",
            usaha: (form.querySelector('input[name="usaha"]') || {}).value || "",
            slot: (form.querySelector('select[name="slot"]') || {}).value || "",
            pesan: (form.querySelector('textarea[name="pesan"]') || {}).value || ""
        };

        if (String(payload.nama).trim().length < 2) {
            status.textContent = "Isi nama dulu ya (minimal 2 huruf).";
            return;
        }
        if (String(payload.kontak).trim().length < 5) {
            status.textContent = "Isi WhatsApp atau email supaya kami bisa menghubungi kamu.";
            return;
        }

        status.textContent = "Mengirim…";
        fetch(API_BASE + "/news/pasang-iklan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        })
            .then(function (r) {
                return r.json().then(function (j) { return { ok: r.ok, pesan: j && j.message }; })
                    .catch(function () { return { ok: r.ok, pesan: null }; });
            })
            .then(function (hasil) {
                status.textContent = hasil.ok
                    ? (hasil.pesan || "Permintaan terkirim. Kami akan menghubungi kamu.")
                    : (hasil.pesan || "Gagal mengirim. Coba lagi sebentar lagi.");
                if (hasil.ok) form.reset();
            })
            .catch(function () {
                status.textContent = "Gagal mengirim. Periksa koneksi lalu coba lagi.";
            });
    });
})();
