/* Marketplace: layanan non-game (pulsa, data, e-wallet, tagihan, PLN) */
(function () {
  "use strict";

  // Gambar operator dari CDN supplier diperkecil di server: kualitas tetap,
  // byte yang diunduh jauh lebih kecil.
  function nxImg(url, w) {
    if (!url) return "";
    if (url.charAt(0) === "/") return url;
    return "/api/img?w=" + (w || 96) + "&u=" + encodeURIComponent(url);
  }

  var API = "/api";
  var el = function (id) { return document.getElementById(id); };
  var semua = [], kategori = "", kategoriAwal = [], HASIL = [], TAMPIL = 0, BATCH = 20, terakhir = 0;

  function rupiah(n) { return "Rp " + Number(n || 0).toLocaleString("id-ID"); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  // Sama dengan slugifyCatalogName() di backend ("&" -> "and").
  function slug(g) {
    return String(g.nama || g.name || g.id || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function kartu(g) {
    var nama = g.nama || g.name || "Layanan";
    var ikon = g.logo || g.gambar || g.image || "";
    var ket = g.kategori || g.category || "";
    var harga = g.harga_mulai || g.min_price || g.price || null;
    return '<button class="card" type="button" data-slug="' + esc(slug(g)) + '">'
      + (ikon ? '<img src="' + esc(nxImg(ikon, 360)) + '" alt="" loading="lazy" decoding="async">' : '<img src="/images/nexshop-route-mark.svg" alt="">')
      + '<b>' + esc(nama) + '</b>'
      + '<small>' + esc(ket) + '</small>'
      + '<span class="price">' + (harga ? 'Mulai <strong>' + rupiah(harga) + '</strong>' : 'Lihat nominal') + '</span>'
      + '</button>';
  }

  function sisa() { return TAMPIL < HASIL.length; }

  function tambah() {
    var now = Date.now();
    if (now - terakhir < 250) return;
    terakhir = now;
    if (!sisa()) return;
    var potong = HASIL.slice(TAMPIL, TAMPIL + BATCH);
    el("grid").insertAdjacentHTML("beforeend", potong.map(kartu).join(""));
    TAMPIL += potong.length;
    el("muat").hidden = !sisa();
  }

  /**
   * Filter kategori dari tautan cepat beranda (?kategori=Pulsa,Paket%20Data).
   * Chip di halaman tetap memakai satu kategori; filter URL boleh berisi beberapa
   * supaya "Pulsa & Data" tidak perlu dua halaman terpisah.
   */
  function cocokKategori(kat) {
    if (kategori) return kat === kategori;
    if (kategoriAwal.length) return kategoriAwal.indexOf(kat) !== -1;
    return true;
  }

  // URL adalah sumber kebenaran: reload mempertahankan filter, dan klik chip
  // memperbarui URL supaya hasilnya bisa dibagikan. Tanpa ini chip "Semua"
  // tetap menyala walau URL memfilter kategori.
  function sinkronUrl() {
    try {
      var url = new URL(location.href);
      var nilai = kategori || (kategoriAwal.length ? kategoriAwal.join(",") : "");
      if (nilai) url.searchParams.set("kategori", nilai);
      else url.searchParams.delete("kategori");
      history.replaceState(null, "", url.pathname + (url.search ? url.search : "") + url.hash);
    } catch (_) { /* URLSearchParams tidak tersedia: biarkan URL apa adanya */ }
  }

  function render() {
    var q = el("q").value.trim().toLowerCase();
    HASIL = semua.filter(function (g) {
      var kat = g.kategori || g.category || "";
      var nama = (g.nama || g.name || "").toLowerCase();
      return cocokKategori(kat) && (!q || nama.indexOf(q) !== -1);
    });
    el("jumlah").textContent = HASIL.length + " layanan";
    el("grid").innerHTML = "";
    TAMPIL = 0;
    terakhir = 0;
    if (!HASIL.length) {
      el("grid").innerHTML = '<p style="color:var(--muted)">Tidak ada layanan yang cocok.</p>';
      el("muat").hidden = true;
      return;
    }
    tambah();
  }

  function renderChips() {
    var hitung = {};
    semua.forEach(function (g) {
      var kat = g.kategori || g.category || "";
      if (kat) hitung[kat] = (hitung[kat] || 0) + 1;
    });
    var daftar = [["", "Semua (" + semua.length + ")"]];
    Object.keys(hitung).sort().forEach(function (k) { daftar.push([k, k + " (" + hitung[k] + ")"]); });
    el("chips").innerHTML = daftar.map(function (d) {
      // Chip dianggap aktif bila kategorinya ada di filter (tunggal dari chip,
      // atau daftar dari URL).
      var aktif = d[0] === ""
        ? (!kategori && !kategoriAwal.length)
        : (d[0] === kategori || (!kategori && kategoriAwal.indexOf(d[0]) !== -1));
      return '<button class="chip" type="button" data-kat="' + esc(d[0]) + '" aria-pressed="' + aktif + '">' + esc(d[1]) + '</button>';
    }).join("");
  }

  function muat() {
    (async function () {
      var kumpul = [], hal = 1, lanjut = true;
      while (lanjut && hal <= 10) {
        var r = await fetch(API + "/topup/catalog/operators?page=" + hal + "&limit=60");
        var d = await r.json();
        kumpul = kumpul.concat(d.items || d.data || []);
        lanjut = !!d.has_more;
        hal++;
      }
      return kumpul;
    })()
      .then(function (items) {
        semua = items.filter(function (x) {
          var kat = String(x.kategori || x.category || "").toLowerCase();
          var punyaProduk = (x.product_count === undefined) || Number(x.product_count) > 0;
          return punyaProduk && kat !== "gaming" && kat !== "voucher game";
        });
        renderChips();
        render();
      })
      .catch(function () {
        el("grid").innerHTML = '<p style="color:var(--nx-danger)">Katalog gagal dimuat. Coba muat ulang halaman.</p>';
      });
  }

  document.addEventListener("DOMContentLoaded", function () {
    try {
      var awal = new URLSearchParams(location.search).get("kategori");
      if (awal) kategoriAwal = awal.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    } catch (e) { /* tanpa URLSearchParams: tampilkan semua */ }
    el("q").addEventListener("input", render);
    el("btnCari").addEventListener("click", render);
    el("chips").addEventListener("click", function (e) {
      var b = e.target.closest(".chip");
      if (!b) return;
      kategori = b.getAttribute("data-kat");
      kategoriAwal = [];
      sinkronUrl();
      renderChips();
      render();
    });
    el("grid").addEventListener("click", function (e) {
      var b = e.target.closest(".card");
      if (b && b.getAttribute("data-slug")) location.href = "/game?slug=" + encodeURIComponent(b.getAttribute("data-slug"));
    });
    el("btnMuat").addEventListener("click", tambah);
    muat();
  });
})();
