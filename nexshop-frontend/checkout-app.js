/* Checkout NexShop — halaman terpisah, dipanggil dengan ?slug=<layanan>&produk=<kode> */
(function () {
  "use strict";

  var API = "/api";
  var el = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var slug = (params.get("slug") || "").trim();
  var kodeAwal = (params.get("produk") || "").trim();
  var tujuanAwal = (params.get("tujuan") || "").trim();
  var serverAwal = (params.get("server") || "").trim();

  var grup = null;
  var produk = [];
  var terpilih = null;
  var orderId = null;
  var timer = null;

  function rupiah(n) {
    n = Number(n || 0);
    return "Rp " + n.toLocaleString("id-ID");
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pesan(teks, jenis) {
    var p = el("pesan");
    p.textContent = teks;
    p.className = "pesan on " + (jenis || "err");
  }

  function pilih(i) {
    terpilih = produk[i];
    Array.prototype.forEach.call(el("denoms").querySelectorAll(".denom"), function (b, idx) {
      b.setAttribute("aria-pressed", String(idx === i));
    });
    el("rProduk").textContent = terpilih.nama || terpilih.kode_produk;
    el("rTotal").textContent = rupiah(terpilih.harga_jual);
    segarkan();
  }

  function segarkan() {
    var tujuan = el("tujuan").value.trim();
    var email = el("email").value.trim();
    var server = el("server").value.trim();
    el("rTujuan").textContent = tujuan || "—";
    var butuhServer = !!(grup && grup.butuh_server_id);
    var lengkap = terpilih && tujuan && /\S+@\S+\.\S+/.test(email) && (!butuhServer || server);
    el("btnBayar").disabled = !lengkap;
  }

  function renderProduk() {
    if (!produk.length) {
      el("denoms").innerHTML = '<p class="hint">Belum ada nominal untuk layanan ini.</p>';
      return;
    }
    el("denoms").innerHTML = produk.map(function (p, i) {
      var nama = p.nama || p.kode_produk || "Nominal";
      return '<button class="denom" type="button" data-i="' + i + '" aria-pressed="false">' +
        "<b>" + esc(nama) + "</b><strong>" + rupiah(p.harga_jual) + "</strong></button>";
    }).join("");
    var idx = 0;
    if (kodeAwal) {
      var ketemu = produk.findIndex(function (p) { return String(p.kode_produk) === kodeAwal; });
      if (ketemu >= 0) idx = ketemu;
    }
    pilih(idx);
  }

  function tampilkanGrup(g) {
    grup = g;
    el("namaLayanan").textContent = g.name || g.nama || "Layanan";
    el("ketLayanan").textContent = g.category || g.kategori || "";
    if (g.logo) el("ikon").src = g.logo;
    el("rLayanan").textContent = g.name || g.nama || "—";
    document.title = (g.name || "Checkout") + " — Checkout NexShop";

    if (g.butuh_server_id) {
      el("fieldServer").hidden = false;
      el("labelTujuan").textContent = "User ID";
      el("hintTujuan").textContent = "Masukkan User ID akun game, bukan nickname.";
    }
    produk = (g.products || []).filter(function (p) {
      return p.is_active !== false && String(p.status || "").toLowerCase() !== "inactive";
    });
    renderProduk();
  }

  function muat() {
    if (!slug) {
      pesan("Slug layanan tidak ada di URL. Buka checkout dari halaman katalog.");
      el("namaLayanan").textContent = "Layanan tidak ditemukan";
      return;
    }
    fetch(API + "/topup/catalog/group/game/slug/" + encodeURIComponent(slug))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d) return d;
        return fetch(API + "/topup/catalog/group/operator/slug/" + encodeURIComponent(slug))
          .then(function (r) { return r.ok ? r.json() : null; });
      })
      .then(function (d) {
        if (!d) throw new Error("Layanan tidak ditemukan");
        tampilkanGrup(d);
      })
      .catch(function () {
        el("namaLayanan").textContent = "Layanan tidak ditemukan";
        pesan("Layanan tidak ditemukan. Kembali ke katalog dan pilih ulang.");
      });
  }

  function bayar() {
    if (!terpilih) return;
    el("btnBayar").disabled = true;
    el("btnBayar").textContent = "Membuat pesanan…";
    var body = {
      kode_produk: terpilih.kode_produk,
      tujuan: el("tujuan").value.trim(),
      recipient_email: el("email").value.trim(),
      payment_method: "qris_statis"
    };
    if (grup && grup.butuh_server_id) body.server_id = el("server").value.trim();

    fetch(API + "/topup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.d.message || "Gagal membuat pesanan");
        orderId = res.d.orderId;
        if (res.d.flow === "static" || res.d.flow === "direct") {
          // Halaman pembayaran terpisah: QR, nominal, dan status punya URL sendiri
          // supaya bisa dibuka ulang tanpa membuat pesanan baru.
          location.href = "/bayar?order=" + encodeURIComponent(orderId);
        } else if (res.d.flow === "direct" && res.d.paymentData && res.d.paymentData.qrContent) {
          var pd = res.d.paymentData;
          el("qrImg").src = "https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=" + encodeURIComponent(pd.qrContent);
          el("qrNominal").textContent = rupiah(pd.amount);
          el("qrExpired").textContent = pd.expired ? "Berlaku sampai " + pd.expired : "";
          el("qris").classList.add("on");
          pesan("Pesanan " + orderId + " dibuat. Scan QRIS untuk membayar.", "ok");
          pantau();
        } else if (res.d.paymentUrl) {
          location.href = res.d.paymentUrl;
        } else {
          throw new Error("Respons pembayaran tidak dikenali");
        }
      })
      .catch(function (e) {
        pesan(e.message || "Gagal membuat pesanan. Coba lagi.");
        el("btnBayar").disabled = false;
      })
      .finally(function () { el("btnBayar").textContent = "Bayar dengan QRIS"; });
  }

  function pantau() {
    if (timer) clearInterval(timer);
    timer = setInterval(function () {
      if (!orderId) return;
      fetch(API + "/topup/public-status/" + encodeURIComponent(orderId))
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!d) return;
          var s = String(d.status || "").toLowerCase();
          if (s === "paid" || s === "success" || s === "completed" || s === "processing") {
            el("qrStatus").textContent = "Pembayaran diterima. Pesanan diproses.";
            clearInterval(timer);
          } else if (s === "failed" || s === "expired" || s === "cancelled") {
            el("qrStatus").textContent = "Pembayaran " + s + ".";
            clearInterval(timer);
          }
        })
        .catch(function () {});
    }, 5000);
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (tujuanAwal) el("tujuan").value = tujuanAwal;
    if (serverAwal) el("server").value = serverAwal;
    el("tujuan").addEventListener("input", segarkan);
    el("email").addEventListener("input", segarkan);
    el("server").addEventListener("input", segarkan);
    el("denoms").addEventListener("click", function (e) {
      var b = e.target.closest(".denom");
      if (b) pilih(Number(b.getAttribute("data-i")));
    });
    el("btnBayar").addEventListener("click", bayar);
    muat();
  });
})();
