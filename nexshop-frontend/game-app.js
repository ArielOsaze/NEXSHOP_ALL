/* Halaman detail layanan: /game?slug=<slug> */
(function () {
  "use strict";
  var API = "/api";
  var el = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var slug = (params.get("slug") || "").trim();
  if (!slug) {
    var ekor = location.pathname.split("/").filter(Boolean).pop() || "";
    // /game.html atau /game tanpa ?slug= bukan nama layanan.
    slug = /^game(\.html)?$/i.test(ekor) ? "" : ekor;
  }
  var grup = null, produk = [], terpilih = null;
  var nickname = "", cekToken = 0;
  // Diisi prefillKontak(); dipakai segarkan() sebelum prefill berjalan.
  var sesiLogin = false;

  function rupiah(n) { return "Rp " + Number(n || 0).toLocaleString("id-ID"); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pesan(t) { var p = el("pesan"); p.textContent = t; p.className = "pesan on err"; }

  // Harus sama persis dengan slugifyCatalogName() di backend: "&" -> "and".
  function slugifyNama(value) {
    return String(value || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  // Cermin resolveGameCode() di backend: hanya game yang didukung ApiGames.
  function namaDidukungCek(nama) {
    var n = String(nama || "").toLowerCase().trim();
    return /^mobile legends?\b|^mlbb\b|^free ?fire|^ff\b/.test(n);
  }

  var cekState = { didukung: null, batas: false };

  function tampilkanHasilCek(status, teks) {
    var kotak = el("cekHasil");
    if (!kotak) return;
    kotak.hidden = false;
    kotak.setAttribute("data-status", status);
    kotak.innerHTML = teks;
  }

  function sembunyikanHasilCek() {
    var kotak = el("cekHasil");
    if (!kotak) return;
    kotak.hidden = true;
    kotak.textContent = "";
    kotak.removeAttribute("data-status");
  }

  function setNickname(nama) {
    nickname = String(nama || "").trim();
    var baris = el("barisNickname");
    var nilai = el("rNickname");
    if (baris) baris.hidden = !nickname;
    if (nilai) {
      nilai.hidden = !nickname;
      nilai.textContent = nickname;
    }
  }

  function resetCek() {
    cekToken += 1;
    setNickname("");
    sembunyikanHasilCek();
    var btn = el("btnCekAkun");
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Cek Akun";
    }
  }

  // Cek akun memanggil provider berbayar; jangan panggil berulang untuk
  // ID yang sama, dan hormati batas 429.
  function cekAkun() {
    var btn = el("btnCekAkun");
    var tujuan = el("tujuan").value.trim();
    var server = el("server").value.trim();
    var butuhServer = !!(grup && grup.butuh_server_id);

    if (!tujuan) {
      tampilkanHasilCek("warn", "Masukkan User ID dulu sebelum cek akun.");
      return;
    }
    if (butuhServer && !server) {
      tampilkanHasilCek("warn", "Masukkan Server ID dulu sebelum cek akun.");
      return;
    }
    if (cekState.batas) {
      tampilkanHasilCek("warn", "Terlalu banyak percobaan cek akun. Tunggu sebentar lalu coba lagi.");
      return;
    }

    var requestToken = ++cekToken;
    setNickname("");
    btn.disabled = true;
    btn.textContent = "Mengecek…";
    sembunyikanHasilCek();

    fetch(API + "/topup/check-nickname", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        kategori: grup && (grup.name || grup.nama),
        tujuan: tujuan,
        serverId: server || undefined
      })
    })
      .then(function (r) {
        if (requestToken !== cekToken) return null;
        if (r.status === 429) { cekState.batas = true; return { available: false, reason: "rate_limited" }; }
        return r.json().catch(function () { return { available: false, reason: "provider_unavailable" }; });
      })
      .then(function (d) {
        if (requestToken !== cekToken) return;
        if (d && d.available && d.is_valid) {
          var nama = String(d.username || "").trim();
          setNickname(nama);
          tampilkanHasilCek("ok", nama
            ? "Akun ditemukan: <strong>" + esc(nama) + "</strong>. Pastikan ini akun yang benar."
            : "Akun ditemukan. Pastikan User ID sudah benar.");
          return;
        }
        if (d && d.available && d.is_valid === false) {
          tampilkanHasilCek("invalid", "User ID" + (butuhServer ? "/Server ID" : "") + " tidak ditemukan. Periksa kembali sebelum melanjutkan.");
          return;
        }
        var alasan = (d && d.reason) || "";
        if (alasan === "game_unsupported") {
          btn.hidden = true;
          return;
        }
        if (alasan === "credentials_rejected") {
          tampilkanHasilCek("warn", "Verifikasi nickname belum aktif di server ini. Coba lagi nanti atau pastikan data akun sudah benar.");
          return;
        }
        if (alasan === "rate_limited") {
          tampilkanHasilCek("warn", "Terlalu banyak percobaan cek akun. Tunggu sebentar lalu coba lagi.");
          return;
        }
        tampilkanHasilCek("warn", "Layanan verifikasi nickname sedang gangguan. Kamu tetap bisa melanjutkan setelah memastikan data akun benar.");
      })
      .catch(function () {
        if (requestToken !== cekToken) return;
        tampilkanHasilCek("warn", "Koneksi ke layanan verifikasi gagal. Kamu tetap bisa melanjutkan setelah memastikan data akun benar.");
      })
      .then(function () {
        if (requestToken !== cekToken) return;
        btn.disabled = false;
        btn.textContent = "Cek Akun";
      });
  }

  function segarkan() {
    var tujuan = el("tujuan").value.trim();
    var server = el("server").value.trim();
    var email = el("email").value.trim();
    var telepon = el("telepon").value.trim();
    var butuhServer = !!(grup && grup.butuh_server_id);
    el("rTujuan").textContent = tujuan || "—";
    if (grup && grup.butuh_server_id) {
      el("barisServer").hidden = false; el("rServer").hidden = false;
      el("rServer").textContent = server || "—";
    }
    var hpBersih = telepon.replace(/[^0-9]/g, "");
    var emailOk = email.indexOf("@") > 0 && email.indexOf(".") > email.indexOf("@");
    var hpValid = hpBersih.length >= 10 && (hpBersih.indexOf("08") === 0 || hpBersih.indexOf("628") === 0);
    // Login: identitas diambil server dari profil, jadi email/HP tidak
    // boleh menjadi syarat tombol lanjut.
    var kontakSiap = sesiLogin ? true : (emailOk && hpValid);
    var siap = !!(terpilih && tujuan && kontakSiap && (!butuhServer || server));
    var btn = el("btnLanjut");
    btn.setAttribute("aria-disabled", String(!siap));
    btn.style.pointerEvents = siap ? "auto" : "none";
    btn.style.opacity = siap ? "1" : ".45";
    if (siap) {
      var q = "?slug=" + encodeURIComponent(slug) + "&produk=" + encodeURIComponent(terpilih.kode_produk) + "&tujuan=" + encodeURIComponent(tujuan);
      if (!sesiLogin) {
        q += "&email=" + encodeURIComponent(email) + "&telepon=" + encodeURIComponent(telepon);
      }
      if (server) q += "&server=" + encodeURIComponent(server);
      btn.href = "/checkout" + q;
    } else {
      btn.removeAttribute("href");
    }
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

  // Terapkan produk/tujuan/server dari query string (dipakai kartu beranda
  // dan tautan yang sudah dibagikan). Parameter yang tidak cocok tidak
  // memaksa state campuran: kembali ke pilihan pertama + pesan jelas.
  function terapkanParameter() {
    var kode = (params.get("produk") || "").trim();
    var tujuan = (params.get("tujuan") || "").trim();
    var server = (params.get("server") || "").trim();
    if (tujuan) el("tujuan").value = tujuan;
    if (server) el("server").value = server;
    if (!kode) return;
    var idx = -1;
    for (var i = 0; i < produk.length; i++) {
      if (String(produk[i].kode_produk) === kode) { idx = i; break; }
    }
    if (idx >= 0) {
      pilih(idx);
    } else {
      pesan("Nominal yang diminta tidak tersedia lagi. Pilih nominal lain di bawah.");
    }
  }

  function tampil(d) {
    cekToken += 1;
    setNickname("");
    grup = d;
    el("nama").textContent = d.name || d.nama || "Layanan";
    el("ket").textContent = (d.category || d.kategori || "") + (d.butuh_server_id ? " · butuh Server ID" : "");
    el("rGame").textContent = d.name || d.nama || "—";
    if (d.logo) el("ikon").src = d.logo;
    document.title = (d.name || "Top Up") + " — NexShop";
    var url = "https://nexshop.cloud/game?slug=" + encodeURIComponent(slug);
    var set = function (id, attr, nilai) { var n = document.getElementById(id); if (n) n.setAttribute(attr, nilai); };
    set("canonicalUrl", "href", url);
    set("ogUrl", "content", url);
    set("ogTitle", "content", (d.name || "Top Up") + " — Nominal Lengkap | NexShop");
    set("ogDesc", "content", "Top up " + (d.name || "game") + " dengan QRIS. Nominal lengkap, proses otomatis.");
    if (d.logo) set("ogImage", "content", d.logo);

    if (d.butuh_server_id) {
      el("fieldServer").hidden = false;
      el("labelTujuan").textContent = "User ID";
      el("hintTujuan").textContent = "Masukkan User ID akun game, bukan nickname.";
    }

    // Tombol Cek Akun hanya untuk game yang didukung provider verifikasi.
    var tombolCek = el("btnCekAkun");
    if (tombolCek) tombolCek.hidden = !namaDidukungCek(d.name || d.nama || "");

    produk = (d.products || []).filter(function (p) {
      return p.is_active !== false && String(p.status || "").toLowerCase() !== "inactive";
    });
    if (!produk.length) {
      el("denoms").innerHTML = '<p class="hint">Belum ada nominal untuk layanan ini.</p>';
      return;
    }
    el("denoms").innerHTML = produk.map(function (p, i) {
      return '<button class="denom" type="button" data-i="' + i + '" aria-pressed="false">' +
        "<b>" + esc(p.nama || p.kode_produk) + "</b><strong>" + rupiah(p.harga_jual) + "</strong></button>";
    }).join("");
    pilih(0);
    terapkanParameter();
  }

  // Slug lama/pendek (mis. "free-fire" padahal resminya
  // "free-fire-and-ffmax") dicari lewat katalog. Hanya dipakai bila tepat
  // satu kandidat — menebak di antara beberapa game berbahaya.
  function cariAlternatif() {
    var kata = slug.split("-").filter(Boolean)[0];
    if (!kata) return Promise.resolve(null);
    return fetch(API + "/topup/catalog/games?limit=60&q=" + encodeURIComponent(kata))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var items = (d && (d.items || d.data)) || [];
        var cocok = items.filter(function (g) { return slugifyNama(g.name || g.nama).indexOf(slug) === 0; });
        if (cocok.length !== 1) return null;
        var slugResmi = slugifyNama(cocok[0].name || cocok[0].nama);
        return fetch(API + "/topup/catalog/group/game/slug/" + encodeURIComponent(slugResmi))
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (grupData) {
            if (!grupData) return null;
            slug = slugResmi;
            history.replaceState(null, "", "/game?slug=" + encodeURIComponent(slugResmi) + location.hash);
            return grupData;
          });
      })
      .catch(function () { return null; });
  }

  function tampilkanKosong() {
    var grid = document.querySelector(".grid2");
    if (grid) grid.hidden = true;
    var kosong = el("gameEmpty");
    if (kosong) kosong.hidden = false;
    el("nama").textContent = "Pilih game dulu";
    el("ket").textContent = "Halaman ini butuh parameter game dari katalog.";
    var robots = document.getElementById("robotsMeta");
    if (robots) robots.setAttribute("content", "noindex,follow");
    var canonical = document.getElementById("canonicalUrl");
    if (canonical) canonical.setAttribute("href", "https://nexshop.cloud/topup");
    document.title = "Pilih game — NexShop";
  }

  function muat() {
    if (!slug) { tampilkanKosong(); return; }
    fetch(API + "/topup/catalog/group/game/slug/" + encodeURIComponent(slug))
      .then(function (r) {
        // 429/5xx bukan "layanan tidak ditemukan". Bedakan supaya pengguna
        // tidak mengira game-nya hilang padahal hanya kena batas permintaan.
        if (r.status === 429) throw { jenis: "batas" };
        if (r.status >= 500) throw { jenis: "server" };
        return r.ok ? r.json() : null;
      })
      .then(function (d) {
        if (d) return d;
        return fetch(API + "/topup/catalog/group/operator/slug/" + encodeURIComponent(slug))
          .then(function (r) { return r.ok ? r.json() : null; })
          .catch(function () { return null; });
      })
      .then(function (d) { return d || cariAlternatif(); })
      .then(function (d) {
        if (!d) throw new Error("tidak ditemukan");
        tampil(d);
      })
      .catch(function (e) {
        var denoms = el("denoms");
        if (e && e.jenis === "batas") {
          el("nama").textContent = "Coba lagi sebentar";
          pesan("Server sedang membatasi permintaan. Tunggu satu menit lalu muat ulang halaman.");
          if (denoms) denoms.innerHTML = '<p class="hint">Nominal belum bisa dimuat. <button type="button" class="denom" id="gameRetry">Muat ulang</button></p>';
          var ulang = el("gameRetry");
          if (ulang) ulang.addEventListener("click", muat);
          return;
        }
        if (e && e.jenis === "server") {
          el("nama").textContent = "Layanan sedang gangguan";
          pesan("Server katalog tidak merespons dengan benar. Coba lagi beberapa saat.");
          if (denoms) denoms.innerHTML = '<p class="hint">Belum ada nominal. <a href="/topup">Buka katalog game</a>.</p>';
          return;
        }
        el("nama").textContent = "Layanan tidak ditemukan";
        pesan("Layanan tidak ditemukan. Kembali ke katalog dan pilih ulang.");
        if (denoms) denoms.innerHTML = '<p class="hint">Belum ada nominal. <a href="/topup">Buka katalog game</a>.</p>';
      });
  }

  // Isi otomatis dari data yang tersimpan: kontak terakhir atau profil login.
  function prefillKontak() {
    var email = "", telepon = "";
    var token = "";
    try {
      token = localStorage.getItem("nexshop-public-token") || localStorage.getItem("token") || "";
      var u = JSON.parse(localStorage.getItem("nexshop_user") || "null") || {};
      email = u.email || "";
      telepon = u.telepon || u.phone || u.whatsapp || "";
      if (!email || !telepon) {
        var k = JSON.parse(localStorage.getItem("nexshop_contact") || "{}");
        email = email || k.email || "";
        telepon = telepon || k.telepon || "";
      }
    } catch (e) { /* localStorage bisa diblokir */ }
    if (email && !el("email").value) el("email").value = email;
    if (telepon && !el("telepon").value) el("telepon").value = telepon;

    sesiLogin = !!token;
    // Pengguna login tidak perlu mengisi ulang email/HP: identitas checkout
    // selalu dibaca server dari profil database (getCheckoutIdentity).
    if (sesiLogin) {
      var fieldTelepon = el("telepon") && el("telepon").closest(".field");
      var fieldEmail = el("email") && el("email").closest(".field");
      if (fieldTelepon) fieldTelepon.hidden = true;
      if (fieldEmail) fieldEmail.hidden = true;
      if (!email || !telepon) {
        fetch(API + "/users/me", { headers: { Authorization: "Bearer " + token, Accept: "application/json" } })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            var u2 = (d && (d.user || d.data || d)) || {};
            if (u2.email && el("email") && !el("email").value) el("email").value = u2.email;
            var hp = u2.telepon || u2.phone || u2.whatsapp || "";
            if (hp && el("telepon") && !el("telepon").value) el("telepon").value = hp;
            segarkan();
          })
          .catch(function () {});
      }
    }
  }

  function simpanKontak() {
    try {
      localStorage.setItem("nexshop_contact", JSON.stringify({
        email: el("email").value.trim(),
        telepon: el("telepon").value.trim()
      }));
    } catch (e) { /* abaikan */ }
  }

  document.addEventListener("DOMContentLoaded", function () {
    prefillKontak();
    el("denoms").addEventListener("click", function (e) {
      var b = e.target.closest(".denom");
      if (b) pilih(Number(b.getAttribute("data-i")));
    });
    el("tujuan").addEventListener("input", function () { resetCek(); segarkan(); });
    el("server").addEventListener("input", function () { resetCek(); segarkan(); });
    el("email").addEventListener("input", function () { simpanKontak(); segarkan(); });
    el("telepon").addEventListener("input", function () { simpanKontak(); segarkan(); });
    var btnCek = el("btnCekAkun");
    if (btnCek) btnCek.addEventListener("click", cekAkun);
    muat();
    segarkan();
  });
})();
