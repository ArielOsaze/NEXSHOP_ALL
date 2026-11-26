/* Section kategori ala Tempo + gambar nyata & kredit. */
(function () {
  "use strict";
  var API = "/api";
  var KATEGORI = ["Gaming", "Teknologi", "Esports"];
  var anchor = document.getElementById("articlesGrid");
  if (!anchor) return;
  var sectionLama = anchor.closest("section");
  if (!sectionLama) return;
  var poolGambar = {};

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function tanggal(v) {
    if (!v) return "";
    try { return new Date(v).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return ""; }
  }
  function gambar(a) {
    return a.image_url || a.thumbnail || a.image || "";
  }
  function kredit(a) {
    return a.image_credit || (a.image_url ? "Foto: dokumentasi NexShop" : "");
  }
  function fallback(kategori) {
    var list = poolGambar[kategori] || [];
    return list[0] || "/images/news-fallback/gaming.jpg";
  }

  function lead(a, kategori) {
    var img = gambar(a) || fallback(kategori);
    return '<a class="nws-cat-lead" href="/berita/' + encodeURIComponent(a.slug) + '">' +
      '<div class="nws-cat-lead__media"><img src="' + esc(img) + '" alt="' + esc(a.image_alt || a.title) + '" loading="lazy" decoding="async" data-kategori="' + esc(kategori) + '"></div>' +
      '<span class="nws-credit">' + esc(kredit(a)) + '</span>' +
      '<span class="article-cat-badge">' + esc(a.category || a.kategori || "") + '</span>' +
      '<h3>' + esc(a.title) + '</h3>' +
      '<p>' + esc(a.excerpt || "") + '</p>' +
      '<small>' + tanggal(a.published_at || a.created_at) + '</small></a>';
  }
  function item(a, kategori) {
    var img = gambar(a) || fallback(kategori);
    return '<a class="nws-cat-item" href="/berita/' + encodeURIComponent(a.slug) + '">' +
      '<div class="nws-cat-item__media"><img src="' + esc(img) + '" alt="' + esc(a.image_alt || a.title) + '" loading="lazy" decoding="async" data-kategori="' + esc(kategori) + '"></div>' +
      '<div><b>' + esc(a.title) + '</b><small>' + tanggal(a.published_at || a.created_at) + '</small></div></a>';
  }

  fetch(API + "/news/articles?limit=40")
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      var semua = (d && (d.data || d.items)) || [];
      semua.forEach(function (a) {
        var k = String(a.category || a.kategori || "");
        if (!a.image_url) return;
        poolGambar[k] = poolGambar[k] || [];
        if (poolGambar[k].indexOf(a.image_url) === -1) poolGambar[k].push(a.image_url);
      });

      var html = KATEGORI.map(function (k) {
        var cocok = semua.filter(function (a) {
          return String(a.category || a.kategori || "").toLowerCase() === k.toLowerCase();
        }).slice(0, 4);
        if (cocok.length < 4) {
          var lain = semua.filter(function (a) { return cocok.indexOf(a) === -1; }).slice(0, 4 - cocok.length);
          cocok = cocok.concat(lain);
        }
        if (!cocok.length) return "";
        return '<section class="nws-cat-section" aria-label="' + esc(k) + '">' +
          '<div class="nws-cat-head"><h2>' + esc(k) + '</h2>' +
          '<a href="/berita-indeks?kategori=' + encodeURIComponent(k) + '">Artikel lainnya ›</a></div>' +
          '<div class="nws-cat-body">' + lead(cocok[0], k) +
          '<div class="nws-cat-list">' + cocok.slice(1).map(function (a) { return item(a, k); }).join("") + '</div></div></section>';
      }).join("");

      if (!html) return;
      sectionLama.insertAdjacentHTML("beforebegin", html);

      // Ganti gambar yang gagal dengan gambar relevan dari kategori yang sama.
      document.querySelectorAll(".nws-cat-lead__media img, .nws-cat-item__media img").forEach(function (img) {
        img.addEventListener("error", function () {
          var k = img.dataset.kategori || "";
          var src = fallback(k);
          if (img.src.indexOf(src) === -1) {
            img.src = src;
            var lead = img.closest(".nws-cat-lead");
            var kreditEl = lead && lead.querySelector(".nws-credit");
            if (kreditEl) kreditEl.textContent = "Foto: arsip NexShop News";
          }
        });
      });
    })
    .catch(function () {});
})();
