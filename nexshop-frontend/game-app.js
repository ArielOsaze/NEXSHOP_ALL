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
    var siap = !!(terpilih && tujuan && emailOk && hpValid && (!butuhServer || server));
    var btn = el("btnLanjut");
    btn.setAttribute("aria-disabled", String(!siap));
    btn.style.pointerEvents = siap ? "auto" : "none";
    btn.style.opacity = siap ? "1" : ".45";
    if (siap) {
      var q = "?slug=" + encodeURIComponent(slug) + "&produk=" + encodeURIComponent(terpilih.kode_produk) + "&tujuan=" + encodeURIComponent(tujuan) + "&email=" + encodeURIComponent(email) + "&telepon=" + encodeURIComponent(telepon);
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
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return d || fetch(API + "/topup/catalog/group/operator/slug/" + encodeURIComponent(slug)).then(function (r) { return r.ok ? r.json() : null; }); })
      .then(function (d) { return d || cariAlternatif(); })
      .then(function (d) {
        if (!d) throw new Error("tidak ditemukan");
        tampil(d);
      })
      .catch(function () {
        el("nama").textContent = "Layanan tidak ditemukan";
        pesan("Layanan tidak ditemukan. Kembali ke katalog dan pilih ulang.");
        var denoms = el("denoms");
        if (denoms) denoms.innerHTML = '<p class="hint">Belum ada nominal. <a href="/topup">Buka katalog game</a>.</p>';
      });
  }

  // Isi otomatis dari data yang tersimpan: kontak terakhir atau profil login.
  function prefillKontak() {
    var email = "", telepon = "";
    try {
      var k = JSON.parse(localStorage.getItem("nexshop_contact") || "{}");
      email = k.email || ""; telepon = k.telepon || "";
      if (!email || !telepon) {
        var u = JSON.parse(localStorage.getItem("nexshop_user") || "null") || {};
        email = email || u.email || "";
        telepon = telepon || u.telepon || u.phone || u.whatsapp || "";
      }
    } catch (e) { /* localStorage bisa diblokir */ }
    if (email && !el("email").value) el("email").value = email;
    if (telepon && !el("telepon").value) el("telepon").value = telepon;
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
    el("tujuan").addEventListener("input", segarkan);
    el("server").addEventListener("input", segarkan);
    el("email").addEventListener("input", function () { simpanKontak(); segarkan(); });
    el("telepon").addEventListener("input", function () { simpanKontak(); segarkan(); });
    muat();
    segarkan();
  });
})();
