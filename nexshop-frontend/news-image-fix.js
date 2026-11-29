/* Ganti gambar berita yang gagal dimuat dengan sampul kategori statis.

   Sebelumnya skrip ini memuat 60 gambar artikel sekaligus di awal halaman
   untuk membangun "pool" pengganti — 6 MB transfer hanya untuk cadangan yang
   mungkin tidak pernah dipakai. Sekarang cadangan pertama adalah berkas
   statis /images/news-fallback/<kategori>.jpg yang selalu ada; pool dari
   artikel lain baru diambil kalau sampul kategori itu pun tidak tersedia. */
(function () {
  "use strict";
  var KATEGORI = ["teknologi", "esports", "gaming", "olahraga", "internasional", "ekonomi", "kesehatan", "nasional", "hiburan"];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fallbackKategori(kat) {
    var k = String(kat || "").toLowerCase().trim();
    return "/images/news-fallback/" + (KATEGORI.indexOf(k) !== -1 ? k : "umum") + ".jpg";
  }

  function kreditUntuk(img, teks) {
    var kartu = img.closest("a, article, .article-card, .nws-cat-item, .nws-cat-lead");
    if (!kartu || kartu.querySelector(".nws-credit")) return;
    var el = document.createElement("span");
    el.className = "nws-credit";
    el.textContent = teks;
    var media = img.closest("figure, .article-card__media, .nws-cat-lead__media, .nws-cat-item__media, picture");
    if (media && media.parentNode) media.parentNode.insertBefore(el, media.nextSibling);
    else kartu.appendChild(el);
  }

  function ganti(img) {
    if (img.dataset.nxFixed) return;
    img.dataset.nxFixed = "1";
    var kartu = img.closest("a, article");
    var kategori = img.getAttribute("data-kategori") || (kartu && kartu.getAttribute("data-category")) || "";
    var tujuan = fallbackKategori(kategori);
    // Jangan ganti dengan URL yang sama (kalau gambar fallback itu sendiri rusak).
    if (img.getAttribute("src") !== tujuan) {
      img.src = tujuan;
      img.removeAttribute("data-fallback");
      kreditUntuk(img, "Foto: dokumentasi NexShop");
    }
  }

  document.addEventListener("error", function (e) {
    var img = e.target;
    if (!img || img.tagName !== "IMG") return;
    if (img.closest(".nexbot-widget, .article-hero-img-wrap, .related-img")) return;
    ganti(img);
  }, true);

  // Gambar yang sudah "selesai" tapi tidak pernah termuat (mis. respons HTML
  // 200) juga harus diganti. Diperiksa hanya untuk gambar yang sudah masuk
  // viewport — bukan seluruh halaman sekaligus.
  function periksa(img) {
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) ganti(img);
  }

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          periksa(entry.target);
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "200px" });
    document.querySelectorAll("img").forEach(function (img) { io.observe(img); });
    new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        m.addedNodes && m.addedNodes.forEach(function (n) {
          if (n.nodeType === 1) {
            if (n.tagName === "IMG") io.observe(n);
            else n.querySelectorAll && n.querySelectorAll("img").forEach(function (i) { io.observe(i); });
          }
        });
      });
    }).observe(document.documentElement, { childList: true, subtree: true });
  } else {
    window.addEventListener("load", function () {
      document.querySelectorAll("img").forEach(periksa);
    });
  }
})();
