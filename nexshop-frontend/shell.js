/* Shell global NexShop: tema terang/gelap + bottom navigation mobile. */
(function () {
  "use strict";

  var KUNCI = "nexshop-public-theme";

  function temaAwal() {
    try {
      var t = localStorage.getItem(KUNCI);
      if (t === "dark" || t === "light") return t;
      t = document.cookie.split("; ").find(function (item) {
        return item.indexOf("nexshop_user_theme=") === 0;
      });
      if (t) {
        t = decodeURIComponent(t.split("=").slice(1).join("="));
        if (t === "dark" || t === "light") return t;
      }
    } catch (e) { /* localStorage bisa diblokir */ }
    return "light";
  }

  function ikonTema(t) {
    return t === "dark"
      ? '<svg class="nx-theme-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>'
      : '<svg class="nx-theme-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z"/></svg>';
  }

  function pasangTema(t, simpan) {
    document.documentElement.setAttribute("data-theme", t);
    if (simpan) {
      try {
        localStorage.setItem(KUNCI, t);
        document.cookie = `nexshop_user_theme=${encodeURIComponent(t)}; Path=/; Max-Age=31536000; SameSite=Lax`;
      } catch (e) { /* abaikan */ }
    }
    var btn = document.getElementById("nx-theme");
    if (btn) {
      btn.setAttribute("aria-label", t === "dark" ? "Mode terang" : "Mode gelap");
      btn.innerHTML = ikonTema(t);
    }
  }

  function tombolTema() {
    var path = location.pathname;
    var terangPaksa = path.startsWith("/marketplace") || path === "/berita" || path.startsWith("/berita/") || path === "/pasang-iklan" || path.startsWith("/portal-reseller");
    if (terangPaksa) return;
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
    pasangTema(document.documentElement.getAttribute("data-theme") || temaAwal(), false);
  }

  function bottomNav() {
    if (document.querySelector(".nx-bottom-nav")) return;
    var halaman = (location.pathname.replace(/\/$/, "") || "/");
    var item = [
      ["/", "Beranda", '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V10Z"/>'],
      ["/marketplace", "Marketplace", '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'],
      ["/riwayat", "Pesanan", '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/>'],
      ["/login", "Akun", '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>']
    ];
    var nav = document.createElement("nav");
    nav.className = "nx-bottom-nav";
    nav.setAttribute("aria-label", "Navigasi utama mobile");
    nav.innerHTML = item.map(function (x) {
      var aktif = halaman === x[0] || (x[0] !== "/" && halaman.indexOf(x[0]) === 0);
      return '<a href="' + x[0] + '"' + (aktif ? ' aria-current="page"' : "") + '><span class="nx-bottom-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + x[2] + "</svg></span>" + x[1] + "</a>";
    }).join("");
    document.body.appendChild(nav);
  }

  document.addEventListener("DOMContentLoaded", function () {
    pasangTema(document.documentElement.getAttribute("data-theme") || temaAwal(), false);
    tombolTema();
    bottomNav();
  });
})();
