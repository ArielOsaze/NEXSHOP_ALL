(function () {
  "use strict";
  var API = "/api";
  var el = function (id) { return document.getElementById(id); };
  var id = (new URLSearchParams(location.search).get("order") || "").trim();

  function rupiah(n) { return "Rp " + Number(n || 0).toLocaleString("id-ID"); }

  function tampil(d) {
    var kunci = String(d.status || "").toLowerCase();
    var lunas = ["processing", "diproses", "paid", "sukses", "success", "completed"].indexOf(kunci) !== -1;
    var gagal = ["failed", "gagal", "expired", "cancelled"].indexOf(kunci) !== -1;

    el("noInvoice").textContent = d.id;
    el("tanggal").textContent = d.created_at
      ? new Date(d.created_at).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" })
      : "—";
    el("badge").textContent = lunas ? "Lunas" : gagal ? "Gagal" : "Menunggu pembayaran";
    el("badge").className = "status " + (lunas ? "ok" : gagal ? "bad" : "pending");
    el("judul").textContent = d.nama_produk || "Pesanan";
    el("sub").textContent = "Tujuan: " + (d.target_kind === "recipient_phone" ? "Voucher game" : (d.tujuan || "—"));
    el("baris").innerHTML = '<tr><td>' + (d.nama_produk || "Produk") + '</td><td class="kanan">' + rupiah(d.harga) + "</td></tr>" +
      '<tr><td class="muted">Metode pembayaran</td><td class="kanan">QRIS</td></tr>';
    el("total").textContent = rupiah(d.harga);
    document.title = "Invoice " + d.id + " — NexShop";
  }

  function muat() {
    if (!id) { el("sub").textContent = "ID pesanan tidak ada di URL."; return; }
    fetch(API + "/topup/public-status/" + encodeURIComponent(id))
      .then(function (r) { if (!r.ok) throw new Error("Pesanan tidak ditemukan"); return r.json(); })
      .then(tampil)
      .catch(function (e) { el("sub").textContent = e.message; });
  }

  document.addEventListener("DOMContentLoaded", function () {
    el("btnUnduh").addEventListener("click", function () { window.print(); });
    muat();
  });
})();
