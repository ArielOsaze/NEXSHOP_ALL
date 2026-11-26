/* Section per kategori ala portal berita besar (Tempo/Kompas). */
(function () {
  "use strict";
  var API = "/api";
  var KATEGORI = ["Gaming", "Teknologi", "Esports"];
  var anchor = document.getElementById("articlesGrid");
  if (!anchor) return;
  var sectionLama = anchor.closest("section");
  if (!sectionLama) return;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function tanggal(v) {
    if (!v) return "";
    try { return new Date(v).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return ""; }
  }
  function kartu(a) {
    var gambar = a.thumbnail || a.image || a.cover || "/images/news-fallback/gaming.jpg";
    return '<a class="article-card nws-cat-card" href="/berita/' + encodeURIComponent(a.slug) + '">' +
      '<div class="article-card__media"><img src="' + esc(gambar) + '" alt="" loading="lazy" decoding="async"></div>' +
      '<span class="article-cat-badge">' + esc(a.category || a.kategori || "") + '</span>' +
      '<h3 class="card-title">' + esc(a.title) + '</h3>' +
      '<p class="card-meta">' + tanggal(a.published_at || a.created_at) + '</p></a>';
  }

  fetch(API + "/news/articles?limit=40")
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      var semua = (d && (d.data || d.items)) || [];
      var html = KATEGORI.map(function (k) {
        var cocok = semua.filter(function (a) {
          return String(a.category || a.kategori || "").toLowerCase() === k.toLowerCase();
        }).slice(0, 3);
        if (cocok.length < 3) {
          var lain = semua.filter(function (a) { return cocok.indexOf(a) === -1; }).slice(0, 3 - cocok.length);
          cocok = cocok.concat(lain);
        }
        if (!cocok.length) return "";
        return '<section class="nws-cat-section" aria-label="' + esc(k) + '">' +
          '<div class="nws-cat-head"><h2>' + esc(k) + '</h2>' +
          '<a href="/berita-indeks?kategori=' + encodeURIComponent(k) + '">Artikel lainnya ›</a></div>' +
          '<div class="nws-cat-grid">' + cocok.map(kartu).join("") + '</div></section>';
      }).join("");
      if (html) sectionLama.insertAdjacentHTML("beforebegin", html);
    })
    .catch(function () {});
})();
