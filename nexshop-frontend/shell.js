/* Shell global NexShop: tema terang/gelap + bottom navigation mobile. */
(function () {
  "use strict";

  var KUNCI = "nexshop_user_theme";

  function temaAwal() {
    try {
      var t = localStorage.getItem(KUNCI);
      if (t === "dark" || t === "light") return t;
    } catch (e) { /* localStorage bisa diblokir */ }
    return "light";
  }

  function pasangTema(t) {
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem(KUNCI, t); } catch (e) { /* abaikan */ }
    var btn = document.getElementById("nx-theme");
    if (btn) {
      btn.setAttribute("aria-label", t === "dark" ? "Mode terang" : "Mode gelap");
      btn.textContent = t === "dark" ? "☀" : "☾";
    }
  }

  function tombolTema() {
    var top = document.querySelector(".top-in, .header-inner, header .wrap");
    if (!top || document.getElementById("nx-theme")) return;
    var btn = document.createElement("button");
    btn.id = "nx-theme";
    btn.type = "button";
    btn.className = "nx-theme-btn";
    btn.addEventListener("click", function () {
      var kini = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      pasangTema(kini);
    });
    var cta = top.querySelector(".top-cta, .header-actions");
    if (cta) top.insertBefore(btn, cta);
    else top.appendChild(btn);
    pasangTema(document.documentElement.getAttribute("data-theme") || temaAwal());
  }

  function bottomNav() {
    if (document.querySelector(".nx-bottom-nav")) return;
    var halaman = (location.pathname.replace(/\/$/, "") || "/");
    var item = [
      ["/", "Beranda", "⌂"],
      ["/marketplace", "Marketplace", "▤"],
      ["/riwayat", "Pesanan", "☰"],
      ["/login", "Akun", "◍"]
    ];
    var nav = document.createElement("nav");
    nav.className = "nx-bottom-nav";
    nav.setAttribute("aria-label", "Navigasi utama mobile");
    nav.innerHTML = item.map(function (x) {
      var aktif = halaman === x[0] || (x[0] !== "/" && halaman.indexOf(x[0]) === 0);
      return '<a href="' + x[0] + '"' + (aktif ? ' aria-current="page"' : "") + '><span aria-hidden="true">' + x[2] + "</span>" + x[1] + "</a>";
    }).join("");
    document.body.appendChild(nav);
  }

  document.addEventListener("DOMContentLoaded", function () {
    pasangTema(document.documentElement.getAttribute("data-theme") || temaAwal());
    tombolTema();
    bottomNav();
  });
})();
