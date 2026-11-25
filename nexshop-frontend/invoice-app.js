(function () {
  "use strict";
  var API = "/api";
  var el = function (id) { return document.getElementById(id); };
  var id = (new URLSearchParams(location.search).get("order") || "").trim();

  function rupiah(n) { return "Rp " + Number(n || 0).toLocaleString("id-ID"); }
  function teks(id, nilai) { var e = el(id); if (e) e.textContent = nilai; }

  function tampil(d) {
    var kunci = String(d.status || "").toLowerCase();
    var lunas = ["processing", "diproses", "paid", "sukses", "success", "completed"].indexOf(kunci) !== -1;
    var gagal = ["failed", "gagal", "expired", "cancelled"].indexOf(kunci) !== -1;

    teks("noInvoice", d.id);
    teks("tanggal", d.created_at
      ? new Date(d.created_at).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" })
      : "—");
    teks("badge", lunas ? "Lunas" : gagal ? "Gagal" : "Menunggu pembayaran");
    if (el("badge")) el("badge").className = "status " + (lunas ? "ok" : gagal ? "bad" : "pending");

    teks("judul", d.nama_produk || "Pesanan");
    teks("sub", "Terima kasih. Simpan invoice ini sebagai bukti pembayaran.");

    var tujuanTeks = d.target_kind === "recipient_phone" ? "Voucher game" : (d.tujuan || "—");
    var labelTujuan = d.target_kind === "player_id" ? "Player ID"
      : d.target_kind === "recipient_phone" ? "Nomor tujuan"
      : (d.target_label || "");
    teks("tujuan", tujuanTeks);
    teks("targetLabel", labelTujuan);
    teks("kepada", "Pelanggan NexShop");
    teks("emailSamar", d.email_samar || "—");

    el("baris").innerHTML =
      '<tr><td>' + (d.nama_produk || "Produk") + '</td><td class="kanan">' + rupiah(d.harga) + "</td></tr>" +
      '<tr><td>Metode pembayaran</td><td class="kanan">QRIS</td></tr>';

    teks("total", rupiah(d.harga));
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
