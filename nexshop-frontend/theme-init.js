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
        // Marketplace memakai tema TERANG SAJA dan tidak punya pilihan tema.
        // Jadi ia tidak membaca preferensi apa pun: tidak dari kunci situs
        // (halaman lain default-nya gelap, dan itu pernah memaksa marketplace
        // ikut gelap) dan tidak dari kunci sendiri (pilihannya sudah dihapus).
        const isMarketplace = path.startsWith("/marketplace");
        if (isMarketplace) {
            apply("light", false);
            return;
        }

        // Portal berita (daftar /berita dan artikel /berita/:slug) juga TERANG
        // SAJA, dengan alasan yang sama seperti marketplace: tidak ada tombol
        // tema di halaman itu, jadi tidak ada preferensi yang bisa dihormati.
        // Nilai aksen tema gelap (#22D3EE) hanya mencapai 1,8:1 di atas kertas
        // putih — teksnya tidak terbaca. Dan pembaca yang berpindah dari daftar
        // berita terang ke artikel gelap akan merasa pindah situs.
        if (path === "/berita" || path.startsWith("/berita/")) {
            apply("light", false);
            return;
        }

        const key = isAdmin ? "nexshop-admin-theme" : "nexshop-public-theme";
        // One-time switch to the new admin canvas; subsequent theme choices persist.
        if (isAdmin && !localStorage.getItem("nexshop-admin-workspace-v2")) {
            localStorage.setItem(key, "light");
            localStorage.setItem("nexshop-admin-workspace-v2", "1");
        }
        const storedTheme = localStorage.getItem(key);
        const cookieTheme = !isAdmin ? readCookie("nexshop_user_theme") : null;
        // Portal reseller WAJIB GELAP.
        //
        // SEBELUMNYA di sini ada pengecualian yang memaksa halaman ini TERANG
        // ("desain barunya light mode"). Pemilik toko sudah meminta dark:
        // "kok jadi light theme ... aku kan mau dark aja".
        //
        // Dampak pengecualian lama itu tidak berhenti di warna latar:
        // `auth-security.js` memilih tema widget Turnstile dengan
        // `documentElement.classList.contains("dark")`. Karena halaman ini
        // dipaksa terang, kelas "dark" tidak pernah dipasang, jadi Turnstile
        // selalu dirender PUTIH di tengah kartu gelap.
        //
        // Sekarang: kelas "dark" DIPASANG, jadi Turnstile ikut gelap, dan
        // preferensi tema tersimpan tidak bisa menimpanya.
        const dipaksaGelap = document.documentElement.classList.contains("pr-dark");
        const theme = dipaksaGelap
            ? "dark"
            : ((storedTheme || cookieTheme) === "light" ? "light" : "dark");
        apply(theme, isAdmin);
    } catch {
        apply("dark", true);
    }
})();
