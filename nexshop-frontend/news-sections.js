/* Section kategori ala Tempo: 1 berita besar + 3 headline kanan, kontainer tengah. */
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
  function gambar(a) { return a.thumbnail || a.image || a.cover || "/images/news-fallback/gaming.jpg"; }

  function lead(a) {
    return '<a class="nws-cat-lead" href="/berita/' + encodeURIComponent(a.slug) + '">' +
      '<div class="nws-cat-lead__media"><img src="' + esc(gambar(a)) + '" alt="" loading="lazy" decoding="async"></div>' +
      '<span class="article-cat-badge">' + esc(a.category || a.kategori || "") + '</span>' +
      '<h3>' + esc(a.title) + '</h3>' +
      '<p>' + esc(a.excerpt || "") + '</p>' +
      '<small>' + tanggal(a.published_at || a.created_at) + '</small></a>';
  }
  function item(a) {
    return '<a class="nws-cat-item" href="/berita/' + encodeURIComponent(a.slug) + '">' +
      '<div class="nws-cat-item__media"><img src="' + esc(gambar(a)) + '" alt="" loading="lazy" decoding="async"></div>' +
      '<div><b>' + esc(a.title) + '</b><small>' + tanggal(a.published_at || a.created_at) + '</small></div></a>';
  }

  fetch(API + "/news/articles?limit=40")
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      var semua = (d && (d.data || d.items)) || [];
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
          '<div class="nws-cat-body">' + lead(cocok[0]) +
          '<div class="nws-cat-list">' + cocok.slice(1).map(item).join("") + '</div></div></section>';
      }).join("");
      if (html) sectionLama.insertAdjacentHTML("beforebegin", html);
    })
    .catch(function () {});
})();
