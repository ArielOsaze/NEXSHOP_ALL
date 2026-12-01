/* Shell global NexShop: tema terang/gelap + bottom navigation mobile. */
(function () {
  "use strict";

  var KUNCI = "nexshop-public-theme";

  function temaAwal() {
    // Situs publik hanya punya satu tema: terang. Preferensi lama di localStorage diabaikan.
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
    /**
     * Tombol pindah tema dihapus: situs publik hanya punya tema terang.
     *
     * Kalau dibiarkan, shell.js akan menyuntik tombol baru ke header setiap kali `#nx-theme`
     * tidak ada — jadi menghapus tombol dari HTML saja tidak cukup.
     */
    return;
  }

  function bottomNav() {
    if (document.querySelector(".nx-bottom-nav")) return;
    var badan = document.body;
    if (badan && (badan.classList.contains("news-page") || badan.classList.contains("article-shell"))) return;
    var token = "";
    try { token = localStorage.getItem("nexshop-public-token") || localStorage.getItem("token") || ""; } catch (e) {}
    var halaman = (location.pathname.replace(/\/$/, "") || "/");
    var item = [
      ["/", "Beranda", '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V10Z"/>'],
      ["/marketplace", "Marketplace", '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'],
      ["/riwayat", "Pesanan", '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/>'],
      [token ? "/akun" : "/login", "Akun", '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>']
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

/* Sinkronkan header dengan sesi tersimpan di semua halaman.
   Halaman baru (beranda fintech, riwayat, invoice) tidak memuat script.js,
   jadi tanpa ini header tetap menampilkan "Masuk / Daftar" walau sudah login. */
(function () {
  "use strict";
  var KUNCI_TOKEN = "nexshop-public-token";
  var KUNCI_USER = "nexshop_user";

  function token() {
    try { return localStorage.getItem(KUNCI_TOKEN) || localStorage.getItem("token") || ""; } catch (e) { return ""; }
  }
  function user() {
    try { return JSON.parse(localStorage.getItem(KUNCI_USER) || "null"); } catch (e) { return null; }
  }

  function rupiahSingkat(nilai) {
    var n = Number(nilai || 0);
    if (!isFinite(n)) return "";
    if (n >= 1000000) return "Rp" + (n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1).replace(".", ",") + "jt";
    if (n >= 1000) return "Rp" + Math.round(n / 1000) + "rb";
    return "Rp" + n.toLocaleString("id-ID");
  }

  /* Satu identitas saja di header.
     Sebelumnya pill nama, ikon dompet, dan avatar "A" tampil bersamaan —
     tiga elemen untuk satu akun. Sekarang: pill nama = akun, tombol dompet
     = ikon + saldo. */
  function terapkan(u) {
    if (!u) return;
    var nama = String(u.fullname || u.name || u.email || "Akun").trim().split(/\s+/)[0];
    var masuk = document.querySelector('.nx26-header-actions a[href="/login"], .header-actions a[href="/login"], .top-cta a[href="/login"]');
    if (masuk) {
      masuk.textContent = nama;
      masuk.classList.add("nx26-account-btn");
      masuk.setAttribute("href", "/akun");
      masuk.setAttribute("aria-label", "Akun " + (u.fullname || nama));
    }
    // Avatar terpisah dihapus dari markup; kalau halaman lama masih punya,
    // sembunyikan supaya tidak ada dua representasi akun.
    document.querySelectorAll(".nx26-avatar, .header-actions a[aria-label^='Akun ']:not(.nx26-btn)").forEach(function (el) {
      if (el !== masuk) el.hidden = true;
    });
  }

  function tampilkanSaldo(nilai) {
    var kotak = document.getElementById("headerWalletAmount");
    if (!kotak) return;
    var teks = rupiahSingkat(nilai);
    if (!teks) return;
    kotak.textContent = teks;
    kotak.hidden = false;
    var tombol = kotak.closest(".nx26-wallet-btn");
    if (tombol) tombol.setAttribute("aria-label", "NexWallet, saldo " + teks);
  }

  function muatSaldo() {
    if (!token()) return;
    fetch("/api/wallet/me", { headers: { Authorization: "Bearer " + token(), Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && d.wallet) tampilkanSaldo(d.wallet.balance);
      })
      .catch(function () {});
  }

  /* Halaman selain beranda tidak punya tombol dompet di markup. Suntik satu
     tombol ikon (tanpa teks "Dompet" terpisah) sebelum tombol akun. */
  function pasangTombolDompet() {
    var aksi = document.querySelector(".nx26-header-actions, .header-actions, .top-cta");
    if (!aksi || aksi.querySelector(".nx26-wallet-btn")) return;
    var a = document.createElement("a");
    a.className = "nx26-wallet-btn";
    a.href = "/wallet";
    a.id = "headerWallet";
    a.setAttribute("aria-label", "NexWallet");
    a.title = "NexWallet";
    a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 8.5A2.5 2.5 0 0 1 6 6h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2.5 2.5 0 0 1-2.5-2.5z"/><path d="M3.5 9.5h17M15.5 13.5h3"/></svg>'
      + '<span class="nx26-wallet-amount" id="headerWalletAmount" hidden></span>';
    var masuk = aksi.querySelector('a[href="/login"]');
    if (masuk) aksi.insertBefore(a, masuk);
    else aksi.appendChild(a);
  }

  function sinkron() {
    var badan = document.body;
    if (badan && (badan.classList.contains("news-page") || badan.classList.contains("article-shell"))) return;
    pasangTombolDompet();
    if (!token()) return;
    var u = user();
    if (u) { terapkan(u); muatSaldo(); return; }
    fetch("/api/users/me", { headers: { Authorization: "Bearer " + token(), Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var profil = d && (d.user || d.data || d);
        if (profil && (profil.email || profil.fullname)) {
          try { localStorage.setItem(KUNCI_USER, JSON.stringify(profil)); } catch (e) {}
          terapkan(profil);
        }
        muatSaldo();
      })
      .catch(function () {});
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sinkron);
  else sinkron();
})();
