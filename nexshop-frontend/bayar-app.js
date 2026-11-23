/* Halaman status pembayaran — bisa dibuka ulang kapan saja lewat ?order=<id> */
(function () {
  "use strict";
  var API = "/api";
  var el = function (id) { return document.getElementById(id); };
  var orderId = (new URLSearchParams(location.search).get("order") || "").trim();
  var timer = null;

  function rupiah(n) { return "Rp " + Number(n || 0).toLocaleString("id-ID"); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pesan(t, jenis) { var p = el("pesan"); p.textContent = t; p.className = "pesan on " + (jenis || "err"); }

  var STATUS = {
    pending: { label: "Menunggu pembayaran", kelas: "pending" },
    menunggu: { label: "Menunggu pembayaran", kelas: "pending" },
    diproses: { label: "Diproses", kelas: "ok" },
    processing: { label: "Diproses", kelas: "ok" },
    paid: { label: "Lunas", kelas: "ok" },
    sukses: { label: "Lunas", kelas: "ok" },
    success: { label: "Lunas", kelas: "ok" },
    completed: { label: "Selesai", kelas: "ok" },
    gagal: { label: "Gagal", kelas: "bad" },
    failed: { label: "Gagal", kelas: "bad" },
    expired: { label: "Kedaluwarsa", kelas: "bad" },
    cancelled: { label: "Dibatalkan", kelas: "bad" },
    refund: { label: "Dikembalikan", kelas: "bad" }
  };

  var kedaluwarsa = null, tick = null;

  function aturLangkah(kunci) {
    var langkah = document.querySelectorAll(".step");
    if (!langkah.length) return;
    var tahap = 0;
    if (kunci === "processing" || kunci === "diproses") tahap = 2;
    else if (["paid", "sukses", "success", "completed"].indexOf(kunci) !== -1) tahap = 3;
    langkah.forEach(function (n, i) {
      n.className = "step" + (i < tahap ? " done" : i === tahap ? " on" : "");
    });
  }

  function mulaiHitung(d) {
    if (tick) clearInterval(tick);
    if (!d.created_at || !d.qr_content) return;
    kedaluwarsa = new Date(d.created_at).getTime() + 30 * 60 * 1000;
    var elWaktu = el("qrExpired");
    function gambar() {
      var sisa = kedaluwarsa - Date.now();
      if (sisa <= 0) { elWaktu.textContent = "QR sudah melewati 30 menit — buat pesanan baru bila belum dibayar."; clearInterval(tick); return; }
      var m = Math.floor(sisa / 60000), det = Math.floor((sisa % 60000) / 1000);
      elWaktu.textContent = "Berlaku " + m + ":" + String(det).padStart(2, "0");
    }
    gambar();
    tick = setInterval(gambar, 1000);
  }

  function render(d) {
    var kunci = String(d.status || "").toLowerCase();
    var s = STATUS[kunci] || { label: d.status || "Tidak diketahui", kelas: "pending" };

    el("orderId").textContent = d.id;
    el("badge").textContent = s.label;
    el("badge").className = "badge " + s.kelas;
    el("rProduk").textContent = d.nama_produk || "—";
    el("rTujuan").textContent = d.target_kind === "recipient_phone" ? "Voucher game" : (d.tujuan || "—");
    el("nominal").textContent = rupiah(d.harga);
    aturLangkah(kunci);

    if (d.created_at) {
      var tgl = new Date(d.created_at);
      el("rDibuat").textContent = isNaN(tgl) ? d.created_at : tgl.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
    }

    if (d.qr_content) {
      el("qrImg").src = "https://api.qrserver.com/v1/create-qr-code/?size=248x248&data=" + encodeURIComponent(d.qr_content);
      el("qrBox").hidden = false;
      el("sub").textContent = "Pindai QRIS di bawah, lalu bayar tepat sesuai nominal.";
    } else {
      el("qrBox").hidden = true;
      if (kunci === "pending" || kunci === "menunggu") {
        el("sub").textContent = "Pesanan ini tidak memakai QRIS dinamis. Cek status berkala di halaman ini.";
      } else {
        el("sub").textContent = "Pembayaran sudah tidak menunggu.";
      }
    }

    if (s.kelas === "ok") {
      el("statusline").textContent = "Pembayaran diterima. Pesanan diproses otomatis.";
      if (timer) clearInterval(timer);
      if (tick) clearInterval(tick);
      ambilKode();
    } else if (s.kelas === "bad") {
      el("statusline").textContent = "Pesanan " + s.label.toLowerCase() + ".";
      if (timer) clearInterval(timer);
    } else {
      el("statusline").textContent = "Menunggu pembayaran…";
    }
  }

  function ambilKode() {
    fetch(API + "/topup/track/" + encodeURIComponent(orderId))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && d.tv_sn) {
          el("kodeSn").textContent = d.tv_sn;
          el("kodeBox").classList.add("on");
        }
      })
      .catch(function () {});
  }

  function muat() {
    if (!orderId) {
      el("judul").textContent = "Pesanan tidak ditemukan";
      el("sub").textContent = "URL tidak memuat ID pesanan.";
      el("badge").className = "badge bad";
      el("badge").textContent = "Error";
      return;
    }
    fetch(API + "/topup/public-status/" + encodeURIComponent(orderId))
      .then(function (r) { if (!r.ok) throw new Error("Pesanan tidak ditemukan"); return r.json(); })
      .then(function (d) { render(d); if (d.qr_content) mulaiHitung(d); })
      .catch(function (e) {
        el("badge").className = "badge bad";
        el("badge").textContent = "Error";
        pesan(e.message || "Gagal memuat status.");
        if (timer) clearInterval(timer);
      });
  }

  document.addEventListener("DOMContentLoaded", function () {
    el("btnCek").addEventListener("click", function () {
      pesan("Memeriksa status pembayaran…", "ok");
      muat();
      setTimeout(function () { pesan("Belum ada perubahan. Status diperbarui otomatis tiap 5 detik.", "ok"); }, 2500);
    });
    el("btnSalin").addEventListener("click", function (e) {
      e.preventDefault();
      if (!orderId) return;
      navigator.clipboard.writeText(orderId).then(function () {
        el("btnSalin").textContent = "ID disalin";
      }).catch(function () {
        pesan("ID pesanan: " + orderId);
      });
    });
    muat();
    timer = setInterval(muat, 5000);
  });
})();
