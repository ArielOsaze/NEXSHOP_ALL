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
  var sesi = { token: "", user: null, saldo: null };
  var metode = "qris_statis";

  function rupiah(n) { return "Rp " + Number(n || 0).toLocaleString("id-ID"); }
  function teks(id, nilai) { var e = el(id); if (e) e.textContent = nilai; }
  function pesan(t, jenis) {
    var p = el("pesan");
    if (!p) return;
    p.textContent = t || "";
    p.className = t ? "pesan on " + (jenis || "err") : "pesan";
  }

  function bacaSesi() {
    try {
      sesi.token = localStorage.getItem("nexshop-public-token") || localStorage.getItem("token") || "";
      sesi.user = JSON.parse(localStorage.getItem("nexshop_user") || "null");
    } catch (e) { /* localStorage bisa diblokir */ }
  }

  /** Ambil email/telepon dari profil kalau sesi ada; kontak lokal hanya cadangan. */
  function lengkapiIdentitas() {
    var dariSesi = sesi.user || {};
    email = email || dariSesi.email || "";
    telepon = telepon || dariSesi.telepon || dariSesi.phone || dariSesi.whatsapp || "";
    if (email && telepon) return Promise.resolve();
    try {
      var kontak = JSON.parse(localStorage.getItem("nexshop_contact") || "{}");
      email = email || kontak.email || "";
      telepon = telepon || kontak.telepon || "";
    } catch (e) { /* abaikan */ }
    if ((email && telepon) || !sesi.token) return Promise.resolve();
    return fetch(API + "/users/me", { headers: { Authorization: "Bearer " + sesi.token, Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var u = (d && (d.user || d.data || d)) || {};
        email = email || u.email || "";
        telepon = telepon || u.telepon || u.phone || u.whatsapp || "";
        if (u.email) {
          try { localStorage.setItem("nexshop_user", JSON.stringify(u)); } catch (e) { /* abaikan */ }
          sesi.user = u;
        }
      })
      .catch(function () {});
  }

  /** Tombol bayar tidak boleh aktif kalau pesanan belum valid. */
  function kunciBayar(label) {
    var b = el("btnBayar");
    if (!b) return;
    b.disabled = true;
    b.textContent = label || "Lengkapi data dulu";
  }

  function saldoCukup() {
    if (sesi.saldo === null) return false;
    var total = produk ? Number(produk.harga_jual) : 0;
    return Number(sesi.saldo) >= total;
  }

  function labelTombol() {
    if (metode === "wallet") return "Bayar dengan Saldo";
    return "Bayar dengan QRIS";
  }

  function segarkan() {
    var tujuanKini = tujuan || (el("tujuan") ? el("tujuan").value.trim() : "");
    teks("rEmail", email || "belum diisi");
    teks("rTujuan", tujuanKini || "belum diisi");
    teks("rHp", telepon || "belum diisi");

    var hpBersih = telepon.replace(/[^0-9]/g, "");
    var emailOk = email.indexOf("@") > 0 && email.indexOf(".") > email.indexOf("@");
    var hpValid = hpBersih.length >= 10 && (hpBersih.indexOf("08") === 0 || hpBersih.indexOf("628") === 0);
    var butuhServer = !!(grup && grup.butuh_server_id);
    var serverOk = !butuhServer || !!server;

    var kurang = [];
    if (!produk) kurang.push("nominal");
    if (!tujuanKini) kurang.push("ID tujuan");
    if (!serverOk) kurang.push("server");
    // Identitas hanya wajib untuk tamu; akun login memakai profil database.
    if (!sesi.token) {
      if (!emailOk) kurang.push("email");
      if (!hpValid) kurang.push("no. HP");
    }

    var walletKurang = metode === "wallet" && !saldoCukup();

    var b = el("btnBayar");
    if (b) {
      b.disabled = kurang.length > 0 || walletKurang;
      b.textContent = labelTombol();
    }

    if (kurang.length) {
      pesan("Lengkapi dulu: " + kurang.join(", ") + ".", "err");
    } else if (walletKurang) {
      pesan("Saldo NexWallet belum cukup untuk pesanan ini. Pilih QRIS atau top up saldo dulu.", "err");
    } else {
      pesan("", "ok");
    }
    return kurang.length === 0 && !walletKurang;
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
      pesan("Nominal tidak ditemukan. Kembali dan pilih ulang.", "err");
      kunciBayar("Pilih nominal ulang");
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
    segarkan();
  }

  function muat() {
    if (!slug || !kode) {
      pesan("Data pesanan tidak lengkap. Kembali ke katalog.", "err");
      kunciBayar("Kembali ke katalog");
      return;
    }
    fetch(API + "/topup/catalog/group/game/slug/" + encodeURIComponent(slug))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d) return d;
        return fetch(API + "/topup/catalog/group/operator/slug/" + encodeURIComponent(slug)).then(function (r) { return r.ok ? r.json() : null; });
      })
      .then(function (d) {
        if (!d) {
          pesan("Layanan tidak ditemukan. Kembali ke katalog.", "err");
          kunciBayar("Kembali ke katalog");
          return;
        }
        try {
          tampil(d);
        } catch (err) {
          // Kesalahan render tidak boleh menyamar sebagai "layanan tidak ditemukan".
          console.error("[checkout] gagal menampilkan pesanan", err);
          pesan("Gagal menampilkan pesanan. Muat ulang halaman.", "err");
          kunciBayar("Muat ulang halaman");
        }
      })
      .catch(function () {
        pesan("Gagal memuat layanan. Periksa koneksi lalu muat ulang.", "err");
        kunciBayar("Muat ulang halaman");
      });
  }

  /** Metode bayar: QRIS selalu ada; saldo hanya untuk pengguna login. */
  function pasangMetode() {
    var kotak = el("metodeBayar");
    if (!kotak) return;
    if (!sesi.token) { kotak.hidden = true; return; }
    kotak.hidden = false;
    fetch(API + "/wallet/me", { headers: { Authorization: "Bearer " + sesi.token, Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && d.wallet) {
          sesi.saldo = Number(d.wallet.balance || 0);
          var info = el("saldoInfo");
          if (info) {
            info.textContent = "Saldo kamu " + rupiah(sesi.saldo);
            info.hidden = false;
          }
        }
      })
      .catch(function () {})
      .then(segarkan);
  }

  function pilihMetode(nilai) {
    metode = nilai === "wallet" ? "wallet" : "qris_statis";
    document.querySelectorAll("[data-metode]").forEach(function (b) {
      var aktif = b.getAttribute("data-metode") === metode;
      b.setAttribute("aria-pressed", String(aktif));
      b.classList.toggle("is-aktif", aktif);
    });
    segarkan();
  }

  function bayar() {
    if (!produk) return;
    var tujuanKini = tujuan || (el("tujuan") ? el("tujuan").value.trim() : "");
    var tombol = el("btnBayar");
    if (!segarkan()) return;

    tombol.disabled = true;
    tombol.textContent = "Membuat pesanan…";

    var body = {
      kode_produk: produk.kode_produk,
      tujuan: tujuanKini,
      recipient_email: email,
      recipient_phone: telepon,
      payment_method: metode
    };
    if (grup && grup.butuh_server_id) body.server_id = server;

    var headers = { "Content-Type": "application/json" };
    if (sesi.token) headers.Authorization = "Bearer " + sesi.token;

    fetch(API + "/topup", {
      method: "POST",
      headers: headers,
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
        tombol.textContent = labelTombol();
      });
  }

  function sembunyikanKontakBilaLogin() {
    if (!sesi.token) return;
    var fieldEmail = el("fieldEmail");
    var fieldTelepon = el("fieldTelepon");
    var fieldTujuan = el("formTujuan");
    if (fieldEmail) fieldEmail.hidden = true;
    if (fieldTelepon) fieldTelepon.hidden = true;
    if (fieldTujuan) fieldTujuan.hidden = !tujuan ? false : true;
  }

  /** Tamu: input kontak langsung terikat ke state + simpan untuk kunjungan berikutnya. */
  function pasangKontakTamu() {
    if (sesi.token) return;
    var e = el("email");
    var t = el("telepon");
    if (e) {
      if (email) e.value = email;
      e.addEventListener("input", function () {
        email = e.value.trim();
        simpanKontak();
        segarkan();
      });
    }
    if (t) {
      if (telepon) t.value = telepon;
      t.addEventListener("input", function () {
        telepon = t.value.trim();
        simpanKontak();
        segarkan();
      });
    }
  }

  function simpanKontak() {
    try {
      localStorage.setItem("nexshop_contact", JSON.stringify({ email: email, telepon: telepon }));
    } catch (e) { /* abaikan */ }
  }

  document.addEventListener("DOMContentLoaded", function () {
    bacaSesi();
    el("btnBayar").addEventListener("click", bayar);
    var pilihan = el("metodeBayar");
    if (pilihan) {
      pilihan.addEventListener("click", function (e) {
        var b = e.target.closest("[data-metode]");
        if (b) pilihMetode(b.getAttribute("data-metode"));
      });
    }
    kunciBayar("Memuat pesanan…");
    lengkapiIdentitas().then(function () {
      sembunyikanKontakBilaLogin();
      pasangKontakTamu();
      muat();
      pasangMetode();
    });
  });
})();
