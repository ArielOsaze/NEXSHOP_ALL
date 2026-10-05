(function () {
    "use strict";

    const cleanToFile = Object.freeze({
        "/berita": "/berita.html",
        "/marketplace": "/marketplace.html",
        "/reseller": "/reseller.html",
        "/portal-reseller": "/portal-reseller.html",
        "/docs-reseller": "/docs-reseller.html",
        "/login": "/login.html",
        "/admin/login": "/admin/login.html",
        "/admin/dashboard": "/admin/dashboard.html"
    });
    const fileToClean = Object.freeze(
        Object.fromEntries(Object.entries(cleanToFile).map(([clean, file]) => [file, clean]))
    );

    const path = window.location.pathname.replace(/\/$/, "") || "/";
    const cleanPath = fileToClean[path];
    const serverNativeCleanPaths = new Set(["/admin/login", "/admin/dashboard"]);

    // Konfigurasi Nginx lama masih melayani file .html secara langsung. Begitu
    // dokumennya sudah benar, sembunyikan ekstensi tanpa membuat navigation baru
    // agar tombol Back browser tetap bekerja seperti biasa.
    if (cleanPath) {
        window.history.replaceState(window.history.state, "", cleanPath + window.location.search + window.location.hash);
        return;
    }

    // Login/dashboard admin memang dilayani langsung oleh exact location
    // Nginx. Halaman ini sengaja tidak punya canonical SEO karena privat;
    // menebak dari canonical yang kosong akan membuat loop clean URL ↔ .html.
    if (serverNativeCleanPaths.has(path)) return;

    const fallbackFile = cleanToFile[path];
    if (!fallbackFile) return;

    // Pada Nginx baru, clean URL sudah mengirim dokumen dengan canonical yang
    // sama sehingga tidak perlu melakukan apa pun. Jika yang terkirim justru
    // homepage (fallback deployment lama), muat file tujuan satu kali.
    const canonical = document.querySelector('link[rel="canonical"]');
    let canonicalPath = "";
    try {
        canonicalPath = canonical ? new URL(canonical.href, window.location.origin).pathname.replace(/\/$/, "") || "/" : "";
    } catch (_) {
        canonicalPath = "";
    }

    // JANGAN memuat ulang kalau halaman tidak punya canonical sama sekali.
    //
    // Sebelumnya canonical yang kosong dianggap "tidak cocok" sehingga
    // halaman yang lupa memasang canonical memuat ulang tanpa henti:
    //   /login -> replace("/login.html") -> nginx 301 -> /login -> ...
    // Terukur 997 muat ulang dalam 10 detik; halaman tidak pernah selesai
    // dimuat dan widget verifikasi keamanan tidak pernah muncul.
    //
    // Canonical yang kosong berarti "halaman ini tidak menyatakan versi
    // kanoniknya", bukan "halaman ini salah alamat". Diam adalah pilihan
    // yang aman.
    if (canonicalPath && canonicalPath !== path) {
        // Jaring pengaman: kalau pemuatan ulang ini sudah pernah dicoba di
        // sesi yang sama, JANGAN ulangi. Tanpa batas ini, satu kekeliruan
        // canonical bisa membuat halaman memuat ulang tanpa henti dan
        // menghabiskan kuota server untuk semua orang.
        let sudahPernah = false;
        try {
            sudahPernah = sessionStorage.getItem("nx-clean-url-dialihkan") === path;
        } catch (_) {
            sudahPernah = false;
        }
        if (sudahPernah) return;
        try {
            sessionStorage.setItem("nx-clean-url-dialihkan", path);
        } catch (_) { /* mode privat: abaikan */ }
        window.location.replace(fallbackFile + window.location.search + window.location.hash);
    }
})();
