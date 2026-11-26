/* Ganti gambar berita yang gagal/generik dengan foto relevan dari kategori
   yang sama (dari artikel lain), lengkap dengan kredit. */
(function () {
  "use strict";
  var pool = {};
  var siap = false;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  fetch("/api/news/articles?limit=60")
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      var daftar = (d && (d.data || d.items) || []).filter(function (a) { return a.image_url; });
      var sisa = daftar.length;
      if (!sisa) { siap = true; sapu(); return; }
      daftar.forEach(function (a) {
        var uji = new Image();
        uji.onload = function () {
          var k = String(a.category || "").toLowerCase();
          (pool[k] = pool[k] || []).push({ src: a.image_url, credit: a.image_credit || "Foto: dokumentasi NexShop" });
          if (--sisa === 0) { siap = true; sapu(); }
        };
        uji.onerror = function () { if (--sisa === 0) { siap = true; sapu(); } };
        uji.src = a.image_url;
      });
    })
    .catch(function () {});

  function kreditUntuk(img, data) {
    var kartu = img.closest("a, article, .article-card, .nws-cat-item, .nws-cat-lead");
    if (!kartu || kartu.querySelector(".nws-credit")) return;
    var el = document.createElement("span");
    el.className = "nws-credit";
    el.textContent = data.credit;
    var media = img.closest("figure, .article-card__media, .nws-cat-lead__media, .nws-cat-item__media, picture");
    if (media && media.parentNode) media.parentNode.insertBefore(el, media.nextSibling);
    else kartu.appendChild(el);
  }

  function ganti(img) {
    var kartu = img.closest("a, article, .article-card");
    var kategori = (img.getAttribute("data-kategori") || (kartu && kartu.getAttribute("data-category")) || "").toLowerCase();
    var daftar = pool[kategori] || pool[Object.keys(pool)[0]] || [];
    if (!daftar.length) return;
    var pakai = daftar[0];
    for (var i = 0; i < daftar.length; i++) {
      if (img.src.indexOf(daftar[i].src) === -1) { pakai = daftar[i]; break; }
    }
    if (img.src.indexOf(pakai.src) !== -1) return;
    img.src = pakai.src;
    img.removeAttribute("data-fallback");
    kreditUntuk(img, pakai);
  }

  function sapu() {
    if (!siap) return;
    document.querySelectorAll("img").forEach(function (img) {
      if (!img.src) return;
      if (img.src.indexOf("/images/news-fallback/") !== -1) { ganti(img); return; }
      if (img.complete && img.naturalWidth === 0) { ganti(img); }
    });
  }

  document.addEventListener("error", function (e) {
    var img = e.target;
    if (!img || img.tagName !== "IMG") return;
    if (!/\/berita|\/news|\/images\//.test(location.pathname + img.src)) return;
    if (img.src.indexOf("/images/news-fallback/") !== -1) return;
    if (img.dataset.nxFixed) return;
    img.dataset.nxFixed = "1";
    ganti(img);
  }, true);

  new MutationObserver(function () { sapu(); }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("load", sapu);
  [600, 1500, 3000, 5000].forEach(function (t) { setTimeout(sapu, t); });
  window.addEventListener("scroll", function () { sapu(); }, { passive: true });
})();
