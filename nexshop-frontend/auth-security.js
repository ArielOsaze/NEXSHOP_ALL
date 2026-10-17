/* Shared authentication security UI for NexShop's static pages.
 * Turnstile site keys are public by design; verification remains server-side.
 */
(function () {
    "use strict";

    const API_BASE = "/api";
    const AUTH_REQUEST_TIMEOUT_MS = 10000;
    const TURNSTILE_LOAD_TIMEOUT_MS = 12000;
    const widgets = new Map();
    let configPromise;
    let scriptPromise;

    function fetchWithTimeout(url, options = {}, timeoutMs = AUTH_REQUEST_TIMEOUT_MS) {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
        return fetch(url, { ...options, signal: controller.signal }).finally(() => window.clearTimeout(timeoutId));
    }

    async function getConfig() {
        if (!configPromise) {
            configPromise = fetchWithTimeout(`${API_BASE}/auth/public-config`, { credentials: "same-origin" })
                .then((response) => response.ok ? response.json() : { __unavailable: true })
                .catch(() => ({ __unavailable: true }));
        }
        return configPromise;
    }

    function loadTurnstile() {
        if (window.turnstile) return Promise.resolve(window.turnstile);
        if (!scriptPromise) {
            scriptPromise = new Promise((resolve, reject) => {
                const script = document.createElement("script");
                let timeoutId;
                const finish = (error, value) => {
                    window.clearTimeout(timeoutId);
                    script.removeEventListener("load", onLoad);
                    script.removeEventListener("error", onError);
                    if (error) {
                        scriptPromise = null;
                        reject(error);
                    } else {
                        resolve(value);
                    }
                };
                const onLoad = () => window.turnstile
                    ? finish(null, window.turnstile)
                    : finish(new Error("Turnstile tidak tersedia"));
                const onError = () => finish(new Error("Gagal memuat verifikasi keamanan"));
                script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
                script.async = true;
                script.addEventListener("load", onLoad, { once: true });
                script.addEventListener("error", onError, { once: true });
                timeoutId = window.setTimeout(() => finish(new Error("Gagal memuat verifikasi keamanan dalam batas waktu")), TURNSTILE_LOAD_TIMEOUT_MS);
                document.head.append(script);
            });
        }
        return scriptPromise;
    }

    function setStatus(statusEl, message) {
        if (!statusEl) return;
        statusEl.textContent = message || "";
        statusEl.classList.toggle("hidden", !message);
    }

    async function mountCaptcha(name, containerId, statusId, { allowUnconfigured = false } = {}) {
        const container = document.getElementById(containerId);
        const status = document.getElementById(statusId);
        if (!container) return;
        // Skrip pihak ketiga baru dimuat kalau widget benar-benar dipakai.

        // ── Pemantau: apakah widget BENAR-BENAR muncul? ──────────────────
        //
        // MASALAH NYATA: widget bisa gagal dirender tanpa error yang terlihat
        // (Cloudflare menolak site key untuk domain ini, atau jaringan
        // memblokir challenges.cloudflare.com). User cuma melihat KOTAK
        // KOSONG tanpa penjelasan, lalu mengira halamannya rusak.
        //
        // Pemantau ini menunggu iframe widget muncul dalam batas waktu. Kalau
        // tidak muncul, ia memberi tahu user APA YANG TERJADI dan bahwa
        // mereka tetap bisa lanjut -- bukan diam-diam gagal.
        //
        // Ini penting karena server sudah dikonfigurasi TURNSTILE_REQUIRED=false,
        // jadi login memang TIDAK diblokir saat verifikasi tidak tersedia.
        const pantauWidget = (wadah, statusEl) => {
            const batasMs = 12000;
            const mulai = Date.now();
            const timer = window.setInterval(() => {
                const adaIframe = !!wadah.querySelector("iframe");
                if (adaIframe) {
                    window.clearInterval(timer);
                    setStatus(statusEl, "");
                    return;
                }
                if (Date.now() - mulai > batasMs) {
                    window.clearInterval(timer);
                    // Pesan jujur + menenangkan: verifikasi tidak tersedia,
                    // tapi login TIDAK diblokir.
                    setStatus(statusEl, "Verifikasi keamanan tidak dapat dimuat di perangkat ini. Kamu tetap bisa masuk -- lanjutkan mengisi email dan password.");
                }
            }, 600);
        };
        const config = await getConfig();
        if (config.__unavailable) {
            container.hidden = true;
            setStatus(status, "Verifikasi keamanan tidak dapat terhubung. Muat ulang halaman lalu coba lagi.");
            widgets.set(name, { widgetId: null, token: "", configured: false, unavailable: true, status });
            return;
        }
        // Turnstile TIDAK diwajibkan server (TURNSTILE_REQUIRED=false), dan
        // tanpa secret server juga tidak bisa memverifikasi token. Memasang
        // widget tetap berarti mengunduh skrip pihak ketiga, menunggu 12 detik,
        // lalu menampilkan kotak "Verification failed" + peringatan merah di
        // tengah formulir login -- padahal login memang boleh tanpa captcha.
        //
        // Jadi: kalau tidak diwajibkan, jangan pasang sama sekali. Ini juga
        // menghilangkan pesan "Verifikasi keamanan tidak dapat dimuat" yang
        // membuat pengguna mengira login rusak.
        if (!config.turnstile_required) {
            container.hidden = true;
            setStatus(status, "");
            widgets.set(name, { widgetId: null, token: "", configured: false, disabled: true, status });
            return;
        }
        if (!config.turnstile_site_key) {
            container.hidden = true;
            if (config.turnstile_required && !allowUnconfigured) setStatus(status, "Verifikasi keamanan belum tersedia. Coba lagi nanti.");
            return;
        }
        container.hidden = false;
        pantauWidget(container, status);
        try {
            const turnstile = await loadTurnstile();
            // Tema widget WAJIB gelap di portal reseller.
            //
            // `classList.contains("dark")` saja TIDAK CUKUP: widget di-render
            // di dalam iframe, dan tema ditentukan SAAT RENDER. Kalau kelas
            // "dark" belum terpasang saat itu (urutan skrip berubah, atau
            // halaman memuat lebih dulu), widget terlanjur dirender TERANG
            // dan tidak bisa diubah lagi dari CSS luar.
            //
            // Jadi: (1) paksa "dark" kalau halaman portal, (2) pastikan
            // kelasnya benar-benar terpasang sebelum render.
            // Tema widget MENGIKUTI tema halaman, jangan dipaksa.
            //
            // Dulu blok ini memaksa portal reseller GELAP ("pr-dark"), dan
            // akibatnya setiap kali Turnstile dipasang, atribut data-theme
            // halaman ditimpa menjadi "dark" — portal yang sudah terang
            // berubah gelap setelah captcha muncul, termasuk seluruh
            // variabel warna yang dibaca CSS. Sekarang tema dibaca, bukan
            // ditentukan di sini; theme-init.js yang memutuskan.
            const temaGelap = document.documentElement.getAttribute("data-theme") === "dark"
                || document.documentElement.classList.contains("dark");
            // Ukuran widget: default Cloudflare 300px KAKU, padahal kolom form
            // 314px (admin) sampai 480px (portal) -> sisa ruang kosong di kanan
            // sehingga tepi widget tidak sejajar dengan input di atasnya.
            // "flexible" membuat widget MENGISI lebar wadah.
            //
            // TAPI "flexible" punya lebar MINIMUM 300px. Kalau wadahnya lebih
            // sempit dari itu, widget akan MELUBER keluar.
            //
            // ⚠ BUG YANG PERNAH TERJADI: ambangnya ditulis `< 320` dengan
            // alasan "di layar 320px kolom hanya 240px". Padahal yang harus
            // dibandingkan adalah LEBAR WADAH, bukan lebar layar -- dan kolom
            // admin login hanya 314px. Karena 314 < 320 selalu benar, halaman
            // admin SELALU memakai "compact" (150px): widget kecil mengambang
            // di tengah kolom 314px, tidak sejajar dengan input di atasnya.
            // Pemilik toko melihatnya sebagai "widget tidak sejajar".
            //
            // Perbaikannya bukan sekadar menurunkan angka: kita UKUR dulu
            // lebar wadah, lalu pilih ukuran dari hasil ukurannya. Dengan
            // begitu tidak ada ambang ajaib yang bisa salah lagi -- kalau
            // wadahnya muat 300px, pakai flexible; kalau tidak, compact.
            const lebarWadah = container.clientWidth || window.innerWidth || 0;
            const lebarFlexibleMinimum = 300; // batas Cloudflare untuk "flexible"
            const pakaiCompact = lebarWadah > 0 && lebarWadah < lebarFlexibleMinimum;
            const widgetId = turnstile.render(container, {
                sitekey: config.turnstile_site_key,
                theme: temaGelap ? "dark" : "light",
                size: pakaiCompact ? "compact" : "flexible",
                callback: (token) => {
                    const state = widgets.get(name);
                    if (state) state.token = token;
                    setStatus(status, "");
                },
                "expired-callback": () => {
                    const state = widgets.get(name);
                    if (state) state.token = "";
                    setStatus(status, "Verifikasi kedaluwarsa. Silakan ulangi.");
                },
                "error-callback": () => setStatus(status, "Verifikasi keamanan tidak dapat dimuat. Coba lagi."),
                "timeout-callback": () => setStatus(status, "Verifikasi keamanan habis waktu. Silakan ulangi.")
            });
            widgets.set(name, { widgetId, token: "", turnstile, configured: true, status });
        } catch (error) {
            setStatus(status, "Verifikasi keamanan tidak dapat dimuat. Coba lagi.");
            widgets.set(name, { widgetId: null, token: "", configured: true, status });
        }
    }

    async function captchaToken(name, { allowUnconfigured = false } = {}) {
        const config = await getConfig();
        if (config.__unavailable) throw new Error("Verifikasi keamanan tidak dapat terhubung. Muat ulang halaman lalu coba lagi.");
        if (!config.turnstile_site_key) {
            if (config.turnstile_required && !allowUnconfigured) throw new Error("Verifikasi keamanan belum tersedia. Coba lagi nanti.");
            return "";
        }
        const state = widgets.get(name);
        if (!state || !state.token) throw new Error("Selesaikan verifikasi keamanan terlebih dahulu.");
        return state.token;
    }

    function resetCaptcha(name) {
        const state = widgets.get(name);
        if (!state) return;
        state.token = "";
        if (state.widgetId !== null && state.turnstile) state.turnstile.reset(state.widgetId);
    }

    async function beginGoogle(mode, token) {
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const response = await fetch(`${API_BASE}/auth/google/${mode === "link" ? "link/" : ""}start?return_to=${encodeURIComponent(window.location.pathname + window.location.search)}`, { headers });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.url) throw new Error(data.message || "Login Google belum dapat dimulai.");
        window.location.assign(data.url);
    }

    async function consumeGoogleCallback(onSuccess, onError) {
        const params = new URLSearchParams(window.location.search);
        const error = params.get("oauth_error");
        const code = params.get("code");
        const mode = params.get("oauth");
        if (!error && (!code || !mode)) return;

        params.delete("oauth_error");
        params.delete("code");
        params.delete("oauth");
        const cleanUrl = `${window.location.pathname}${params.size ? `?${params}` : ""}${window.location.hash}`;
        history.replaceState(null, "", cleanUrl);

        if (error) {
            onError?.(error);
            return;
        }
        try {
            const response = await fetch(`${API_BASE}/auth/google/exchange`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ code })
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.token) throw new Error(data.message || "Login Google tidak dapat diselesaikan.");
            onSuccess?.(data, mode);
        } catch (exchangeError) {
            onError?.(exchangeError.message || "Login Google tidak dapat diselesaikan.");
        }
    }

    window.NexShopAuthSecurity = { mountCaptcha, captchaToken, resetCaptcha, beginGoogle, consumeGoogleCallback };
})();
