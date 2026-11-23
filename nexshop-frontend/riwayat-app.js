(function () {
  "use strict";
  var API = "/api";
  var el = function (id) { return document.getElementById(id); };
  function rupiah(n) { return "Rp " + Number(n || 0).toLocaleString("id-ID"); }
  function kelas(s) {
    s = String(s || "").toLowerCase();
    if (["processing", "diproses", "paid", "sukses", "success", "completed"].indexOf(s) !== -1) return "ok";
    if (["failed", "gagal", "expired", "cancelled"].indexOf(s) !== -1) return "bad";
    return "pending";
  }
  function label(s) {
    var k = kelas(s);
    return k === "ok" ? "Diproses / Lunas" : k === "bad" ? "Gagal" : "Menunggu pembayaran";
  }

  document.addEventListener("DOMContentLoaded", function () {
    var daftar = [];
    try { daftar = JSON.parse(localStorage.getItem("nexshop_orders") || "[]"); } catch (e) { daftar = []; }
    if (!daftar.length) {
      el("daftar").innerHTML = '<div class="kosong">Belum ada pesanan di perangkat ini.<br><a href="/topup">Mulai top up</a></div>';
      return;
    }
    el("daftar").innerHTML = daftar.slice(0, 20).map(function (o) {
      var k = kelas(o.status);
      return '<a class="item" href="/bayar?order=' + encodeURIComponent(o.id) + '">'
        + '<span><b>' + (o.produk || "Pesanan") + '</b><small>' + o.id + '</small>'
        + '<span class="badge ' + k + '" data-id="' + o.id + '">' + label(o.status) + '</span></span>'
        + '<span class="kanan"><span class="harga">' + rupiah(o.harga) + '</span><br>'
        + '<small><a href="/invoice?order=' + encodeURIComponent(o.id) + '" style="color:var(--cyan)">Invoice</a></small></span></a>';
    }).join("");

    // Segarkan status terbaru tanpa memblokir tampilan.
    daftar.slice(0, 10).forEach(function (o) {
      fetch(API + "/topup/public-status/" + encodeURIComponent(o.id))
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!d) return;
          var b = document.querySelector('.badge[data-id="' + o.id + '"]');
          if (b) { b.className = "badge " + kelas(d.status); b.textContent = label(d.status); }
        })
        .catch(function () {});
    });
  });
})();
