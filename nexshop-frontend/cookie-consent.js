(function () {
    "use strict";

    const CONSENT_COOKIE = "nexshop_cookie_consent";
    const CONSENT_STORAGE = "nexshop_cookie_consent";
    const THEME_COOKIE = "nexshop_user_theme";
    const CONSENT_ALL = "v1.all";
    const CONSENT_ESSENTIAL = "v1.essential";
    const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

    function readCookie(name) {
        const prefix = `${encodeURIComponent(name)}=`;
        const part = document.cookie.split("; ").find((item) => item.startsWith(prefix));
        return part ? decodeURIComponent(part.slice(prefix.length)) : null;
    }

    function writeCookie(name, value, maxAge) {
        const secure = location.protocol === "https:" ? "; Secure" : "";
        document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
    }

    function deleteCookie(name) {
        writeCookie(name, "", 0);
    }

    function getConsent() {
        const cookieValue = readCookie(CONSENT_COOKIE);
        if (cookieValue === CONSENT_ALL || cookieValue === CONSENT_ESSENTIAL) return cookieValue;

        // Beberapa browser/webview memblokir cookie persisten walau localStorage
        // tetap tersedia. Simpan pilihan esensial ini di kedua tempat agar banner
        // tidak muncul ulang di setiap halaman.
        try {
            const storedValue = localStorage.getItem(CONSENT_STORAGE);
            if (storedValue === CONSENT_ALL || storedValue === CONSENT_ESSENTIAL) {
                writeCookie(CONSENT_COOKIE, storedValue, ONE_YEAR_SECONDS);
                return storedValue;
            }
        } catch {
            // Tetap gunakan cookie jika storage browser diblokir.
        }
        return null;
    }

    function saveConsent(value) {
        writeCookie(CONSENT_COOKIE, value, ONE_YEAR_SECONDS);
        try {
            localStorage.setItem(CONSENT_STORAGE, value);
        } catch {
            // Cookie sudah cukup pada browser yang memblokir storage.
        }
    }

    function preferencesAllowed() {
        return getConsent() === CONSENT_ALL;
    }

    function syncThemePreference() {
        if (!preferencesAllowed()) {
            deleteCookie(THEME_COOKIE);
            try {
                localStorage.removeItem("nexshop-public-theme");
            } catch {
                // Cookie tetap bisa dikelola walau storage browser diblokir.
            }
            return;
        }
        const theme = document.documentElement.dataset.theme === "light" ? "light" : "dark";
        writeCookie(THEME_COOKIE, theme, ONE_YEAR_SECONDS);
    }

    /**
     * Muat gaya banner dari berkas eksternal.
     *
     * Sebelumnya gaya disuntikkan sebagai <style> lewat JavaScript. Blok
     * seperti itu TIDAK punya hash di CSP, jadi selalu diblokir peramban dan
     * banner tampil tanpa gaya apa pun. Berkas eksternal tidak butuh hash.
     */
    function addStyles() {
        if (document.getElementById("nexshopCookieStyles")) return;
        const link = document.createElement("link");
        link.id = "nexshopCookieStyles";
        link.rel = "stylesheet";
        // Versi diambil dari <script> cookie-consent.js itu sendiri, BUKAN
            // ditulis tetap di sini.
            //
            // MASALAHNYA: versi yang ditulis tetap tidak bisa dijangkau oleh
            // scripts/bump-cache-buster.js (yang hanya menyunting HTML). Jadi
            // kalau cookie-consent.css diubah, URL-nya tetap sama dan browser
            // terus memakai CSS LAMA sampai 30 hari (nginx mengirim
            // `immutable`). Gejalanya: banner cookie muncul tanpa gaya.
            //
            // Dengan membaca versi dari src skrip, keduanya selalu sejalan:
            // bump satu kali -> skrip DAN css dapat versi baru.
            const skripIni = document.currentScript
                || [...document.querySelectorAll('script[src*="cookie-consent.js"]')].pop();
            const versi = (() => {
                try {
                    const cocok = String(skripIni && skripIni.src || "").match(/[?&]v=([^&]+)/);
                    return cocok ? cocok[1] : "";
                } catch { return ""; }
            })();
            link.href = "/cookie-consent.css" + (versi ? "?v=" + encodeURIComponent(versi) : "");
        document.head.appendChild(link);
    }

    function buildUi() {
        addStyles();

        const banner = document.createElement("section");
        banner.className = "nexshop-cookie-banner";
        banner.setAttribute("role", "dialog");
        banner.setAttribute("aria-modal", "false");
        banner.setAttribute("aria-labelledby", "nexshopCookieTitle");
        banner.setAttribute("aria-describedby", "nexshopCookieDescription");
        banner.innerHTML = `
            <h2 id="nexshopCookieTitle">Pilihan cookie kamu</h2>
            <p id="nexshopCookieDescription">NexShop memakai cookie esensial agar situs berfungsi. Dengan izinmu, cookie preferensi juga mengingat tema tampilan. Saat ini kami tidak memasang cookie analitik atau iklan.</p>
            <div class="nexshop-cookie-actions">
                <button type="button" class="nexshop-cookie-button" data-cookie-choice="essential">Hanya Esensial</button>
                <button type="button" class="nexshop-cookie-button nexshop-cookie-button--primary" data-cookie-choice="all">Terima Semua</button>
            </div>
        `;

        function showBanner() {
            banner.hidden = false;
            // Fokuskan BANNER-nya, bukan tombol tertentu.
            //
            // Sebelumnya tombol "Terima Semua" difokuskan otomatis, sehingga
            // ia terlihat lebih menonjol daripada "Hanya Esensial" — bukan
            // karena gayanya, tapi karena menerima fokus. Itu mendorong
            // pengguna memilih "terima semua" hanya karena tombolnya menyala.
            // Pilihan menolak harus sama mudahnya.
            //
            // tabindex="-1" membuat banner bisa difokuskan tanpa masuk urutan
            // Tab, jadi pengguna keyboard tetap tahu banner muncul.
            banner.setAttribute("tabindex", "-1");
            banner.focus({ preventScroll: true });
        }

        function hideBanner() {
            banner.hidden = true;
        }

        banner.addEventListener("click", (event) => {
            const choice = event.target.closest("[data-cookie-choice]")?.dataset.cookieChoice;
            if (!choice) return;
            saveConsent(choice === "all" ? CONSENT_ALL : CONSENT_ESSENTIAL);
            document.documentElement.dataset.cookieConsent = choice;
            syncThemePreference();
            hideBanner();
        });
        document.body.append(banner);

        // Tampilan tombol harus sama di semua halaman. Beberapa stylesheet
        // portal memaksa warna lewat !important + specificity tinggi, jadi
        // nilai netral dipasang inline (diizinkan style-src-attr).
        banner.querySelectorAll(".nexshop-cookie-button").forEach((btn) => {
            btn.style.setProperty("background", "#fff", "important");
            btn.style.setProperty("color", "#1e293b", "important");
            btn.style.setProperty("-webkit-text-fill-color", "#1e293b", "important");
            btn.style.setProperty("border-color", "#94a3b8", "important");
        });
        if (getConsent()) hideBanner();
        else showBanner();

        return { showBanner };
    }

    function initialize() {
        const current = getConsent();
        document.documentElement.dataset.cookieConsent = current === CONSENT_ALL ? "all" : current === CONSENT_ESSENTIAL ? "essential" : "unset";
        const ui = buildUi();

        const observer = new MutationObserver((mutations) => {
            if (mutations.some((mutation) => mutation.attributeName === "data-theme")) syncThemePreference();
        });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
        if (current) syncThemePreference();

        window.NexShopCookies = Object.freeze({
            getConsent,
            open: ui.showBanner,
            preferencesAllowed,
            reset: function () {
                deleteCookie(CONSENT_COOKIE);
                deleteCookie(THEME_COOKIE);
                try {
                    localStorage.removeItem(CONSENT_STORAGE);
                } catch {
                    // Tidak ada yang perlu dilakukan jika storage diblokir.
                }
                document.documentElement.dataset.cookieConsent = "unset";
                ui.showBanner();
            }
        });
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true });
    else initialize();
})();
