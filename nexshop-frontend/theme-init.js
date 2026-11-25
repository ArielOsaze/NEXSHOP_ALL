(() => {
    // Terapkan tema SEBELUM halaman dirender, biar tidak ada kedipan putih.
    function apply(theme, isAdmin) {
        document.documentElement.dataset.theme = theme;
        document.documentElement.setAttribute("data-theme", theme);
        document.documentElement.classList.toggle("dark", theme === "dark");

        // Bootstrap 5.3 harus mengikuti tema agar utility admin tidak tetap terang.
        if (isAdmin) document.documentElement.setAttribute("data-bs-theme", theme);
    }

    function readCookie(name) {
        const prefix = `${encodeURIComponent(name)}=`;
        const match = document.cookie.split("; ").find((item) => item.startsWith(prefix));
        return match ? decodeURIComponent(match.slice(prefix.length)) : null;
    }

    const path = (location && location.pathname) ? location.pathname : "";
    const isAdmin = path.includes("/admin/") || path.startsWith("/admin");
    const terangPaksa = path.startsWith("/marketplace")
        || path.startsWith("/portal-reseller")
        || path === "/berita" || path.startsWith("/berita/")
        || path === "/berita-artikel" || path.startsWith("/berita-artikel")
        || path === "/berita-indeks" || path.startsWith("/berita-indeks")
        || path === "/redaksi" || path.startsWith("/redaksi")
        || path === "/pasang-iklan" || path.startsWith("/pasang-iklan");

    if (terangPaksa) {
        apply("light", false);
        return;
    }

    try {
        if (!isAdmin) {
            // Situs publik hanya punya tema terang; preferensi "dark" lama tidak dipakai lagi.
            apply("light", false);
            return;
        }
        const saved = localStorage.getItem("nexshop-admin-theme");
        apply(saved === "light" ? "light" : "dark", true);
    } catch {
        apply(isAdmin ? "dark" : "light", isAdmin);
    }
})();
