/* Konfirmasi pesanan: semua data sudah dipilih di halaman layanan. */
(function () {
  "use strict";
  var API = "/api";
  var el = function (id) { return document.getElementById(id); };
  var q = new URLSearchParams(location.search);

  var slug = (q.get("slug") || "").trim();
  var kode = (q.get("produk") || "").trim();
  var tujuan = (q.get("tujuan") || "").trim();
  var server = (q.get("server") || "").trim();
  var email = (q.get("email") || "").trim();
  var telepon = (q.get("telepon") || "").trim();

  var grup = null, produk = null;

  function rupiah(n) { return "Rp " + Number(n || 0).toLocaleString("id-ID"); }
  function pesan(t) { var p = el("pesan"); p.textContent = t; p.className = "pesan on err"; }

  function segarkan() {
    var emailKini = email || (el("email") ? el("email").value.trim() : "");
    var tujuanKini = tujuan || (el("tujuan") ? el("tujuan").value.trim() : "");
    var hpKini = telepon || (el("telepon") ? el("telepon").value.trim() : "");
    el("rEmail").textContent = emailKini || "belum diisi";
    el("rTujuan").textContent = tujuanKini || "belum diisi";
    el("rHp").textContent = hpKini || "belum diisi";
    var hpBersih = hpKini.replace(/[^0-9]/g, "");
    var emailOk = emailKini.indexOf("@") > 0 && emailKini.indexOf(".") > emailKini.indexOf("@");
    var hpValid = hpBersih.length >= 10 && (hpBersih.indexOf("08") === 0 || hpBersih.indexOf("628") === 0);
    var siap = !!(produk && tujuanKini && emailOk && hpValid);
    el("btnBayar").disabled = !siap;
  }

  function tampil(d) {
    grup = d;
    el("namaLayanan").textContent = d.name || "Layanan";
    el("ketLayanan").textContent = d.category || "";
    if (d.logo) el("ikon").src = d.logo;
    document.title = "Konfirmasi " + (d.name || "pesanan") + " — NexShop";

    var daftar = (d.products || []).filter(function (p) { return p.is_active !== false; });
    produk = daftar.filter(function (p) { return String(p.kode_produk) === kode; })[0] || null;

    if (!produk) {
      pesan("Nominal tidak ditemukan. Kembali dan pilih ulang.");
      el("linkUbah").href = "/game?slug=" + encodeURIComponent(slug);
      return;
    }

    el("rProduk").textContent = produk.nama || produk.kode_produk;
    el("rTotal").textContent = rupiah(produk.harga_jual);
    el("linkUbah").href = "/game?slug=" + encodeURIComponent(slug) +
      (tujuan ? "&tujuan=" + encodeURIComponent(tujuan) : "") +
      (server ? "&server=" + encodeURIComponent(server) : "");

    if (d.butuh_server_id || server) {
      el("dtServer").hidden = false;
      el("rServer").hidden = false;
      el("rServer").textContent = server || "belum diisi";
    }

    if (!tujuan) {
      el("formTujuan").hidden = false;
      el("tujuan").addEventListener("input", segarkan);
    }
    if (!email) {
      el("formEmail").hidden = false;
      el("email").addEventListener("input", segarkan);
    }
    if (!telepon) {
      el("formHp").hidden = false;
      el("telepon").addEventListener("input", segarkan);
    }
    segarkan();
  }

  function muat() {
    if (!slug || !kode) {
      pesan("Data pesanan tidak lengkap. Kembali ke katalog.");
      return;
    }
    fetch(API + "/topup/catalog/group/game/slug/" + encodeURIComponent(slug))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d) return d;
        return fetch(API + "/topup/catalog/group/operator/slug/" + encodeURIComponent(slug)).then(function (r) { return r.ok ? r.json() : null; });
      })
      .then(function (d) {
        if (!d) throw new Error("tidak ditemukan");
        tampil(d);
      })
      .catch(function () { pesan("Layanan tidak ditemukan. Kembali ke katalog."); });
  }

  function bayar() {
    if (!produk) return;
    var emailKini = email || (el("email") ? el("email").value.trim() : "");
    var tujuanKini = tujuan || (el("tujuan") ? el("tujuan").value.trim() : "");
    var hpKini = telepon || (el("telepon") ? el("telepon").value.trim() : "");
    var tombol = el("btnBayar");
    tombol.disabled = true;
    tombol.textContent = "Membuat pesanan…";

    var body = {
      kode_produk: produk.kode_produk,
      tujuan: tujuanKini,
      recipient_email: emailKini,
      recipient_phone: hpKini,
      payment_method: "qris_statis"
    };
    if (grup && grup.butuh_server_id) body.server_id = server;

    fetch(API + "/topup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.d.message || "Gagal membuat pesanan");
        if (res.d.orderId) {
          location.href = "/bayar?order=" + encodeURIComponent(res.d.orderId);
        } else {
          throw new Error("Respons pesanan tidak dikenali");
        }
      })
      .catch(function (e) {
        pesan(e.message || "Gagal membuat pesanan.");
        tombol.disabled = false;
        tombol.textContent = "Bayar dengan QRIS";
      });
  }

  document.addEventListener("DOMContentLoaded", function () {
    el("btnBayar").addEventListener("click", bayar);
    muat();
  });
})();
