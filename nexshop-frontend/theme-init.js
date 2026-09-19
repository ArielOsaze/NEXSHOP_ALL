(() => {
    // Terapkan tema SEBELUM halaman dirender, biar gak ada kedipan putih.
    function apply(theme, isAdmin) {
        document.documentElement.dataset.theme = theme;
        document.documentElement.setAttribute("data-theme", theme);
        if (theme === "dark") document.documentElement.classList.add("dark");
        else document.documentElement.classList.remove("dark");

        // Dashboard admin dibangun di atas Bootstrap 5.3. Tanpa atribut
        // data-bs-theme, Bootstrap tetap nganggep halamannya mode terang --
        // jadi semua utility bawaannya (bg-light, table-light, *-subtle,
        // form-control, dropdown, modal, offcanvas) tetap ngerender warna
        // terang di atas panel gelap. Itu yang bikin bar aksi massal dan
        // header tabel nongol sebagai balok putih yang nabrak tema.
        if (isAdmin) document.documentElement.setAttribute("data-bs-theme", theme);
    }

    function readCookie(name) {
        const prefix = `${encodeURIComponent(name)}=`;
        const match = document.cookie.split("; ").find((item) => item.startsWith(prefix));
        return match ? decodeURIComponent(match.slice(prefix.length)) : null;
    }

    try {
        const path = (location && location.pathname) ? location.pathname : "";
        const isAdmin = path.includes("/admin/") || path.startsWith("/admin");
        // Marketplace punya identitas TERANG sendiri (kertas terang + biru),
        // berbeda dari halaman lain yang gelap. Karena itu ia memakai KUNCI
        // SENDIRI: kalau ikut kunci situs, hampir semua pengunjung membawa
        // preferensi gelap dari halaman topup dan marketplace selalu tampil
        // gelap -- persis yang membuat tema terangnya tidak pernah terlihat.
        const isMarketplace = path.startsWith("/marketplace");
        const key = isAdmin ? "nexshop-admin-theme"
            : isMarketplace ? "nexshop-marketplace-theme"
            : "nexshop-public-theme";
        const storedTheme = localStorage.getItem(key);
        const cookieTheme = (!isAdmin && !isMarketplace) ? readCookie("nexshop_user_theme") : null;
        const fallback = isMarketplace ? "light" : "dark";
        const theme = (storedTheme || cookieTheme) === "dark" ? "dark"
            : (storedTheme || cookieTheme) === "light" ? "light"
            : fallback;
        apply(theme, isAdmin);
    } catch {
        apply("dark", true);
    }
})();
