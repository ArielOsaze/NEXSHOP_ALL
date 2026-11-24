const API_BASE = window.location.origin + "/api";
        const PORTAL_AUTH_REQUEST_TIMEOUT_MS = 15000;
        function portalFetchWithTimeout(url, options = {}) {
            const controller = new AbortController();
            const timeoutId = window.setTimeout(() => controller.abort(), PORTAL_AUTH_REQUEST_TIMEOUT_MS);
            return fetch(url, { ...options, signal: controller.signal })
                .catch((error) => {
                    if (error?.name === "AbortError") throw new Error("Server NexShop belum merespons dalam batas waktu. Coba lagi.");
                    throw error;
                })
                .finally(() => window.clearTimeout(timeoutId));
        }
        let uploadedKtpUrl = "";
        let cachedSecret = "";
        let isSecretRevealed = false;
        let currentResellerStatus = "none";
        let lastDailyChartData = [];
        
        let allProducts = [];
        const PORTAL_PRODUCT_RENDER_PAGE_SIZE = 48;
        const PORTAL_CATALOG_CACHE_PREFIX = "nexshop-reseller-catalog-v2";
        const PORTAL_CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;
        let portalProductVisibleLimit = PORTAL_PRODUCT_RENDER_PAGE_SIZE;
        let allOrders = [];
        let activeCategory = "all";
        let activeOperator = "all";
        let activeSubvariant = "all";
        let productDisplayMode = "grid"; // "grid" or "table"
        let currentResellerProfile = {};
        let selectedPortalProduct = null;

        // Comprehensive Logo and Image Helpers
        const LOGO_PRESETS = {
            "free fire": "https://img.icons8.com/color/96/free-fire.png",
            "mobile legends": "https://img.icons8.com/color/96/mobile-legends.png",
            "pubg": "https://img.icons8.com/color/96/pubg.png",
            "genshin": "https://img.icons8.com/color/96/genshin-impact.png",
            "valorant": "https://img.icons8.com/color/96/valorant.png",
            "call of duty": "https://img.icons8.com/color/96/call-of-duty-warzone.png",
            "arena of valor": "https://img.icons8.com/color/96/shield.png",
            "point blank": "https://img.icons8.com/color/96/target.png",
            "sausage man": "https://img.icons8.com/color/96/sausage.png",
            "honkai": "https://img.icons8.com/color/96/planet.png",
            "ragnarok": "https://img.icons8.com/color/96/sword.png",
            "pln": "https://img.icons8.com/color/96/flash-on.png",
            "telkomsel": "https://img.icons8.com/color/96/sim-card.png",
            "indosat": "https://img.icons8.com/color/96/sim-card.png",
            "xl": "https://img.icons8.com/color/96/sim-card.png",
            "tri": "https://img.icons8.com/color/96/sim-card.png",
            "axis": "https://img.icons8.com/color/96/sim-card.png",
            "smartfren": "https://img.icons8.com/color/96/sim-card.png",
            "dana": "https://img.icons8.com/color/96/wallet.png",
            "gopay": "https://img.icons8.com/color/96/bank-card.png",
            "ovo": "https://img.icons8.com/color/96/money-bag.png",
            "shopeepay": "https://img.icons8.com/color/96/shopping-bag.png"
        };

        function getOperatorLogo(opName, fallbackLogo) {
            if (fallbackLogo && fallbackLogo.startsWith("http")) return fallbackLogo;
            const lower = String(opName || "").toLowerCase();
            for (const key in LOGO_PRESETS) {
                if (lower.includes(key)) return LOGO_PRESETS[key];
            }
            return "/images/nexshop-logo-transparent.webp";
        }

        function getProductPhoto(prod) {
            if (prod.item_icon && prod.item_icon.startsWith("http")) return prod.item_icon;
            if (prod.operator_logo && prod.operator_logo.startsWith("http")) return prod.operator_logo;
            return getOperatorLogo(prod.operator || prod.kategori);
        }

        function showToast(msg) {
            const toast = document.getElementById("mktToast");
            if (!toast) return;
            toast.textContent = msg;
            prTampil(toast);
            setTimeout(() => { prSembunyi(toast); }, 3500);
        }

        // Nomor WhatsApp admin & tier aktif -- diisi dari server saat
        // halaman dimuat. Nomor contoh dokumentasi yang dulu ditulis langsung di
        // HTML adalah nomor contoh dokumentasi, bukan kontak NexShop: mitra
        // yang menekan tombol bantuan akan mengirim pesan ke nomor asing.
        let adminWhatsApp = "";
        let activeTierInfo = null;

        async function loadKontakAdmin() {
            try {
                const res = await fetch(`${API_BASE}/settings/store`);
                if (!res.ok) return;
                const data = await res.json();
                const nomor = String(data.contact_whatsapp || data.contact_phone || "").replace(/\D/g, "");
                if (!nomor) return;
                adminWhatsApp = nomor.startsWith("0") ? "62" + nomor.slice(1) : nomor;
                terapkanLinkWhatsApp();
            } catch (_) {
                /* kontak gagal dimuat -> tombol WA disembunyikan, lihat di bawah */
            }
        }

        function linkWhatsApp(pesan) {
            if (!adminWhatsApp) return "";
            return `https://wa.me/${adminWhatsApp}?text=${encodeURIComponent(pesan)}`;
        }

        // Sembunyikan tombol WhatsApp selama nomor aslinya belum diketahui,
        // supaya tidak ada tombol yang mengarah ke nomor yang salah.
        function terapkanLinkWhatsApp() {
            document.querySelectorAll("[data-wa-pesan]").forEach((el) => {
                const url = linkWhatsApp(el.getAttribute("data-wa-pesan"));
                if (url) {
                    el.href = url;
                    prTampil(el);
                } else {
                    el.removeAttribute("href");
                    prSembunyi(el);
                }
            });
        }

        function getResellerToken() {
            // PENTING: jangan fallback ke localStorage "token" biasa -- itu token
            // login customer di toko utama (index.html/marketplace), bukan bukti
            // bahwa orang ini sudah mendaftar sebagai reseller. Kalau di-fallback,
            // SEMUA orang yang sekadar login belanja bakal otomatis "masuk" ke
            // portal reseller tanpa pernah daftar/login lewat form reseller.
            return sessionStorage.getItem("nexshop-reseller-token") || "";
        }

        function setResellerSession(token, user) {
            if (token) {
                // Simpan cuma di key khusus reseller. JANGAN ikut nulis ke "token"
                // biasa -- itu punya sesi customer di toko utama, kalau ketimpa
                // token reseller, sesi belanja normal user bisa ikut kacau.
                sessionStorage.setItem("nexshop-reseller-token", token);
            }
            if (user) {
                sessionStorage.setItem("nexshop-reseller-user", JSON.stringify(user));
            }
        }

        function clearLegacyResellerSession() {
            localStorage.removeItem("nexshop-reseller-token");
            localStorage.removeItem("nexshop-reseller-user");
        }

        function clearResellerSession() {
            sessionStorage.removeItem("nexshop-reseller-token");
            sessionStorage.removeItem("nexshop-reseller-user");
            Object.keys(sessionStorage)
                .filter((key) => key.startsWith(`${PORTAL_CATALOG_CACHE_PREFIX}:`))
                .forEach((key) => sessionStorage.removeItem(key));
            clearLegacyResellerSession();
        }

        let portalTwoFactorChallenge = "";

        function showTwoFactorSettingsMessage(message, success = false) {
            const el = document.getElementById("twoFactorSettingsMessage");
            if (!el) return;
            el.textContent = message || "";
            prAtur(el, message, "block");
            // Kelas, bukan gaya inline (style= diblokir CSP).
            el.classList.toggle("pr-pesan-berhasil", !!success);
            el.classList.toggle("pr-pesan-gagal", !success);
        }

        function portalJsonHeaders() {
            const token = getResellerToken();
            return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
        }

        function renderTwoFactorStatus(enabled) {
            const badge = document.getElementById("twoFactorStatusBadge");
            const setupButton = document.getElementById("btnTwoFactorSetup");
            const setupForm = document.getElementById("formTwoFactorSetup");
            const disableForm = document.getElementById("formTwoFactorDisable");
            const result = document.getElementById("twoFactorSetupResult");
            if (badge) {
                badge.textContent = enabled ? "Aktif" : "Nonaktif (opsional)";
                badge.className = `tv-badge-status${enabled ? " tv-badge-sukses" : ""}`;
            }
            if (setupButton) setupButton.hidden = Boolean(enabled);
            if (setupForm) setupForm.hidden = true;
            if (result && enabled) result.hidden = true;
            if (disableForm) disableForm.hidden = !enabled;
        }

        async function loadTwoFactorStatus() {
            const token = getResellerToken();
            if (!token) return;
            try {
                const res = await fetch(`${API_BASE}/reseller/portal/2fa/status`, { headers: { Authorization: `Bearer ${token}` } });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.message || "Status 2FA tidak dapat dibaca.");
                renderTwoFactorStatus(Boolean(data.enabled));
            } catch (err) {
                showTwoFactorSettingsMessage(err.message || "Status 2FA tidak dapat dibaca.");
            }
        }

        function showPortalTwoFactorChallenge(challengeToken) {
            portalTwoFactorChallenge = challengeToken || "";
            const loginForm = document.getElementById("formResellerLogin");
            const challenge = document.getElementById("portalTwoFactorChallenge");
            const input = document.getElementById("twoFactorCode");
            if (loginForm) loginForm.hidden = true;
            if (challenge) challenge.hidden = false;
            if (input) input.focus();
        }

        function hidePortalTwoFactorChallenge() {
            portalTwoFactorChallenge = "";
            const loginForm = document.getElementById("formResellerLogin");
            const challenge = document.getElementById("portalTwoFactorChallenge");
            if (loginForm) loginForm.hidden = false;
            if (challenge) challenge.hidden = true;
            const input = document.getElementById("twoFactorCode");
            if (input) input.value = "";
        }

        async function submitPortalTwoFactorVerification(event) {
            event.preventDefault();
            const errorEl = document.getElementById("twoFactorError");
            const button = document.getElementById("btnTwoFactorVerify");
            if (!portalTwoFactorChallenge) {
                hidePortalTwoFactorChallenge();
                return;
            }
            prSembunyi(errorEl);
            button.disabled = true;
            button.textContent = "Memverifikasi…";
            try {
                const res = await fetch(`${API_BASE}/reseller/auth/2fa/verify`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ challenge_token: portalTwoFactorChallenge, code: document.getElementById("twoFactorCode").value.trim() })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.message || "Kode 2FA tidak valid.");
                hidePortalTwoFactorChallenge();
                setResellerSession(data.token, data.user);
                showToast("Login berhasil!");
                loadPortalOverview();
            } catch (err) {
                errorEl.textContent = err.message || "Verifikasi 2FA gagal.";
                prTampil(errorEl);
            } finally {
                button.disabled = false;
                button.textContent = "Verifikasi & Masuk";
            }
        }

        async function startPortalTwoFactorSetup(event) {
            event.preventDefault();
            const button = document.getElementById("btnTwoFactorSetupSubmit");
            button.disabled = true;
            showTwoFactorSettingsMessage("");
            try {
                const res = await fetch(`${API_BASE}/reseller/portal/2fa/setup`, {
                    method: "POST",
                    headers: portalJsonHeaders(),
                    body: JSON.stringify({ password: document.getElementById("twoFactorSetupPassword").value })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.message || "Setup 2FA gagal.");
                document.getElementById("twoFactorSecret").textContent = `Secret: ${data.secret}`;
                document.getElementById("twoFactorOtpAuth").textContent = data.otpauth_url || "";
                document.getElementById("twoFactorRecoveryCodes").textContent = `Recovery codes:\n${(data.recovery_codes || []).join("\n")}`;
                document.getElementById("twoFactorSetupResult").hidden = false;
                document.getElementById("formTwoFactorSetup").hidden = true;
                document.getElementById("twoFactorSetupPassword").value = "";
                showTwoFactorSettingsMessage("Secret dan recovery code dibuat. Simpan recovery code, lalu konfirmasi kode authenticator.", true);
            } catch (err) {
                showTwoFactorSettingsMessage(err.message || "Setup 2FA gagal.");
            } finally {
                button.disabled = false;
            }
        }

        async function confirmPortalTwoFactorEnable(event) {
            event.preventDefault();
            const button = document.getElementById("btnTwoFactorEnable");
            button.disabled = true;
            try {
                const res = await fetch(`${API_BASE}/reseller/portal/2fa/enable`, {
                    method: "POST",
                    headers: portalJsonHeaders(),
                    body: JSON.stringify({ code: document.getElementById("twoFactorEnableCode").value.trim() })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.message || "2FA belum dapat diaktifkan.");
                document.getElementById("twoFactorEnableCode").value = "";
                showTwoFactorSettingsMessage(data.message || "2FA aktif.", true);
                renderTwoFactorStatus(true);
            } catch (err) {
                showTwoFactorSettingsMessage(err.message || "2FA belum dapat diaktifkan.");
            } finally {
                button.disabled = false;
            }
        }

        async function disablePortalTwoFactor(event) {
            event.preventDefault();
            const button = document.getElementById("btnTwoFactorDisable");
            button.disabled = true;
            try {
                const res = await fetch(`${API_BASE}/reseller/portal/2fa/disable`, {
                    method: "POST",
                    headers: portalJsonHeaders(),
                    body: JSON.stringify({ password: document.getElementById("twoFactorDisablePassword").value, code: document.getElementById("twoFactorDisableCode").value.trim() })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.message || "2FA tetap aktif.");
                document.getElementById("twoFactorDisablePassword").value = "";
                document.getElementById("twoFactorDisableCode").value = "";
                showTwoFactorSettingsMessage(data.message || "2FA dinonaktifkan.", true);
                renderTwoFactorStatus(false);
            } catch (err) {
                showTwoFactorSettingsMessage(err.message || "2FA tetap aktif.");
            } finally {
                button.disabled = false;
            }
        }

        function showPortalAuth(message = "") {
            hidePortalTwoFactorChallenge();
            const secAuth = document.getElementById("sectionAuth");
            const secDash = document.getElementById("sectionDashboard");
            if (secAuth) prTampil(secAuth);
            if (secDash) prSembunyi(secDash);

            const errEl = document.getElementById("loginErrorMsg");
            if (errEl) {
                errEl.textContent = message;
                prAtur(errEl, message, "block");
            }
        }

        function showPortalDashboard() {
            const secAuth = document.getElementById("sectionAuth");
            const secDash = document.getElementById("sectionDashboard");
            if (secAuth) prSembunyi(secAuth);
            if (secDash) prTampil(secDash, "flex");
        }

        function logoutReseller() {
            clearResellerSession();
            window.location.reload();
        }

        function toggleSidebar() {
            const sb = document.getElementById("tvSidebar");
            if (sb) sb.classList.toggle("open");
        }

        function switchAuthTab(mode) {
            const btnLogin = document.getElementById("tabBtnLogin");
            const btnReg = document.getElementById("tabBtnRegister");
            const paneLogin = document.getElementById("authPaneLogin");
            const paneReg = document.getElementById("authPaneRegister");

            // aria-selected supaya pembaca layar juga tahu tab mana yang aktif
            if (btnLogin) btnLogin.setAttribute("aria-selected", mode === "register" ? "false" : "true");
            if (btnReg) btnReg.setAttribute("aria-selected", mode === "register" ? "true" : "false");

            if (mode === "register") {
                btnReg.classList.add("active");
                btnLogin.classList.remove("active");
                prSembunyi(paneLogin);
                prTampil(paneReg);
            } else {
                btnLogin.classList.add("active");
                btnReg.classList.remove("active");
                prTampil(paneLogin);
                prSembunyi(paneReg);
            }
        }

        // ── Tombol "Lainnya" di sidebar: BUKA/TUTUP submenu ────────────────
        //
        // SEBELUMNYA tombol ini TIDAK PUNYA handler sama sekali. Atribut
        // aria-expanded di HTML hanya statis, dan submenu selalu terlihat
        // (display: flex dari portal-reseller-ui.css:526 menimpa
        // display: contents yang dulu ada di portal-reseller.css sudah tidak
        // relevan -- berkas itu DIHAPUS TOTAL (desain lama) dan submenu kini
        // ditata penuh oleh portal-reseller-dark.css bagian 3). Jadi:
        //   - mitra klik -> tidak ada perubahan visual apa pun
        //   - aria-expanded berubah jadi "true" tapi tidak ada yang dibuka
        //
        // Sekarang: tombol benar-benar membuka/menutup submenu, dengan
        // aria-expanded yang jujur dan dukungan keyboard (Enter/Space
        // otomatis karena ini <button>).
        //
        // CATATAN: versi pertama memakai addEventListener di dalam
        // DOMContentLoaded. TERUKUR: listener TIDAK pernah aktif (klik
        // terdeteksi oleh pendeteksi capture, tapi tidak ada mutasi atribut
        // sama sekali). Menelusuri kenapa listener gagal lebih rapuh daripada
        // menghindari ketergantungan itu sendiri.
        //
        // Sekarang memakai EVENT DELEGATION di document: satu listener yang
        // bekerja untuk elemen apa pun, kapan pun, bahkan kalau sidebar
        // dirender ulang. Tidak bergantung pada urutan inisialisasi.
        function pasangSakelarLainnya() {
            if (window.__sakelarLainnyaTerpasang) return;   // jangan pasang dua kali
            window.__sakelarLainnyaTerpasang = true;

            const setTerbuka = (terbuka) => {
                const tombol = document.querySelector(".tv-nav-more");
                const submenu = document.getElementById("tvNavSecondary");
                if (!tombol || !submenu) return;
                tombol.setAttribute("aria-expanded", terbuka ? "true" : "false");
                if (terbuka) {
                    submenu.removeAttribute("hidden");
                    submenu.classList.add("is-open");
                } else {
                    submenu.setAttribute("hidden", "");
                    submenu.classList.remove("is-open");
                }
            };

            // Delegation: tangkap klik pada tombol "Lainnya" di mana pun.
            document.addEventListener("click", (ev) => {
                const tombol = ev.target.closest && ev.target.closest(".tv-nav-more");
                if (tombol) {
                    ev.preventDefault();
                    const submenu = document.getElementById("tvNavSecondary");
                    const terbukaSekarang = submenu && !submenu.hasAttribute("hidden");
                    setTerbuka(!terbukaSekarang);
                    return;
                }
                // PENTING: JANGAN menutup submenu setelah item dipilih.
                //
                // Versi sebelumnya menulis `if (item) setTerbuka(false)` --
                // akibatnya pemilik toko melaporkan: "sub kategori ga jelas
                // dibkin hover satu kategori dipencet langsung ketutup".
                // Mitra mengklik sub-kategori, submenu langsung menutup
                // sebelum dia sempat melihat halaman mana yang aktif.
                //
                // Perilaku yang benar: submenu TETAP terbuka setelah memilih,
                // dan item yang aktif ditandai. Submenu hanya menutup kalau
                // tombol "Lainnya" ditekan lagi. Ini juga menjaga konteks
                // navigasi -- mitra selalu bisa melihat di mana dia berada.
                //
                // Saat submenu terbuka, item aktif di-scroll ke tampilan
                // supaya terlihat walau daftarnya panjang.
                const item = ev.target.closest && ev.target.closest("#tvNavSecondary [data-view]");
                if (item) {
                    const sub = document.getElementById("tvNavSecondary");
                    if (sub) {
                        requestAnimationFrame(() => {
                            const aktif = sub.querySelector(".tv-nav-link.active, .tv-nav-link.is-active");
                            if (aktif && aktif.scrollIntoView) {
                                aktif.scrollIntoView({ block: "nearest", behavior: "smooth" });
                            }
                        });
                    }
                }
            });

            // Kondisi awal: tertutup, kecuali view aktif ada di dalam submenu.
            const submenu = document.getElementById("tvNavSecondary");
            const aktif = submenu && submenu.querySelector(".tv-nav-link.active, .tv-nav-link.is-active");
            setTerbuka(Boolean(aktif));
        }

        function switchConsoleView(viewId) {
            // Tingkatan baru diambil saat view-nya benar-benar dibuka, bukan
            // di awal halaman -- menghemat satu request untuk mitra yang tidak
            // pernah membuka tab ini.
            if (viewId === "view-tiers" && !tierSudahDimuat) {
                tierSudahDimuat = true;
                loadTiers();
            }
            document.querySelectorAll(".tv-console-view").forEach(v => v.classList.remove("active"));
            document.querySelectorAll(".tv-nav-link").forEach(l => l.classList.remove("active"));

            const targetView = document.getElementById(viewId);
            if (targetView) targetView.classList.add("active");

            const activeLink = document.querySelector(`.tv-nav-link[data-view="${viewId}"]`);
            if (activeLink) activeLink.classList.add("active");

            const widgets = document.querySelector(".tv-top-widgets-grid");
            if (widgets) prAtur(widgets, viewId === "view-dashboard", "grid");

            // Grafik hanya ada di dashboard. Saat view ini dibuka, gambar
            // ulang — kanvas tidak punya ukuran yang benar selagi
            // panelnya tersembunyi.
            if (viewId === "view-dashboard") {
                requestAnimationFrame(() => {
                    requestAnimationFrame(() => renderDynamicChart(lastDailyChartData));
                });
            }

            if (window.innerWidth <= 992) {
                document.getElementById("tvSidebar")?.classList.remove("open");
            }

            if (viewId === "view-products") {
                if (!allProducts.length) {
                    tampilkanRangkaProduk();
                    loadPortalProducts();
                } else {
                    // Katalog sudah ada di memori (hasil pramuat saat halaman
                    // senggang): gambar ulang seketika, tanpa menunggu jaringan.
                    buildCategoryTabs();
                    buildOperatorGrid();
                    buildSubvariantsTabs();
                    filterAndRenderProducts();
                }
            } else if (viewId === "view-transactions" && !allOrders.length) {
                loadPortalOrders();
            } else if (viewId === "view-deposit") {
                if (!depositRiwayat.length) muatRiwayatDeposit();
                else { perbaruiRingkasanDeposit(); gambarRiwayatDeposit(); }
            } else if (viewId === "view-mutations") {
                loadPortalMutations();
            } else if (viewId === "view-settings") {
                loadTwoFactorStatus();
            } else if (viewId === "view-dashboard") {
                renderDynamicChart(lastDailyChartData);
            }
        }


        // Ringkasan deposit diisi lebih awal supaya kartu angka tidak kosong.
        pasangKendaliDeposit();
        setTimeout(muatRiwayatDeposit, 800);

        // Data pencarian: katalog produk, pesanan, dan mutasi dimuat sekali di
        // latar supaya kotak cari bisa menjawab tanpa membuka tabnya dulu.
        window.allProducts = window.allProducts || [];
        window.allOrders = window.allOrders || [];
        setTimeout(function () {
            try {
                if (typeof loadPortalProducts === "function" && !(window.allProducts || []).length) loadPortalProducts();
            } catch (_) {}
            try {
                if (typeof loadPortalOrders === "function") loadPortalOrders();
            } catch (_) {}
        }, 2500);

        // Pramuat katalog saat halaman senggang: tab Produk jadi tampil
        // seketika karena datanya sudah di memori sebelum diklik.
        function panaskanKatalogProduk() {
            if (window.__katalogProdukDipanaskan) return;
            if (!document.getElementById("view-products")) return;
            window.__katalogProdukDipanaskan = true;
            Promise.resolve().then(function () { loadPortalProducts(); }).catch(function () {});
        }
        if ("requestIdleCallback" in window) {
            requestIdleCallback(panaskanKatalogProduk, { timeout: 2500 });
        } else {
            setTimeout(panaskanKatalogProduk, 1500);
        }

        function copyValue(elementId, label) {
            const el = document.getElementById(elementId);
            if (!el) return;
            const val = el.value || el.textContent;
            navigator.clipboard.writeText(val).then(() => {
                showToast(`${label} berhasil disalin!`);
            }).catch(() => {
                showToast(`Gagal menyalin ${label}`);
            });
        }

        // Load the first catalog page immediately, then hydrate the rest in parallel.
        let portalProductsLoadPromise = null;
        async function loadPortalProducts() {
            if (portalProductsLoadPromise) return portalProductsLoadPromise;

            portalProductsLoadPromise = (async () => {
                const gridView = document.getElementById("tvProductsGridView");
                const progressEl = document.getElementById("tvProductCatalogProgress");
                if (!gridView) return;

                try {
                    // Batch kecil membuat halaman pertama tampil cepat; batch berikutnya
                    // tetap diambil progressive di background.
                    const pageSize = 100;
                    const concurrency = 4;
                    const collected = new Map();
                    let total = 0;
                    let hasMore = false;
                    let renderedOnce = false;
                    if (progressEl) progressEl.textContent = "Menyiapkan katalog NexShop…";

                    const fetchPage = async (page) => {
                        const url = new URL(`${API_BASE}/reseller/portal/products`, window.location.origin);
                        url.searchParams.set("page", String(page));
                        url.searchParams.set("limit", String(pageSize));
                        const res = await fetch(url.toString(), { headers: portalJsonHeaders() });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) throw new Error(data.message || "Gagal memuat katalog produk");
                        return data;
                    };

                    const addPage = (data) => {
                        (data.products || []).forEach((product) => {
                            const key = String(product.kode_produk || product.id || "");
                            if (key && !collected.has(key)) collected.set(key, product);
                        });
                        total = Number(data.catalog_total_products ?? data.total_products ?? collected.size) || collected.size;
                        hasMore = Boolean(data.has_more);
                    };

                    let renderTerakhir = 0;
                    let renderTertunda = null;
                    const gambarKatalog = (complete) => {
                        renderTerakhir = Date.now();
                        renderTertunda = null;
                        allProducts = Array.from(collected.values());
                        // Cermin untuk modul lain (kotak cari global).
                        window.allProducts = allProducts;
                        buildCategoryTabs();
                        buildOperatorGrid();
                        filterAndRenderProducts();
                        renderedOnce = true;
                        if (!progressEl) return;
                        if (complete) {
                            progressEl.textContent = `${allProducts.length.toLocaleString("id-ID")} produk NexShop tersedia`;
                        } else if (total) {
                            progressEl.textContent = `Menampilkan ${allProducts.length.toLocaleString("id-ID")} dari ${total.toLocaleString("id-ID")} produk, katalog lainnya sedang dimuat`;
                        } else {
                            progressEl.textContent = `Menampilkan ${allProducts.length.toLocaleString("id-ID")} produk, katalog lainnya sedang dimuat`;
                        }
                    };

                    // Setiap halaman tiba, jangan menggambar ulang beruntun:
                    // tunda sedikit supaya antarmuka tetap responsif.
                    const renderCatalog = (complete = false) => {
                        if (complete) {
                            if (renderTertunda) { clearTimeout(renderTertunda); renderTertunda = null; }
                            return gambarKatalog(true);
                        }
                        const sisa = 150 - (Date.now() - renderTerakhir);
                        if (sisa <= 0) return gambarKatalog(false);
                        if (!renderTertunda) renderTertunda = setTimeout(() => gambarKatalog(false), sisa);
                    };

                    const cacheTier = String(activeTierInfo?.code || activeTierInfo?.name || "default").trim().toLowerCase() || "default";
                    const cacheKey = `${PORTAL_CATALOG_CACHE_PREFIX}:${cacheTier}`;
                    try {
                        const cached = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
                        if (cached && Date.now() - Number(cached.cached_at) <= PORTAL_CATALOG_CACHE_TTL_MS && cached.page?.products?.length) {
                            addPage(cached.page);
                            renderCatalog(false);
                        } else if (cached) {
                            sessionStorage.removeItem(cacheKey);
                        }
                    } catch (_) {
                        // Cache hanya optimasi paint; kegagalan storage tidak boleh
                        // menghentikan pemuatan katalog dari server.
                    }

                    const firstPage = await fetchPage(1);
                    addPage(firstPage);
                    try {
                        sessionStorage.setItem(cacheKey, JSON.stringify({ cached_at: Date.now(), page: firstPage }));
                    } catch (_) {
                        // Quota/privacy mode: lanjutkan tanpa cache.
                    }
                    renderCatalog(!hasMore);
                    if (!hasMore) return;

                    const totalPages = Number(firstPage.total_pages ?? firstPage.totalPages) || (total> pageSize ? Math.ceil(total / pageSize) : 0);
                    if (totalPages> 1) {
                        let nextPage = 2;
                        const worker = async () => {
                            while (nextPage <= totalPages) {
                                const page = nextPage++;
                                const data = await fetchPage(page);
                                addPage(data);
                                renderCatalog(false);
                            }
                        };
                        await Promise.all(Array.from({ length: Math.min(concurrency, totalPages - 1) }, worker));
                    } else {
                        let page = 2;
                        while (hasMore) {
                            const data = await fetchPage(page++);
                            addPage(data);
                            renderCatalog(false);
                            if (page> 1000) throw new Error("Pagination katalog tidak valid");
                        }
                    }
                    if (!renderedOnce) renderCatalog(true);
                    else if (progressEl) progressEl.textContent = `${allProducts.length.toLocaleString("id-ID")} produk NexShop tersedia`;
                } catch (e) {
                    if (progressEl) progressEl.textContent = "Katalog belum dapat dimuat";
                    gridView.innerHTML = `<div class="pr-teks-kosong is-gagal">Gagal memuat produk: ${escapeHtml(e.message)}</div>`;
                }
            })();

            try {
                return await portalProductsLoadPromise;
            } finally {
                portalProductsLoadPromise = null;
            }
        }


        // Rangka halaman Produk: tampil seketika saat tab dibuka, digantikan
        // data begitu halaman katalog pertama tiba.
        function tampilkanRangkaProduk() {
            const kiri = document.getElementById("tvOperatorGridBox");
            if (kiri) {
                kiri.innerHTML = Array.from({ length: 9 }, (_, i) =>
                    `<div class="tvp-rangka"><span class="tvp-rangka-ikon"></span><span class="tvp-rangka-teks" style="width:${58 + (i % 4) * 12}%"></span></div>`
                ).join("");
            }
            const tabel = document.getElementById("tvProductsTableBody");
            if (tabel) {
                tabel.innerHTML = Array.from({ length: 6 }, () =>
                    `<tr class="tvp-rangka-baris"><td colspan="6"><span class="tvp-rangka-teks" style="width:100%"></span></td></tr>`
                ).join("");
            }
            const kisi = document.getElementById("tvProductsGridView");
            if (kisi && !kisi.querySelector(".tv-product-card-item")) {
                kisi.innerHTML = `<div class="pr-teks-kosong">Menyiapkan katalog…</div>`;
            }
        }


        // ── Halaman Deposit: ringkasan + riwayat ──────────────────────────
        let depositRiwayat = [];
        let depositStatusFilter = "semua";
        let depositRentang = "semua";

        function rupiahDeposit(nilai) {
            return "Rp " + (Number(nilai) || 0).toLocaleString("id-ID");
        }

        function statusDeposit(mutasi) {
            const teks = String(mutasi.status || mutasi.state || mutasi.tipe || "").toLowerCase();
            if (teks.includes("pending") || teks.includes("menunggu")) return "pending";
            if (teks.includes("gagal") || teks.includes("batal") || teks.includes("fail")) return "gagal";
            return "sukses";
        }

        function metodeDeposit(mutasi) {
            const teks = String(mutasi.description || mutasi.deskripsi || mutasi.metode || "");
            if (/qris/i.test(teks)) return "QRIS";
            const va = teks.match(/(BCA|BNI|BRI|Mandiri|Permata|CIMB|Danamon)/i);
            if (va) return va[1].toUpperCase() + " Virtual Account";
            if (/virtual|\bva\b/i.test(teks)) return "Virtual Account";
            if (/transfer/i.test(teks)) return "Transfer Bank";
            return "Saldo deposit";
        }

        function saldoSaatIni() {
            const sumber = ["tvdBalanceAmount", "topWidgetBalance", "statBalance", "sidebarBalance"];
            for (const id of sumber) {
                const el = document.getElementById(id);
                const teks = el ? (el.textContent || "").trim() : "";
                if (teks && /\d/.test(teks) && !/^memuat/i.test(teks)) return teks;
            }
            return "Rp 0";
        }

        function perbaruiRingkasanDeposit() {
            const deposit = depositRiwayat.filter((m) => statusDeposit(m) !== "gagal");
            const sekarang = new Date();
            const bulanIni = deposit.filter((m) => {
                const t = new Date(m.created_at || m.tanggal || 0);
                return t.getFullYear() === sekarang.getFullYear() && t.getMonth() === sekarang.getMonth();
            });
            const totalBulanIni = bulanIni.reduce((jml, m) => jml + (Number(m.amount ?? m.nominal) || 0), 0);

            const saldo = document.getElementById("depSaldo");
            if (saldo) saldo.textContent = saldoSaatIni();

            const catatanSaldo = document.getElementById("depSaldoNote");
            if (catatanSaldo) {
                const terakhir = deposit[0];
                if (terakhir) {
                    const tgl = new Date(terakhir.created_at || terakhir.tanggal || Date.now());
                    catatanSaldo.textContent = "Deposit terakhir " + new Intl.DateTimeFormat("id-ID", {
                        day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta"
                    }).format(tgl);
                } else {
                    catatanSaldo.textContent = "Belum ada deposit tercatat";
                }
            }

            const angkaBulan = document.getElementById("depBulanIni");
            if (angkaBulan) angkaBulan.textContent = rupiahDeposit(totalBulanIni);

            const catatanBulan = document.getElementById("depBulanIniNote");
            if (catatanBulan) {
                const label = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(sekarang);
                catatanBulan.textContent = bulanIni.length
                    ? `${bulanIni.length} deposit · ${label}`
                    : `Belum ada deposit · ${label}`;
            }

            const hitung = {};
            deposit.forEach((m) => {
                const nama = metodeDeposit(m);
                hitung[nama] = (hitung[nama] || 0) + 1;
            });
            const urut = Object.entries(hitung).sort((a, b) => b[1] - a[1]);
            const favorit = document.getElementById("depMetodeFavorit");
            if (favorit) favorit.textContent = urut.length ? urut[0][0] : "—";
            const catatanMetode = document.getElementById("depMetodeNote");
            if (catatanMetode) {
                catatanMetode.textContent = urut.length
                    ? `${urut[0][1]} dari ${deposit.length} deposit`
                    : "Belum ada data metode";
            }
        }

        function gambarRiwayatDeposit() {
            const tbody = document.getElementById("depTbody");
            if (!tbody) return;

            const batasHari = depositRentang === "7" ? 7 : (depositRentang === "30" ? 30 : 0);
            const sekarang = new Date();
            const cocok = depositRiwayat.filter((m) => {
                if (depositStatusFilter !== "semua" && statusDeposit(m) !== depositStatusFilter) return false;
                const t = new Date(m.created_at || m.tanggal || 0);
                if (depositRentang === "bulan") {
                    return t.getFullYear() === sekarang.getFullYear() && t.getMonth() === sekarang.getMonth();
                }
                if (batasHari) {
                    const selisih = (sekarang.getTime() - t.getTime()) / 86400000;
                    return selisih <= batasHari;
                }
                return true;
            });

            if (!cocok.length) {
                tbody.innerHTML = '<tr><td colspan="6" class="tvd-kosong">Belum ada deposit pada filter ini.</td></tr>';
                return;
            }

            tbody.innerHTML = cocok.map((m, index) => {
                const status = statusDeposit(m);
                const labelStatus = status === "pending" ? "Pending" : (status === "gagal" ? "Gagal" : "Sukses");
                const tgl = new Date(m.created_at || m.tanggal || Date.now());
                const waktu = new Intl.DateTimeFormat("id-ID", {
                    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta"
                }).format(tgl);
                const id = m.id ?? m.reference ?? m.kode ?? (index + 1);
                return `
                    <tr>
                        <td><span class="tvd-dep-id">#${escapeHtml(String(id))}</span></td>
                        <td>${escapeHtml(metodeDeposit(m))}</td>
                        <td class="tvd-nominal">${rupiahDeposit(m.amount ?? m.nominal)}</td>
                        <td><span class="tvd-status tvd-status-${status}"><i aria-hidden="true"></i>${labelStatus}</span></td>
                        <td>${escapeHtml(waktu)}</td>
                        <td><button type="button" class="tvd-btn-teks" aria-label="Lihat mutasi saldo" data-ke-mutasi="1">Lihat</button></td>
                    </tr>
                `;
            }).join("");

            tbody.querySelectorAll("[data-ke-mutasi]").forEach((tombol) => {
                tombol.addEventListener("click", () => {
                    const tautan = document.querySelector('.tv-nav-link[data-view="view-mutations"]');
                    if (tautan) tautan.click();
                });
            });
        }

        async function muatRiwayatDeposit() {
            try {
                const res = await fetch(`${API_BASE}/wallet/mutations`, { headers: portalJsonHeaders() });
                const data = await res.json().catch(() => ({}));
                const daftar = data.mutations || data.items || data.data || [];
                depositRiwayat = daftar.filter((m) => {
                    const tipe = String(m.type || m.tipe || "").toLowerCase();
                    return tipe.includes("deposit") || Number(m.amount) > 0;
                });
            } catch (_) {
                depositRiwayat = [];
            }
            window.depositRiwayat = depositRiwayat;
            perbaruiRingkasanDeposit();
            gambarRiwayatDeposit();
        }

        function pasangKendaliDeposit() {
            document.querySelectorAll("#depTabs [data-dep-status]").forEach((tab) => {
                tab.addEventListener("click", () => {
                    depositStatusFilter = tab.dataset.depStatus;
                    document.querySelectorAll("#depTabs .tvd-tab").forEach((t) => {
                        const aktif = t === tab;
                        t.classList.toggle("is-active", aktif);
                        t.setAttribute("aria-selected", aktif ? "true" : "false");
                    });
                    gambarRiwayatDeposit();
                });
            });
            const rentang = document.getElementById("depRentang");
            if (rentang) rentang.addEventListener("change", () => { depositRentang = rentang.value; gambarRiwayatDeposit(); });
            const reset = document.getElementById("depReset");
            if (reset) reset.addEventListener("click", () => {
                depositStatusFilter = "semua";
                depositRentang = "semua";
                if (rentang) rentang.value = "semua";
                document.querySelectorAll("#depTabs .tvd-tab").forEach((t) => {
                    const aktif = t.dataset.depStatus === "semua";
                    t.classList.toggle("is-active", aktif);
                    t.setAttribute("aria-selected", aktif ? "true" : "false");
                });
                gambarRiwayatDeposit();
            });
            const cari = document.getElementById("depCari");
            if (cari) cari.addEventListener("click", () => { muatRiwayatDeposit(); showToast("Riwayat deposit diperbarui"); });
            const baru = document.getElementById("btnDepositBaru");
            if (baru) baru.addEventListener("click", () => {
                const kartu = document.getElementById("depositFormCard");
                if (kartu) kartu.scrollIntoView({ behavior: "smooth", block: "start" });
                const isian = document.getElementById("inputDepositAmount");
                if (isian) setTimeout(() => isian.focus(), 300);
            });
        }

        function portalCategoryKey(value) {
            return String(value || "").trim().toLocaleLowerCase("id-ID");
        }

        function buildCategoryTabs() {
            const tabs = document.getElementById("tvCategoryTabsScroll");
            if (!tabs) return;
            const byKey = new Map();
            allProducts.forEach((product) => {
                const label = String(product.kategori || "Lainnya").trim() || "Lainnya";
                const key = portalCategoryKey(label);
                if (!byKey.has(key)) byKey.set(key, label);
            });
            const categories = [
                { value: "all", label: "Semua Kategori" },
                ...Array.from(byKey.values())
                    .sort((a, b) => a.localeCompare(b, "id-ID"))
                    .map((label) => ({ value: label, label }))
            ];
            tabs.innerHTML = categories.map((category, index) => `
                <button type="button" class="tv-cat-tab-btn ${portalCategoryKey(activeCategory) === portalCategoryKey(category.value) ? "active" : ""}" data-category-index="${index}">
                    ${escapeHtml(category.label)}
                </button>
            `).join("");
            tabs.querySelectorAll("[data-category-index]").forEach((button) => {
                const category = categories[Number(button.dataset.categoryIndex)];
                button.addEventListener("click", () => selectProductCategory(category.value, button));
            });
        }

        function buildOperatorGrid() {
            const gridBox = document.getElementById("tvOperatorGridBox");
            if (!gridBox) return;

            // Extract unique operators based on active category
            const filteredByCat = activeCategory === "all" 
                ? allProducts 
                : allProducts.filter(p => portalCategoryKey(p.kategori) === portalCategoryKey(activeCategory));

            const opMap = {};
            filteredByCat.forEach(p => {
                const op = p.operator || p.kategori || "Lainnya";
                if (!opMap[op]) {
                    opMap[op] = { name: op, logo: getOperatorLogo(op, p.operator_logo), count: 0 };
                }
                opMap[op].count++;
            });

            const operators = Object.values(opMap).sort((a, b) => b.count - a.count);

            if (!operators.length) {
                gridBox.innerHTML = `<div class="pr-teks-kosong">Tidak ada operator pada kategori ini.</div>`;
                return;
            }

            let html = `
                <button type="button" class="tv-operator-pill ${activeOperator === 'all' ? 'active' : ''}" data-operator-index="0">
                        <img src="/images/nexshop-logo-transparent.webp" class="tv-operator-thumb" alt="Semua">
                    <span class="pr-lentur">Semua Operator</span>
                    <span class="pr-teks-kecil">(${filteredByCat.length})</span>
                </button>
            `;

            operators.forEach((op, index) => {
                const isActive = activeOperator === op.name ? 'active' : '';
                html += `
                    <button type="button" class="tv-operator-pill ${isActive}" data-operator-index="${index + 1}">
                                <img src="${escapeHtml(op.logo)}" class="tv-operator-thumb" alt="${escapeHtml(op.name)}" loading="lazy" decoding="async" data-operator-image>
                        <span class="pr-potong-teks">${escapeHtml(op.name)}</span>
                        <span class="pr-teks-kecil">(${op.count})</span>
                    </button>
                `;
            });

            gridBox.innerHTML = html;
            gridBox.querySelectorAll("[data-operator-index]").forEach((button) => {
                const index = Number(button.dataset.operatorIndex);
                const operatorName = index === 0 ? "all" : operators[index - 1]?.name;
                if (operatorName) button.addEventListener("click", () => selectOperator(operatorName, button));
            });
            gridBox.querySelectorAll("img[data-operator-image]").forEach((image) => {
                image.addEventListener("error", () => {
                    image.src = "/images/nexshop-logo-transparent.webp";
                    image.removeAttribute("data-operator-image");
                }, { once: true });
            });
        }

        function selectProductCategory(catName, btnEl) {
            activeCategory = catName;
            activeOperator = "all";
            activeSubvariant = "all";
            portalProductVisibleLimit = PORTAL_PRODUCT_RENDER_PAGE_SIZE;

            document.querySelectorAll(".tv-cat-tab-btn").forEach(b => b.classList.remove("active"));
            if (btnEl) btnEl.classList.add("active");

            buildOperatorGrid();
            buildSubvariantsTabs();
            filterAndRenderProducts();
        }

        function selectOperator(opName, btnEl) {
            activeOperator = opName;
            activeSubvariant = "all";
            portalProductVisibleLimit = PORTAL_PRODUCT_RENDER_PAGE_SIZE;

            document.querySelectorAll(".tv-operator-pill").forEach(b => b.classList.remove("active"));
            if (btnEl) btnEl.classList.add("active");

            buildSubvariantsTabs();
            filterAndRenderProducts();
        }

        function buildSubvariantsTabs() {
            const subBar = document.getElementById("tvSubvariantTabsScroll");
            if (!subBar) return;

            if (activeOperator === "all") {
                prSembunyi(subBar);
                return;
            }

            const opProducts = allProducts.filter(p => (p.operator || p.kategori) === activeOperator);
            const variantKeywords = ["Fast", "Promo", "Murah", "Super Murah", "Pass", "Membership", "Denom"];
            const detectedVariants = new Set();

            opProducts.forEach(p => {
                variantKeywords.forEach(k => {
                    if (p.nama.toLowerCase().includes(k.toLowerCase()) || p.kode_produk.toLowerCase().includes(k.toLowerCase())) {
                        detectedVariants.add(k);
                    }
                });
            });

            if (detectedVariants.size >= 1) {
                let html = `<button type="button" class="tv-subvariant-btn ${activeSubvariant === 'all' ? 'active' : ''}" data-subvariant-index="0">Semua Varian</button>`;
                Array.from(detectedVariants).forEach((variant, index) => {
                    html += `<button type="button" class="tv-subvariant-btn ${activeSubvariant === variant ? 'active' : ''}" data-subvariant-index="${index + 1}">${escapeHtml(variant)}</button>`;
                });
                subBar.innerHTML = html;
                prTampil(subBar, "flex");
                subBar.querySelectorAll("[data-subvariant-index]").forEach((button) => {
                    const index = Number(button.dataset.subvariantIndex);
                    const variant = index === 0 ? "all" : Array.from(detectedVariants)[index - 1];
                    if (variant) button.addEventListener("click", () => selectSubvariant(variant, button));
                });
            } else {
                prSembunyi(subBar);
            }
        }

        function selectSubvariant(variantName, btnEl) {
            activeSubvariant = variantName;
            portalProductVisibleLimit = PORTAL_PRODUCT_RENDER_PAGE_SIZE;
            document.querySelectorAll(".tv-subvariant-btn").forEach(b => b.classList.remove("active"));
            if (btnEl) btnEl.classList.add("active");
            filterAndRenderProducts();
        }

        function setProductDisplayMode(mode) {
            productDisplayMode = mode;
            const btnGrid = document.getElementById("btnViewGrid");
            const btnTable = document.getElementById("btnViewTable");
            const gridView = document.getElementById("tvProductsGridView");
            const tableView = document.getElementById("tvProductsTableView");

            if (mode === "grid") {
                btnGrid.classList.add("is-aktif");
                btnTable.classList.remove("is-aktif");
                prTampil(gridView, "grid");
                prSembunyi(tableView);
            } else {
                btnTable.classList.add("is-aktif");
                btnGrid.classList.remove("is-aktif");
                prSembunyi(gridView);
                prTampil(tableView);
            }
            filterAndRenderProducts();
        }

        function filterOperatorGrid() {
            const q = (document.getElementById("inputSearchOperator")?.value || "").toLowerCase().trim();
            document.querySelectorAll(".tv-operator-pill").forEach(pill => {
                const text = pill.textContent.toLowerCase();
                prAtur(pill, text.includes(q), "flex");
            });
        }

        function filterPortalProducts() {
            portalProductVisibleLimit = PORTAL_PRODUCT_RENDER_PAGE_SIZE;
            filterAndRenderProducts();
        }

        function updateProductRenderMoreControl(total) {
            const button = document.getElementById("tvProductRenderMoreButton");
            if (!button) return;
            const remaining = Math.max(0, total - portalProductVisibleLimit);
            button.hidden = remaining === 0;
            if (!remaining) return;
            button.textContent = `Muat ${Math.min(PORTAL_PRODUCT_RENDER_PAGE_SIZE, remaining).toLocaleString("id-ID")} produk berikutnya (${remaining.toLocaleString("id-ID")} tersisa)`;
            button.onclick = () => {
                portalProductVisibleLimit += PORTAL_PRODUCT_RENDER_PAGE_SIZE;
                filterAndRenderProducts();
                button.focus();
            };
        }


        // ── Kepala halaman, panel detail, dan kotak informasi ──
        function namaTierAktif() {
            const t = activeTierInfo || {};
            return String(t.name || t.code || "").trim();
        }

        function perbaruiKepalaProduk() {
            const sub = document.getElementById("tvpSubtitle");
            if (!sub) return;
            if (!allProducts.length) { sub.textContent = "Memuat katalog produk…"; return; }
            const operator = new Set(allProducts.map(p => p.operator || p.kategori || "Lainnya"));
            const tier = namaTierAktif();
            sub.textContent = `${allProducts.length.toLocaleString("id-ID")} produk aktif dari ${operator.size} operator. Harga sesuai level kamu${tier ? ` (${tier.toUpperCase()})` : ""}.`;
        }

        function perbaruiDetailProduk() {
            const namaEl = document.getElementById("tvpDetailName");
            const metaEl = document.getElementById("tvpDetailMeta");
            const chipEl = document.getElementById("tvpDetailStatus");
            const thumbEl = document.getElementById("tvpDetailThumb");
            const infoBox = document.getElementById("tvpInfo");
            const infoList = document.getElementById("tvpInfoList");
            const infoNote = document.getElementById("tvpInfoNote");
            if (!namaEl) return;

            const operatorAktif = activeOperator === "all" ? "" : activeOperator;
            const sumber = operatorAktif
                ? allProducts.filter(p => (p.operator || p.kategori) === operatorAktif)
                : allProducts;

            if (!sumber.length) {
                namaEl.textContent = "Semua Operator";
                if (metaEl) metaEl.textContent = "Pilih game di kiri untuk melihat daftar produknya.";
                if (chipEl) chipEl.hidden = true;
                if (infoBox) infoBox.hidden = true;
                return;
            }

            const kategori = sumber[0].kategori || "Produk digital";
            namaEl.textContent = operatorAktif || "Semua Operator";
            if (metaEl) metaEl.textContent = `${kategori} · ${sumber.length.toLocaleString("id-ID")} produk`;
            if (chipEl) chipEl.hidden = false;

            const contoh = sumber.slice(0, 3).map(p => p.kode_produk).filter(Boolean);
            const diskonMaks = sumber.reduce((maks, p) => Math.max(maks, Number(p.diskon_persen) || 0), 0);
            const tier = namaTierAktif();
            if (infoList) {
                const baris = [
                    `${sumber.length.toLocaleString("id-ID")} produk tersedia untuk operator ini`,
                    contoh.length ? `Contoh kode: ${contoh.join(", ")}` : "",
                    tier ? `Harga modal mengikuti level ${tier}` : "Harga modal mengikuti level akunmu",
                    diskonMaks > 0 ? `Diskon maksimum tier kamu ${diskonMaks}%` : ""
                ].filter(Boolean);
                infoList.innerHTML = baris.map(t => `<li>${escapeHtml(t)}</li>`).join("");
            }
            if (infoNote) infoNote.textContent = "Pilih produk di tabel untuk melanjutkan pembelian; harga mengikuti katalog NexShop.";
            if (infoBox) infoBox.hidden = false;

            if (thumbEl) {
                const foto = getOperatorLogo(operatorAktif || kategori, sumber[0].operator_logo);
                thumbEl.src = foto || "/images/nexshop-logo-transparent.webp";
            }
        }

        function filterAndRenderProducts() {
            const q = (document.getElementById("inputSearchProduct")?.value || "").toLowerCase().trim();

            const filtered = allProducts.filter(p => {
                const matchCat = activeCategory === "all" || portalCategoryKey(p.kategori) === portalCategoryKey(activeCategory);
                const matchOp = activeOperator === "all" || (p.operator || p.kategori) === activeOperator;
                const matchVar = activeSubvariant === "all" || p.nama.toLowerCase().includes(activeSubvariant.toLowerCase()) || p.kode_produk.toLowerCase().includes(activeSubvariant.toLowerCase());
                const matchQuery = !q || p.kode_produk.toLowerCase().includes(q) || p.nama.toLowerCase().includes(q) || (p.operator || "").toLowerCase().includes(q);
                return matchCat && matchOp && matchVar && matchQuery;
            });

            const countEl = document.getElementById("labelTotalFilteredProducts");
            if (countEl) countEl.textContent = `${filtered.length} Produk Ditemukan`;

            const visibleProducts = filtered.slice(0, portalProductVisibleLimit);
            updateProductRenderMoreControl(filtered.length);

            if (productDisplayMode === "table") {
                const gridView = document.getElementById("tvProductsGridView");
                if (gridView) gridView.innerHTML = "";
                renderTableRows(visibleProducts);
            } else {
                const tbody = document.getElementById("tvProductsTableBody");
                if (tbody) tbody.innerHTML = "";
                renderGridCards(visibleProducts);
            }
            perbaruiDetailProduk();
            perbaruiKepalaProduk();
        }

        function renderGridCards(products) {
            const gridView = document.getElementById("tvProductsGridView");
            if (!gridView) return;

            if (!products.length) {
                gridView.innerHTML = `<div class="pr-teks-kosong">Tidak ada produk yang cocok dengan filter.</div>`;
                return;
            }

            gridView.innerHTML = products.map((p, index) => {
                const photo = getProductPhoto(p);
                const normalPrice = Number(p.harga_normal) || 0;
                const resellerPrice = Number(p.harga_modal_reseller) || 0;
                const saving = Math.max(normalPrice - resellerPrice, 0);
                const effectiveDiscount = normalPrice> 0 ? ((saving / normalPrice) * 100).toFixed(2) : "0.00";
                const productName = escapeHtml(p.nama || "Produk NexShop");
                const productCode = escapeHtml(p.kode_produk || "-");
                const operatorName = escapeHtml(p.operator || p.kategori || "Produk digital");
                return `
                    <div class="tv-product-card-item">
                        <div class="tv-prod-photo-wrap">
                            <img src="${escapeHtml(photo)}" class="tv-product-photo" alt="${productName}" loading="lazy" decoding="async" data-product-image>
                            <div class="pr-isi-lentur">
                                <div class="tv-product-meta-row">
                                    <code>${productCode}</code>
                                    ${Number(p.diskon_persen)> 0
                                        ? `<span class="tv-badge-status tv-badge-sukses" title="Diskon maksimum tier kamu ${Number(p.diskon_persen)}%, berlaku hingga angka ini">-${Number(p.diskon_persen)}%</span>`
                                        : '<span class="tv-badge-status">Harga umum</span>'}
                                </div>
                                <div class="tv-product-operator">${operatorName}</div>
                            </div>
                        </div>

                        <div class="tv-product-name">${productName}</div>

                        <div class="tv-product-price-compare">
                            <div class="tv-product-price-line"><span>Harga umum</span><s>Rp ${normalPrice.toLocaleString("id-ID")}</s></div>
                            <div class="tv-product-price-line tv-product-price-line-reseller"><span>Harga reseller</span><strong>Rp ${resellerPrice.toLocaleString("id-ID")}</strong></div>
                            <small class="tv-product-saving">${saving> 0 ? `Hemat Rp ${saving.toLocaleString("id-ID")} · ${effectiveDiscount}%` : "Harga reseller mengikuti harga umum"}</small>
                        </div>

                        <div class="tv-product-actions">
                            <button type="button" class="tv-btn-deposit-action tv-btn-buy" data-product-index="${index}" data-product-action="buy">
                                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9.6" cy="19.2" r="1.4"/><circle cx="17.6" cy="19.2" r="1.4"/><path d="M3.2 4.4h2.8l2 10.4h9.6l2-7.6H6.4"/></svg>
                                <span>Beli</span>
                            </button>
                            <button type="button" class="tv-btn-deposit-action" aria-label="Salin SKU ${productCode}" data-product-index="${index}" data-product-action="copy">
                                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.6" y="8.6" width="11" height="11" rx="2"/><path d="M15.4 8.6V6.4a2 2 0 0 0-2-2H6.4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2.2"/></svg>
                            </button>
                        </div>
                    </div>
                `;
            }).join("");
            gridView.querySelectorAll("[data-product-action]").forEach((button) => {
                const product = products[Number(button.dataset.productIndex)];
                if (!product) return;
                if (button.dataset.productAction === "buy") {
                    button.addEventListener("click", () => openPortalPurchase(encodeURIComponent(product.kode_produk)));
                } else {
                    button.addEventListener("click", () => copyPortalSku(encodeURIComponent(product.kode_produk)));
                }
            });
            gridView.querySelectorAll("img[data-product-image]").forEach((image) => {
                image.addEventListener("error", () => {
                    image.src = "/images/nexshop-logo-transparent.webp";
                    image.removeAttribute("data-product-image");
                }, { once: true });
            });
        }

        function renderTableRows(products) {
            const tbody = document.getElementById("tvProductsTableBody");
            if (!tbody) return;

            if (!products.length) {
                tbody.innerHTML = `<tr><td colspan="6" class="pr-teks-kosong">Tidak ada produk ditemukan.</td></tr>`;
                return;
            }

            tbody.innerHTML = products.map((p, index) => {
                const photo = getProductPhoto(p);
                const diskon = Number(p.diskon_persen) || 0;
                return `
                    <tr>
                        <td data-label="Produk" class="tvp-cell-produk">
                            <img src="${escapeHtml(photo)}" class="tvp-row-thumb" data-table-product-image alt="">
                            <div class="tvp-row-text">
                                <span class="tvp-row-name">${escapeHtml(p.nama || "Produk NexShop")}</span>
                                <code class="tvp-row-code">${escapeHtml(p.kode_produk || "-")}</code>
                            </div>
                        </td>
                        <td data-label="Harga umum" class="tvp-harga-umum">Rp ${(Number(p.harga_normal) || 0).toLocaleString("id-ID")}</td>
                        <td data-label="Harga kamu" class="tvp-harga-kamu">Rp ${(Number(p.harga_modal_reseller) || 0).toLocaleString("id-ID")}</td>
                        <td data-label="Diskon tier">${diskon > 0
                            ? `<span class="tvp-badge tvp-badge-emas">-${diskon}%</span>`
                            : '<span class="tvp-badge">Harga umum</span>'}</td>
                        <td data-label="Status"><span class="tvp-status"><i aria-hidden="true"></i>Tersedia</span></td>
                        <td data-label="Aksi">
                            <button type="button" class="tvp-btn-beli" data-product-index="${index}" data-product-action="buy">
                                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9.6" cy="19.2" r="1.4"/><circle cx="17.6" cy="19.2" r="1.4"/><path d="M3.2 4.4h2.8l2 10.4h9.6l2-7.6H6.4"/></svg>
                                <span>Beli</span>
                            </button>
                        </td>
                    </tr>
                `;
            }).join("");
            tbody.querySelectorAll("[data-product-action]").forEach((button) => {
                const product = products[Number(button.dataset.productIndex)];
                if (product) button.addEventListener("click", () => openPortalPurchase(encodeURIComponent(product.kode_produk)));
            });
            tbody.querySelectorAll("img[data-table-product-image]").forEach((image) => {
                image.addEventListener("error", () => {
                    image.src = "/images/nexshop-logo-transparent.webp";
                    image.removeAttribute("data-table-product-image");
                }, { once: true });
            });
        }

        // ── Download Excel / CSV ──
        // Netralkan CSV/Excel formula injection: sel yang diawali = + - @
        // dieksekusi sebagai rumus begitu file dibuka. Nama produk berasal
        // dari katalog supplier, jadi isinya tidak sepenuhnya kita kendalikan.
        function csvCell(value) {
            let teks = value === null || value === undefined ? "" : String(value);
            if (/^[=+\-@\t\r]/.test(teks)) teks = "'" + teks;
            return '"' + teks.replace(/"/g, '""') + '"';
        }

        // Bantu memicu unduhan dari Blob dengan pembersihan object URL.
        function unduhBlob(blob, namaFile) {
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = namaFile;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            // Bebaskan memori; tanpa ini object URL menggantung sampai tab ditutup.
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }

        // ── Unduh rincian harga SEMUA level reseller ──
        //
        // Berbeda dari downloadProductsExcel() yang hanya mengekspor harga
        // untuk tier akun ini, endpoint /portal/price-list mengembalikan satu
        // kolom harga untuk SETIAP level beserta nominal hematnya. Seluruh
        // angkanya dihitung di server memakai fungsi yang sama dengan
        // checkout, jadi isi file tidak akan pernah berbeda dari harga yang
        // benar-benar ditagih.
        async function downloadPriceListPerLevel(format) {
            const token = getResellerToken();
            if (!token) {
                showToast("Sesi kamu sudah berakhir. Silakan masuk lagi.");
                return;
            }

            const tombol = document.getElementById("btnDownloadPriceList");
            const isiAsli = tombol ? tombol.innerHTML : "";
            if (tombol) {
                tombol.disabled = true;
                tombol.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" class="pr-spin"><circle cx="12" cy="12" r="8.4" stroke-dasharray="34 14"/></svg> Menyiapkan…';
            }

            try {
                const res = await fetch(`${API_BASE}/reseller/portal/price-list?format=${encodeURIComponent(format || "csv")}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                if (!res.ok) {
                    // Server mengirim JSON alasan penolakan (mis. akun belum
                    // di-approve). Tampilkan pesannya apa adanya.
                    let pesan = "Gagal menyiapkan daftar harga.";
                    try {
                        const err = await res.json();
                        if (err && err.message) pesan = err.message;
                    } catch (_) {}
                    showToast(pesan);
                    return;
                }

                const tanggal = new Date().toISOString().slice(0, 10);

                if (format === "json") {
                    const data = await res.json();
                    unduhBlob(
                        new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" }),
                        `Daftar-Harga-Reseller-NexShop-${tanggal}.json`
                    );
                } else {
                    const teks = await res.text();
                    unduhBlob(
                        new Blob([teks], { type: "text/csv;charset=utf-8" }),
                        `Daftar-Harga-Reseller-NexShop-${tanggal}.csv`
                    );
                }

                showToast("Daftar harga per level reseller berhasil diunduh.");
            } catch (err) {
                console.error("downloadPriceListPerLevel:", err);
                showToast("Gagal mengunduh daftar harga. Periksa koneksi kamu.");
            } finally {
                if (tombol) {
                    tombol.disabled = false;
                    tombol.innerHTML = isiAsli;
                }
            }
        }

        function downloadProductsExcel() {
            if (!allProducts.length) {
                showToast("Tidak ada produk untuk diunduh.");
                return;
            }
            const headers = ["Kode SKU", "Nama Produk", "Kategori", "Operator", "Harga Normal", "Harga Modal Reseller", "Diskon %", "Status"];
            const rows = allProducts.map(p => [
                p.kode_produk,
                p.nama || "",
                p.kategori || "",
                p.operator || "",
                p.harga_normal || 0,
                p.harga_modal_reseller || 0,
                p.diskon_persen || 0,
                p.status || "tersedia"
            ]);
            const csvContent = "\uFEFF" + [headers.map(csvCell).join(","), ...rows.map(r => r.map(csvCell).join(","))].join("\r\n");
            const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.setAttribute("href", url);
            link.setAttribute("download", `Katalog_Reseller_NexShop_${new Date().toISOString().slice(0, 10)}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showToast("File Katalog Excel/CSV berhasil diunduh!");
        }

        // ── Request Product Modal ──
        function openRequestProductModal() {
            const reqGame = prompt("Masukkan nama game/produk atau SKU yang ingin Anda request ke admin NexShop:");
            if (reqGame && reqGame.trim()) {
                const url = linkWhatsApp("Halo Admin NexShop, saya mitra reseller ingin request penambahan produk baru: " + reqGame.trim());
                if (!url) {
                    showToast("Kontak admin belum tersedia. Coba muat ulang halaman.");
                    return;
                }
                window.open(url, "_blank", "noopener");
            }
        }

        function escapeHtml(str) {
            return String(str || "").replace(/[&<>"']/g, function(m) {
                return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
            });
        }

        function copyPortalSku(encodedSku) {
            const sku = decodeURIComponent(encodedSku || "");
            navigator.clipboard.writeText(sku)
                .then(() => showToast(`SKU ${sku} disalin!`))
                .catch(() => showToast("Gagal menyalin SKU."));
        }

        function openPortalPurchase(encodedSku) {
            if (currentResellerStatus !== "approved") {
                showToast("Pembelian harga reseller aktif setelah akun disetujui admin.");
                return;
            }
            const sku = decodeURIComponent(encodedSku || "");
            selectedPortalProduct = allProducts.find((product) => product.kode_produk === sku) || null;
            if (!selectedPortalProduct) {
                showToast("Produk tidak ditemukan. Muat ulang katalog lalu coba lagi.");
                return;
            }

            document.getElementById("portalPurchaseProduct").textContent = selectedPortalProduct.nama;
            document.getElementById("portalPurchaseSku").textContent = selectedPortalProduct.kode_produk;
            document.getElementById("portalPurchasePrice").textContent = `Rp ${Number(selectedPortalProduct.harga_modal_reseller || 0).toLocaleString("id-ID")}`;
            document.getElementById("portalPurchaseTarget").value = "";
            document.getElementById("portalPurchaseServer").value = "";
            document.getElementById("portalPurchasePhone").value = currentResellerProfile.phone || "";
            document.getElementById("portalPurchaseServerRow").hidden = !selectedPortalProduct.butuh_server_id;
            document.getElementById("portalPurchaseServer").required = !!selectedPortalProduct.butuh_server_id;
            document.getElementById("portalPurchaseError").textContent = "";
            document.getElementById("portalPurchaseOverlay").hidden = false;
            document.body.classList.add("pr-kunci-gulir");
            setTimeout(() => document.getElementById("portalPurchaseTarget").focus(), 0);
        }

        function closePortalPurchase() {
            document.getElementById("portalPurchaseOverlay").hidden = true;
            document.body.classList.remove("pr-kunci-gulir");
            selectedPortalProduct = null;
        }

        document.getElementById("portalPurchaseOverlay").addEventListener("click", (event) => {
            if (event.target.id === "portalPurchaseOverlay") closePortalPurchase();
        });
        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && !document.getElementById("portalPurchaseOverlay").hidden) closePortalPurchase();
        });
        document.getElementById("portalPurchaseForm").addEventListener("submit", async (event) => {
            event.preventDefault();
            if (!selectedPortalProduct) return;

            const submit = document.getElementById("portalPurchaseSubmit");
            const error = document.getElementById("portalPurchaseError");
            const tujuan = document.getElementById("portalPurchaseTarget").value.trim();
            const serverId = document.getElementById("portalPurchaseServer").value.trim();
            error.textContent = "";
            submit.disabled = true;
            submit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" class="pr-spin"><circle cx="12" cy="12" r="8.4" stroke-dasharray="34 14"/></svg> Memproses';

            try {
                const response = await fetch(`${API_BASE}/topup`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${getResellerToken()}`
                    },
                    body: JSON.stringify({
                        kode_produk: selectedPortalProduct.kode_produk,
                        tujuan,
                        server_id: serverId || undefined,
                        recipient_email: currentResellerProfile.email || undefined,
                        recipient_phone: currentResellerProfile.phone_normalized || currentResellerProfile.phone || "",
                        payment_method: "wallet"
                    })
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(data.message || "Pembelian gagal diproses");

                const orderId = data.order_id || data.orderId || "";
                closePortalPurchase();
                showToast(orderId ? `Pesanan ${orderId} berhasil dibuat.` : "Pesanan berhasil dibuat.");
                allOrders = [];
                await loadPortalOverview();
                loadPortalOrders();
            } catch (purchaseError) {
                error.textContent = purchaseError.message || "Pembelian gagal diproses.";
            } finally {
                submit.disabled = false;
                submit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.6" y="10.4" width="14.8" height="9.4" rx="2"/><path d="M8.2 10.4V7.8a3.8 3.8 0 0 1 7.6 0v2.6"/><path d="M12 14.2v2.2"/></svg> Bayar Sekarang';
            }
        });

        // ===========================================================
        // FOTO KTP — WAJIB LEWAT KAMERA
        //
        // Tidak ada input file sama sekali, dan itu disengaja: kalau berkas
        // boleh dipilih dari galeri, pendaftar bisa memakai foto KTP orang
        // lain atau hasil suntingan. Dengan memotret langsung, kartu
        // fisiknya harus benar-benar ada di depan kamera.
        // ===========================================================
        let ktpFileHasil = null;   // File hasil pemotretan, siap diunggah
        let ktpPreviewUrl = null;  // object URL untuk pratinjau

        function ktpEl(id) { return document.getElementById(id); }

        function ktpPanel(nama) {
            ["ktpIdlePanel", "ktpCamPanel", "ktpHasilPanel"].forEach((id) => {
                const el = ktpEl(id);
                if (el) el.hidden = (id !== nama);
            });
        }

        function ktpPesan(pesan, jenis) {
            const status = ktpEl("ktpStatus");
            if (status && jenis !== "error") {
                status.textContent = pesan || "";
                status.classList.toggle("is-warning", jenis === "peringatan");
                status.classList.toggle("is-ready", jenis === "siap");
            }
            const err = ktpEl("ktpErrorText");
            if (err) {
                if (jenis === "error" && pesan) { err.textContent = pesan; err.classList.remove("hidden"); }
                else { err.classList.add("hidden"); err.textContent = ""; }
            }
        }

        function ktpBersihkanPreview() {
            if (ktpPreviewUrl) { try { URL.revokeObjectURL(ktpPreviewUrl); } catch (_) {} ktpPreviewUrl = null; }
            const img = ktpEl("ktpHasilImg");
            if (img) img.removeAttribute("src");
        }

        async function startKtpCam() {
            ktpPesan("", null);
            if (!window.NexShopKtpCamera) {
                ktpPesan("Fitur kamera belum termuat. Muat ulang halaman ini.", "error");
                return;
            }
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                ktpPesan("Peramban ini tidak mendukung akses kamera. Coba buka lewat Chrome atau Safari terbaru.", "error");
                return;
            }

            ktpBersihkanPreview();
            ktpFileHasil = null;
            if (window.perbaruiSyaratKirim) perbaruiSyaratKirim();
            ktpPanel("ktpCamPanel");
            const tombol = ktpEl("btnAmbilKtp");
            if (tombol) tombol.disabled = true;

            try {
                await window.NexShopKtpCamera.mulai({
                    video: ktpEl("ktpVideo"),
                    onStatus: (pesan, jenis) => {
                        ktpPesan(pesan, jenis);
                        // Tombol baru aktif setelah kartunya benar-benar terlihat.
                        if (tombol) tombol.disabled = (jenis === "peringatan");
                    },
                    onHasil: () => {}
                });
            } catch (err) {
                const pesan = String(err && err.message || "");
                ktpPanel("ktpIdlePanel");
                ktpPesan(
                    /permission|denied|notallowed/i.test(pesan)
                        ? "Akses kamera ditolak. Izinkan kamera di pengaturan peramban lalu coba lagi."
                        : /notfound|devices/i.test(pesan)
                            ? "Kamera tidak ditemukan di perangkat ini."
                            : (pesan || "Gagal membuka kamera."),
                    "error"
                );
            }
        }

        async function ambilKtp() {
            if (!window.NexShopKtpCamera) return;
            const tombol = ktpEl("btnAmbilKtp");
            if (tombol) tombol.disabled = true;

            const hasil = await window.NexShopKtpCamera.ambil();
            window.NexShopKtpCamera.hentikan();

            if (!hasil || !hasil.ok) {
                ktpPanel("ktpIdlePanel");
                ktpPesan((hasil && hasil.pesan) || "Gagal mengambil foto. Coba lagi.", "error");
                return;
            }

            ktpFileHasil = hasil.file;
            if (window.perbaruiSyaratKirim) perbaruiSyaratKirim();
            ktpBersihkanPreview();
            ktpPreviewUrl = URL.createObjectURL(hasil.file);
            ktpEl("ktpHasilImg").src = ktpPreviewUrl;
            ktpPanel("ktpHasilPanel");

            // KTP baru = verifikasi wajah lama tidak berlaku lagi.
            if (typeof resetFaceVerification === "function") resetFaceVerification();
        }

        function batalKtpCam() {
            if (window.NexShopKtpCamera) window.NexShopKtpCamera.hentikan();
            ktpPanel(ktpFileHasil ? "ktpHasilPanel" : "ktpIdlePanel");
        }

        // Handler untuk atribut data-csp-onclick (CSP melarang onclick inline).
        window.hstartKtpCam = () => { startKtpCam(); };
        window.hambilKtp = () => { ambilKtp(); };
        window.hbatalKtpCam = () => { batalKtpCam(); };

        async function uploadKtpFile(file) {
            const formData = new FormData();
            formData.append("image", file);
            const token = getResellerToken();
            const headers = {};
            if (token) headers["Authorization"] = `Bearer ${token}`;

            const res = await fetch(`${API_BASE}/upload/image?type=kyc`, {
                method: "POST",
                headers,
                body: formData
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.message || "Gagal mengunggah foto KTP");
            return data.url || data.imageUrl || "";
        }

        // ===========================================================
        // VERIFIKASI WAJAH (SELFIE + LIVENESS)
        //
        // Unggah foto KTP saja tidak membuktikan pemohon adalah orang di KTP
        // itu — siapa pun bisa mengunggah foto KTP orang lain. Di sini wajah
        // di foto KTP dicocokkan dengan selfie yang diambil langsung dari
        // kamera, ditambah gerakan liveness supaya foto diam / foto layar HP
        // tidak lolos.
        //
        // Semua perhitungan jalan di HP pendaftar (server cuma 1 core).
        // Hasilnya dikirim ke server sebagai bahan pertimbangan admin, dan
        // admin tetap yang memutuskan ACC/tolak.
        // ===========================================================
        let faceStream = null;
        let faceHasil = null;   // hasil verifikasi yang siap dikirim
        let faceSedangJalan = false;

        function faceEl(id) { return document.getElementById(id); }

        function faceTampilkanPanel(nama) {
            ["faceIdlePanel", "faceCameraPanel", "faceDonePanel"].forEach((id) => {
                const el = faceEl(id);
                if (el) el.hidden = (id !== nama);
            });
        }

        function facePesanError(pesan) {
            const el = faceEl("faceErrorText");
            if (!el) return;
            if (!pesan) { el.classList.add("hidden"); el.textContent = ""; return; }
            el.textContent = pesan;
            el.classList.remove("hidden");
        }

        // Bilah kemajuan: JANGAN pakai bar.style.width (diblokir CSP).
        // Pakai variabel CSS + kelas, keduanya tidak dibatasi CSP.
        function faceSetProgress(persen) {
            const angka = Math.max(0, Math.min(100, Math.round(persen)));
            const bar = faceEl("faceProgressBar");
            if (bar) bar.style.setProperty("--pr-maju", angka + "%");
            const teks = faceEl("faceGerakTeks");
            if (teks) teks.textContent = angka >= 100 ? "Selesai" : angka + "%";
        }

        // Tampilkan isyarat arah (gaya Shopee): panah menyala + lingkaran
        // bergeser sesuai gerakan yang diminta.
        function faceSetArah(arah) {
            const lingkaran = faceEl("faceGuide");
            const kiri = faceEl("facePanahKiri");
            const kanan = faceEl("facePanahKanan");
            const perintah = faceEl("facePerintah");
            if (lingkaran) {
                lingkaran.classList.toggle("is-kiri", arah === "kiri");
                lingkaran.classList.toggle("is-kanan", arah === "kanan");
                lingkaran.classList.toggle("is-pas", arah === "tengah");
            }
            if (kiri) kiri.classList.toggle("is-tampil", arah === "kiri");
            if (kanan) kanan.classList.toggle("is-tampil", arah === "kanan");
            if (perintah) {
                perintah.textContent = arah === "kiri" ? "Tengok ke KIRI perlahan"
                    : arah === "kanan" ? "Tengok ke KANAN perlahan"
                    : "Posisikan wajah di dalam lingkaran";
            }
            // Tandai pil gerakan yang sedang aktif
            document.querySelectorAll("#faceDaftarGerak .pr-wajah-gerak-pil").forEach((pil) => {
                const cocok = pil.dataset.gerak === arah;
                pil.classList.toggle("is-aktif", cocok);
                if (cocok) pil.classList.remove("is-selesai");
            });
        }

        // Tandai satu gerakan selesai
        function faceTandaiGerakSelesai(arah) {
            const pil = document.querySelector(`#faceDaftarGerak .pr-wajah-gerak-pil[data-gerak="${arah}"]`);
            if (pil) { pil.classList.remove("is-aktif"); pil.classList.add("is-selesai"); }
        }

        function faceStopKamera() {
            if (faceStream) {
                faceStream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
                faceStream = null;
            }
            const v = faceEl("faceVideo");
            if (v) v.srcObject = null;
        }

        function resetFaceVerification() {
            faceStopKamera();
            faceHasil = null;
            if (window.perbaruiSyaratKirim) perbaruiSyaratKirim();
            faceSedangJalan = false;
            facePesanError("");
            faceSetProgress(0);
            // Kembalikan penanda gerakan ke keadaan awal
            document.querySelectorAll("#faceDaftarGerak .pr-wajah-gerak-pil").forEach((pil) => {
                pil.classList.remove("is-aktif", "is-selesai");
            });
            faceSetArah("tengah");
            faceTampilkanPanel("faceIdlePanel");
        }

        async function startFaceScan() {
            if (faceSedangJalan) return;
            facePesanError("");

            const fileKtp = ktpFileHasil;
            if (!fileKtp) {
                facePesanError("Potret KTP dulu di bagian atas, lalu jalankan verifikasi wajah.");
                return;
            }
            if (!window.NexShopFaceVerification) {
                facePesanError("Fitur verifikasi wajah belum termuat. Muat ulang halaman ini.");
                return;
            }
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                facePesanError("Peramban kamu tidak mendukung akses kamera. Coba buka lewat Chrome atau Safari terbaru.");
                return;
            }

            faceSedangJalan = true;
            faceHasil = null;
            if (window.perbaruiSyaratKirim) perbaruiSyaratKirim();
            faceTampilkanPanel("faceCameraPanel");
            faceSetProgress(8);
            const statusEl = faceEl("faceStatus");
            if (statusEl) statusEl.textContent = "Meminta izin kamera…";

            try {
                faceStream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 540 } },
                    audio: false
                });
                const video = faceEl("faceVideo");
                video.srcObject = faceStream;
                await video.play().catch(() => {});

                faceSetProgress(20);
            faceSetArah("tengah");

                const hasil = await window.NexShopFaceVerification.verifikasiWajah({
                    video,
                    fileKtp,
                    onProgress: (pesan, tahap) => {
                        if (statusEl) statusEl.textContent = pesan;
                        // Saat mengunduh model, bilah mengikuti persentase
                        // unduhan yang sebenarnya (10-70%). Sebelumnya bilah
                        // hanya melompat ke angka tetap sambil menunggu
                        // unduhan 6,15 MB — terlihat seperti macet.
                        if (tahap === "unduh") {
                            const m = /(\d+)%/.exec(pesan);
                            const persen = m ? Number(m[1]) : 0;
                            faceSetProgress(10 + Math.round(persen * 0.6));
                        }
                        if (tahap === "memuat") faceSetProgress(75);
                        if (tahap === "ktp") faceSetProgress(80);
                        if (tahap === "liveness") {
                            faceSetProgress(88);
                            // Isyarat arah gaya Shopee: panah menyala dan
                            // lingkaran bergeser sesuai gerakan yang diminta.
                            const arahDiminta = /kiri/i.test(pesan) ? "kiri"
                                : /kanan/i.test(pesan) ? "kanan"
                                : "tengah";
                            faceSetArah(arahDiminta);
                            if (arahDiminta === "tengah") faceTandaiGerakSelesai("tengah");
                            else faceTandaiGerakSelesai(arahDiminta === "kiri" ? "kanan" : "kiri");
                        }
                        if (tahap === "selfie") faceSetProgress(94);
                    }
                });

                faceStopKamera();

                if (!hasil.ok) {
                    faceSetProgress(0);
                    faceTampilkanPanel("faceIdlePanel");
                    facePesanError(hasil.pesan || "Verifikasi wajah gagal. Coba lagi.");
                    faceSedangJalan = false;
                    return;
                }

                faceHasil = hasil;
                if (window.perbaruiSyaratKirim) perbaruiSyaratKirim();
                faceSetProgress(100);
                ["tengah", "kiri", "kanan"].forEach(faceTandaiGerakSelesai);
                faceSetArah("tengah");
                faceTampilkanPanel("faceDonePanel");

                const badge = faceEl("faceResultBadge");
                const teks = faceEl("faceResultText");
                if (badge) {
                    badge.textContent = `${hasil.skor}%`;
                    badge.className = "face-result-badge " + (hasil.sangatCocok ? "is-good" : hasil.cocok ? "is-warn" : "is-bad");
                }
                if (teks) {
                    teks.textContent = hasil.sangatCocok
                        ? "Wajah sangat mirip dengan foto KTP. Hasil ini akan ditinjau admin bersama berkas lainnya."
                        : hasil.cocok
                            ? "Wajah cukup mirip dengan foto KTP. Admin akan meninjau hasilnya."
                            : "Kemiripan wajah rendah. Pastikan foto KTP jelas dan pencahayaan cukup, lalu coba lagi — pengajuan tetap bisa dikirim dan akan ditinjau admin.";
                }
            } catch (err) {
                faceStopKamera();
                faceSetProgress(0);
                faceTampilkanPanel("faceIdlePanel");
                const pesan = String(err && err.message || "");
                facePesanError(
                    /permission|denied|notallowed/i.test(pesan)
                        ? "Akses kamera ditolak. Izinkan kamera di pengaturan peramban lalu coba lagi."
                        : /notfound|devices/i.test(pesan)
                            ? "Kamera tidak ditemukan di perangkat ini."
                            : (pesan || "Verifikasi wajah gagal. Coba lagi.")
                );
            } finally {
                faceSedangJalan = false;
            }
        }

        function cancelFaceScan() {
            faceStopKamera();
            faceSedangJalan = false;
            faceSetProgress(0);
            faceTampilkanPanel("faceIdlePanel");
        }

        async function uploadSelfie(blob) {
            const formData = new FormData();
            formData.append("image", blob, "selfie.jpg");
            const token = getResellerToken();
            const headers = {};
            if (token) headers["Authorization"] = `Bearer ${token}`;

            const res = await fetch(`${API_BASE}/upload/image?type=kyc`, {
                method: "POST",
                headers,
                body: formData
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.message || "Gagal mengunggah foto selfie");
            return data.url || data.imageUrl || "";
        }

        // Handler untuk atribut data-csp-onclick (CSP melarang onclick inline).
        window.hstartFaceScan = () => { startFaceScan(); };
        window.hcancelFaceScan = () => { cancelFaceScan(); };

        // ===========================================================
        // NAVIGASI DUA LANGKAH
        //
        // PENTING: tidak memakai reportValidity(). Di iOS Safari, fungsi itu
        // sering TIDAK menampilkan apa pun — tombolnya terasa mati total
        // tanpa keterangan, persis keluhan yang dilaporkan. Di sini pesan
        // kesalahan ditulis sendiri ke elemen di bawah field, jadi selalu
        // terlihat di peramban apa pun.
        // ===========================================================
        /**
         * Siapkan model wajah di latar belakang saat pendaftar baru sampai
         * di langkah verifikasi.
         *
         * Alasannya: model berukuran 6,15 MB. Kalau baru diunduh setelah
         * tombol ditekan, pendaftar menunggu lama tanpa kabar. Dengan
         * dimulai lebih awal (saat dia masih memotret KTP), sebagian besar
         * sudah terunduh saat dibutuhkan.
         *
         * Kegagalan di sini diabaikan dengan sengaja — pemuatan sebenarnya
         * terjadi saat tombol ditekan, lengkap dengan pesan kesalahannya.
         */
        let pemanasanWajahSudahJalan = false;
        function panaskanModelWajah() {
            if (pemanasanWajahSudahJalan) return;
            if (!window.NexShopFaceVerification) return;
            pemanasanWajahSudahJalan = true;
            try {
                window.NexShopFaceVerification.ensureModels({ unduhDulu: true })
                    .then(() => console.log("[face-verify] model siap lebih awal"))
                    .catch((e) => {
                        console.log("[face-verify] pemanasan gagal, akan dicoba lagi saat tombol ditekan:", e && e.message);
                        pemanasanWajahSudahJalan = false;
                    });
            } catch (_) { pemanasanWajahSudahJalan = false; }
        }

        function tampilkanLangkah(nomor) {
            const s1 = document.getElementById("regStep1");
            const s2 = document.getElementById("regStep2");
            if (!s1 || !s2) return;
            s1.hidden = nomor !== 1;
            s2.hidden = nomor !== 2;

            document.querySelectorAll(".reg-step").forEach((el) => {
                const n = Number(el.dataset.step);
                el.classList.toggle("is-active", n === nomor);
                el.classList.toggle("is-done", n < nomor);
            });

            // Gulir ke atas form, bukan ke seluruh kartu: kartu itu berisi
            // juga panel login sehingga posisinya bisa melompat jauh.
            const panel = nomor === 1 ? s1 : s2;
            if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });

            // Langkah 2 butuh model wajah: mulai unduh sekarang juga.
            if (nomor === 2) panaskanModelWajah();
        }

        function pesanField(id, pesan) {
            const el = document.getElementById(id);
            if (!el) return;
            const kotak = el.closest("div") || el.parentElement;
            let pesanEl = kotak ? kotak.querySelector(".reg-error-inline") : null;
            if (!pesanEl && kotak) {
                pesanEl = document.createElement("small");
                pesanEl.className = "reg-error-inline";
                kotak.appendChild(pesanEl);
            }
            if (pesanEl) {
                if (pesan) { pesanEl.textContent = pesan; pesanEl.hidden = false; }
                else { pesanEl.textContent = ""; pesanEl.hidden = true; }
            }
            el.classList.toggle("is-salah", !!pesan);
            el.setAttribute("aria-invalid", pesan ? "true" : "false");
        }

        function bersihkanPesan() {
            document.querySelectorAll("#regStep1 .reg-error-inline").forEach((e) => { e.hidden = true; e.textContent = ""; });
            document.querySelectorAll("#regStep1 input, #regStep1 select").forEach((e) => { e.classList.remove("is-salah"); e.removeAttribute("aria-invalid"); });
            const channelError = document.getElementById("channelError");
            if (channelError) channelError.hidden = true;
            document.querySelectorAll(".channel-card").forEach((c) => c.classList.remove("is-salah"));
        }

        /**
         * Periksa isian langkah 1 dan kembalikan daftar kesalahan.
         * Dipisah dari lanjutStep2 supaya bisa diuji tanpa mengubah tampilan.
         */
        function periksaStep1() {
            const salah = [];
            const nilai = (id) => (document.getElementById(id) || {}).value || "";

            const email = nilai("regEmail").trim();
            if (!email) salah.push(["regEmail", "Email belum diisi."]);
            else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) salah.push(["regEmail", "Format email belum benar. Contoh: nama@domain.com"]);

            const pw = nilai("regPassword");
            if (!pw) salah.push(["regPassword", "Password belum diisi."]);
            else if (pw.length < 8) salah.push(["regPassword", "Password minimal 8 karakter (sekarang " + pw.length + ")."]);

            const pw2 = nilai("regPassword2");
            if (!pw2) salah.push(["regPassword2", "Ulangi password belum diisi."]);
            else if (pw !== pw2) salah.push(["regPassword2", "Password dan ulanginya belum sama."]);

            const nama = nilai("regFullname").trim();
            if (!nama) salah.push(["regFullname", "Nama lengkap belum diisi."]);
            else if (nama.length < 3) salah.push(["regFullname", "Nama terlalu pendek — tulis sesuai KTP."]);

            const wa = nilai("regWhatsapp").replace(/[\s\-().+]/g, "");
            if (!wa) salah.push(["regWhatsapp", "Nomor WhatsApp belum diisi."]);
            else if (!/^(0|62)\d{8,13}$/.test(wa)) salah.push(["regWhatsapp", "Nomor WhatsApp belum benar. Contoh: 081234567890"]);

            const nik = nilai("regNik").replace(/\s/g, "");
            if (!nik) salah.push(["regNik", "NIK belum diisi."]);
            else if (!/^\d{16}$/.test(nik)) salah.push(["regNik", "NIK harus 16 angka (sekarang " + nik.length + ")."]);

            const channel = document.getElementById("regChannel");
            if (!channel || !channel.value) salah.push(["regChannel", "Pilih salah satu cara jualan dulu."]);

            return salah;
        }

        function lanjutStep2() {
            const errEl = document.getElementById("regErrorMsg");
            prSembunyi(errEl);
            bersihkanPesan();

            const salah = periksaStep1();
            if (salah.length) {
                // Tandai SEMUA yang salah, bukan hanya yang pertama — supaya
                // pendaftar tidak memperbaiki satu per satu lalu ditolak lagi.
                salah.forEach(([id, pesan]) => {
                    if (id === "regChannel") {
                        const kotak = document.getElementById("channelError");
                        if (kotak) { kotak.textContent = pesan; kotak.hidden = false; }
                        document.querySelectorAll(".channel-card").forEach((c) => c.classList.add("is-salah"));
                    } else {
                        pesanField(id, pesan);
                    }
                });

                errEl.textContent = salah.length === 1
                    ? "Ada 1 isian yang perlu diperbaiki sebelum lanjut."
                    : `Ada ${salah.length} isian yang perlu diperbaiki sebelum lanjut.`;
                prTampil(errEl);
                errEl.scrollIntoView({ behavior: "smooth", block: "center" });

                const pertama = document.getElementById(salah[0][0]);
                if (pertama && typeof pertama.focus === "function") pertama.focus();
                return;
            }

            tampilkanLangkah(2);
        }

        function kembaliStep1() {
            tampilkanLangkah(1);
        }

        window.hlanjutStep2 = () => { lanjutStep2(); };
        window.hkembaliStep1 = () => { kembaliStep1(); };

        // ── Kekuatan password & kecocokan ulangi password ──
        function nilaiKekuatan(pw) {
            if (!pw) return { skor: 0, teks: "Minimal 8 karakter", kelas: "" };
            let skor = 0;
            if (pw.length >= 8) skor++;
            if (pw.length >= 12) skor++;
            if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) skor++;
            if (/\d/.test(pw)) skor++;
            if (/[^A-Za-z0-9]/.test(pw)) skor++;
            if (skor <= 1) return { skor: 1, teks: "Lemah — tambah panjang & variasinya", kelas: "is-lemah" };
            if (skor === 2) return { skor: 2, teks: "Cukup", kelas: "is-cukup" };
            if (skor === 3) return { skor: 3, teks: "Kuat", kelas: "is-kuat" };
            return { skor: 4, teks: "Sangat kuat", kelas: "is-sangat" };
        }

        function perbaruiKekuatan() {
            const pw = (document.getElementById("regPassword") || {}).value || "";
            const k = nilaiKekuatan(pw);
            const wadah = document.getElementById("pwStrength");
            const teks = document.getElementById("pwStrengthText");
            if (wadah) {
                wadah.className = "pw-strength " + (pw ? k.kelas : "");
                const isi = wadah.querySelector(".pw-strength-bar i");
                // Variabel CSS, bukan gaya inline (diblokir CSP).
            if (isi) isi.style.setProperty("--pr-maju", (pw ? (k.skor / 4) * 100 : 0) + "%");
            }
            if (teks) teks.textContent = k.teks;
        }

        function perbaruiKecocokan() {
            const a = (document.getElementById("regPassword") || {}).value || "";
            const b = (document.getElementById("regPassword2") || {}).value || "";
            const hint = document.getElementById("pwMatchHint");
            if (!hint) return;
            if (!b) {
                hint.textContent = "Harus sama dengan password di atas.";
                hint.className = "reg-hint";
                pesanField("regPassword2", "");
                return;
            }
            if (a === b) {
                hint.textContent = "Password sudah sama.";
                hint.className = "reg-hint is-ok";
                pesanField("regPassword2", "");
            } else {
                hint.textContent = "Belum sama dengan password di atas.";
                hint.className = "reg-hint is-salah";
            }
        }

        (function pasangPemantauPassword() {
            const a = document.getElementById("regPassword");
            const b = document.getElementById("regPassword2");
            if (a) a.addEventListener("input", () => { perbaruiKekuatan(); perbaruiKecocokan(); pesanField("regPassword", ""); });
            if (b) b.addEventListener("input", () => { perbaruiKecocokan(); pesanField("regPassword2", ""); });
            // Hapus tanda salah begitu pendaftar memperbaiki isian, supaya
            // tanda merah tidak tertinggal di field yang sudah benar.
            ["regEmail", "regFullname", "regWhatsapp", "regNik"].forEach((id) => {
                const el = document.getElementById(id);
                if (el) el.addEventListener("input", () => pesanField(id, ""));
            });
        })();

        // ===========================================================
        // EFEK VISUAL (diadaptasi dari ReactBits)
        // ===========================================================
        // Sumber: github.com/DavidHDev/react-bits (MIT + Commons Clause)
        // ReactBits adalah komponen React; portal ini HTML+JS murni, jadi
        // yang diambil tekniknya lalu ditulis ulang tanpa React.
        // ===========================================================

        /**
         * SpotlightCard: sorot cahaya mengikuti posisi kursor.
         * ReactBits menaruh radial-gradient di ::before dan menggerakkan
         * posisinya lewat CSS var (--mouse-x/--mouse-y). Di sini sama,
         * tapi hanya aktif kalau perangkat punya penunjuk presisi —
         * di layar sentuh efek ini tidak terlihat dan hanya membebani.
         */
        (function pasangSpotlight() {
            if (window.matchMedia("(hover: none)").matches) return;
            const kartu = document.querySelectorAll(".pr-spot");
            if (!kartu.length) return;
            kartu.forEach((k) => {
                k.addEventListener("pointermove", (ev) => {
                    const r = k.getBoundingClientRect();
                    k.style.setProperty("--mx", (ev.clientX - r.left) + "px");
                    k.style.setProperty("--my", (ev.clientY - r.top) + "px");
                });
            });
        })();

        /**
         * TOMBOL "TAMPILKAN / SEMBUNYIKAN" PASSWORD
         * =========================================
         *
         * MENGGANTIKAN SAKELAR GESER YANG SALAH POLA.
         *
         * Sakelar geser terlihat modern, tapi untuk menampilkan password itu
         * pola yang keliru:
         *
         *   1. Sakelar berarti PENGATURAN ("fitur ini aktif"), sedangkan
         *      menampilkan password adalah PERINTAH ("lakukan ini sekarang").
         *   2. Pembaca layar mengumumkannya "on/off" — membingungkan. NVDA
         *      pernah salah mengumumkannya sebagai kotak centang.
         *   3. Label "Tersembunyi/Terlihat" menerangkan KEADAAN, bukan
         *      tindakan. Pengguna harus membaca dulu untuk tahu apa yang akan
         *      terjadi kalau ditekan.
         *
         * Yang dipakai sekarang mengikuti panduan GOV.UK dan WCAG 4.1.2/4.1.3:
         *   - tombol sungguhan (<button type="button">), bukan ikon mati
         *   - teks menyebut TINDAKAN berikutnya: "Tampilkan" / "Sembunyikan"
         *   - aria-pressed menyatakan keadaan
         *   - perubahan diumumkan lewat wilayah status aria-live
         *   - fokus dikembalikan ke kolom isian supaya bisa lanjut mengetik
         *   - password dikembalikan tersembunyi saat formulir dikirim
         *
         * Ikon mata sengaja TIDAK dipakai: ikon saja ambigu dan tidak terbaca
         * pembaca layar. Teks lebih jelas untuk semua orang.
         */
        function pasangSakelarPassword() {
            const pasangan = [
                { sakelar: "sakelarPassword1", input: "regPassword", status: "statusPassword1", nama: "Password" },
                { sakelar: "sakelarPassword2", input: "regPassword2", status: "statusPassword2", nama: "Ulangi password" },
                { sakelar: "sakelarPasswordLogin", input: "loginPassword", status: "statusPasswordLogin", nama: "Password" }
            ];

            pasangan.forEach(({ sakelar, input, status, nama }) => {
                const el = document.getElementById(sakelar);
                const inp = document.getElementById(input);
                if (!el || !inp) return;

                const teksEl = el.querySelector(".pw-lihat__teks");
                const statusEl = document.getElementById(status);

                function terapkan(terlihat) {
                    inp.type = terlihat ? "text" : "password";
                    el.setAttribute("aria-pressed", terlihat ? "true" : "false");
                    // Teks menyebut tindakan BERIKUTNYA, bukan keadaan sekarang
                    if (teksEl) teksEl.textContent = terlihat ? "Sembunyikan" : "Tampilkan";
                    el.setAttribute("aria-label", (terlihat ? "Sembunyikan " : "Tampilkan ") + nama.toLowerCase());
                    // Umumkan perubahan — TANPA menyebut isi passwordnya
                    if (statusEl) {
                        statusEl.textContent = terlihat
                            ? nama + " sekarang terlihat di layar."
                            : nama + " kembali tersembunyi.";
                    }
                }

                el.addEventListener("click", () => {
                    const terlihat = inp.type === "password";
                    terapkan(terlihat);
                    // Kembalikan fokus ke kolom supaya pengguna bisa lanjut mengetik
                    inp.focus();
                });

                // Saat formulir dikirim, kembalikan ke tersembunyi supaya
                // password tidak tertinggal terlihat di layar.
                const form = inp.closest("form");
                if (form) {
                    form.addEventListener("submit", () => terapkan(false));
                }
            });
        }
        pasangSakelarPassword();

        // ── Pilih cara jualan (kartu) ──
        function pilihChannel(kartu) {
            const nilai = kartu.getAttribute("data-value");
            const select = document.getElementById("regChannel");
            if (select) select.value = nilai;

            document.querySelectorAll(".channel-card").forEach((c) => {
                const aktif = c === kartu;
                c.classList.toggle("is-aktif", aktif);
                c.setAttribute("aria-checked", aktif ? "true" : "false");
                c.classList.remove("is-salah");
            });

            const err = document.getElementById("channelError");
            if (err) err.hidden = true;
        }
        window.hpilihChannel = (ev) => { pilihChannel(ev.currentTarget || ev.target.closest(".channel-card")); };

        // ── Submit Register ──
        // ===========================================================
// SYARAT KIRIM: tampilkan APA yang masih kurang
// ===========================================================
// Pengguna sebelumnya menekan "Kirim Pengajuan", tidak terjadi apa-apa,
// lalu mengira halamannya rusak. Sekarang daftar syarat ini mencentang
// dirinya sendiri, dan tombol kirim menampilkan keadaannya dengan jujur.
function perbaruiSyaratKirim() {
    const ktpSiap = !!ktpFileHasil;
    const wajahSiap = !!faceHasil;
    const captchaSiap = !!window.__captchaRegisterSiap;

    const atur = (id, siap, proses) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.toggle("is-selesai", siap);
        el.classList.toggle("is-proses", !siap && !!proses);
        el.classList.toggle("is-belum", !siap && !proses);
    };
    atur("syaratKtp", ktpSiap, false);
    atur("syaratWajah", wajahSiap, ktpSiap && !wajahSiap);
    atur("syaratCaptcha", captchaSiap, false);

    const btn = document.getElementById("btnRegisterSubmit");
    const teks = document.getElementById("btnRegisterSubmitTeks");
    if (!btn) return;

    const semuaSiap = ktpSiap && wajahSiap && captchaSiap;
    btn.setAttribute("aria-disabled", semuaSiap ? "false" : "true");
    if (teks) {
        teks.textContent = semuaSiap
            ? "Kirim Pengajuan"
            : (!ktpSiap ? "Potret KTP dulu"
                : (!wajahSiap ? "Verifikasi wajah dulu"
                    : "Selesaikan verifikasi keamanan"));
    }
}
window.perbaruiSyaratKirim = perbaruiSyaratKirim;

document.addEventListener("DOMContentLoaded", perbaruiSyaratKirim);
        perbaruiSyaratKirim();

        document.getElementById("formResellerRegister").addEventListener("submit", async (e) => {
            e.preventDefault();
            const errEl = document.getElementById("regErrorMsg");
            const btn = document.getElementById("btnRegisterSubmit");
            prSembunyi(errEl);

            // Periksa ulang isian langkah 1: pendaftar bisa kembali ke langkah 1
            // lalu mengosongkan field setelah lolos validasi pertama.
            const salahStep1 = periksaStep1();
            if (salahStep1.length) {
                tampilkanLangkah(1);
                bersihkanPesan();
                salahStep1.forEach(([id, pesan]) => {
                    if (id === "regChannel") {
                        const kotak = document.getElementById("channelError");
                        if (kotak) { kotak.textContent = pesan; kotak.hidden = false; }
                    } else {
                        pesanField(id, pesan);
                    }
                });
                errEl.textContent = "Ada isian di langkah 1 yang perlu diperbaiki.";
                prTampil(errEl);
                return;
            }

            const file = ktpFileHasil;
            if (!file) {
                errEl.textContent = "Foto KTP belum diambil. Buka kamera di langkah verifikasi lalu potret KTP kamu.";
                prTampil(errEl);
                return;
            }

            btn.disabled = true;
            btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" class="pr-spin"><circle cx="12" cy="12" r="8.4" stroke-dasharray="34 14"/></svg> Memproses...`;

            try {
                const captcha_token = window.NexShopAuthSecurity
                    ? await window.NexShopAuthSecurity.captchaToken("reseller-register")
                    : "";
                if (file && !uploadedKtpUrl) {
                    uploadedKtpUrl = await uploadKtpFile(file);
                }
                // Verifikasi wajah wajib: tanpa selfie + liveness yang berhasil,
                // pendaftaran tidak bisa dikirim. Ini yang membedakan pemohon
                // dari orang yang sekadar mengunggah foto KTP milik orang lain.
                if (!faceHasil) {
                    throw new Error("Verifikasi wajah belum selesai. Klik \"Mulai Verifikasi Wajah\" lalu ikuti instruksinya.");
                }

                btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" class="pr-spin"><circle cx="12" cy="12" r="8.4" stroke-dasharray="34 14"/></svg> Mengunggah selfie...`;
                const selfieUrl = await uploadSelfie(faceHasil.selfie);
                if (!selfieUrl) {
                    throw new Error("Gagal mengunggah foto selfie. Coba ulangi verifikasi wajah.");
                }

                btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" class="pr-spin"><circle cx="12" cy="12" r="8.4" stroke-dasharray="34 14"/></svg> Memproses...`;

                const payload = {
                    email: document.getElementById("regEmail").value.trim(),
                    password: document.getElementById("regPassword").value,
                    fullname: document.getElementById("regFullname").value.trim(),
                    whatsapp: document.getElementById("regWhatsapp").value.trim(),
                    nik: document.getElementById("regNik").value.trim(),
                    store_name: document.getElementById("regStoreName").value.trim(),
                    channel: document.getElementById("regChannel").value,
                    monthly_estimate: document.getElementById("regMonthly").value,
                    note: document.getElementById("regNote").value.trim(),
                    ktp_url: uploadedKtpUrl,
                    selfie_url: selfieUrl,
                    face_match_score: faceHasil.skor,
                    face_liveness_passed: true,
                    captcha_token
                };

                const res = await fetch(`${API_BASE}/reseller/auth/register`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload)
                });
                const data = await res.json().catch(() => ({}));

                // Email yang sudah dipakai akun storefront tidak boleh diarahkan
                // ke login portal. User harus membuat credential portal terpisah.
                if (data.code === "PORTAL_EMAIL_MUST_BE_SEPARATE" || data.code === "PORTAL_EMAIL_ALREADY_REGISTERED") {
                    errEl.textContent = data.message || "Gunakan email dan password Portal Reseller yang berbeda dari akun belanja.";
                    prTampil(errEl);
                    return;
                }

                if (!res.ok) {
                    window.NexShopAuthSecurity?.resetCaptcha("reseller-register");
                    throw new Error(data.message || "Gagal mendaftar reseller");
                }

                window.NexShopAuthSecurity?.resetCaptcha("reseller-register");
                clearResellerSession();
                showPortalAuth("Pendaftaran berhasil. Silakan login dengan credential Portal Reseller yang baru dibuat.");
                switchAuthTab("login");
            } catch (err) {
                // Kesalahan jaringan tidak selalu punya body JSON. Tampilkan
                // arahan yang bisa ditindak, tanpa membocorkan detail server.
                errEl.textContent = err instanceof TypeError
                    ? "Tidak dapat menghubungi server NexShop. Periksa koneksi lalu coba lagi."
                    : (err.message || "Pendaftaran belum dapat diproses. Coba lagi sebentar.");
                prTampil(errEl);
            } finally {
                btn.disabled = false;
                btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="8.4" r="3.6"/><path d="M4.2 19.2c0-3.2 2.6-5.2 5.8-5.2 1.4 0 2.6.4 3.6 1"/><path d="m14.8 17.4 1.7 1.7 3.3-3.4"/></svg> <span>Daftar Akun Portal Reseller &amp; Kirim Berkas KYC</span>`;
            }
        });

        // ── Submit Login ──
        document.getElementById("formResellerLogin").addEventListener("submit", async (e) => {
            e.preventDefault();
            const errEl = document.getElementById("loginErrorMsg");
            const btn = document.getElementById("btnLoginSubmit");
            prSembunyi(errEl);

            btn.disabled = true;
            btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" class="pr-spin"><circle cx="12" cy="12" r="8.4" stroke-dasharray="34 14"/></svg> Masuk...`;

            try {
                const payload = {
                    email: document.getElementById("loginEmail").value.trim(),
                    password: document.getElementById("loginPassword").value,
                    // Token Turnstile JANGAN sampai memblokir login.
                    // captchaToken() melempar kalau token kosong -- dan token
                    // kosong terjadi saat widget GAGAL RENDER (key ditolak
                    // Cloudflare / jaringan memblokir challenges.cloudflare.com).
                    // Kirim string kosong dan BIARKAN SERVER memutuskan:
                    // server sudah tahu apakah Turnstile diwajibkan atau tidak.
                    captcha_token: await (async () => {
                        if (!window.NexShopAuthSecurity) return "";
                        try {
                            return await window.NexShopAuthSecurity.captchaToken("reseller-login") || "";
                        } catch (captchaErr) {
                            return "";
                        }
                    })()
                };

                const res = await portalFetchWithTimeout(`${API_BASE}/reseller/auth/login`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload)
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    window.NexShopAuthSecurity?.resetCaptcha("reseller-login");
                    throw new Error(data.message || "Email atau password salah");
                }

                if (data.code === "PORTAL_2FA_REQUIRED" && data.challenge_token) {
                    showPortalTwoFactorChallenge(data.challenge_token);
                    return;
                }

                window.NexShopAuthSecurity?.resetCaptcha("reseller-login");
                setResellerSession(data.token, data.user);
                showToast("Login berhasil!");
                loadPortalOverview();
            } catch (err) {
                errEl.textContent = err instanceof TypeError
                    ? "Tidak dapat menghubungi server NexShop. Periksa koneksi lalu coba lagi."
                    : (err.message || "Login belum dapat diproses. Coba lagi sebentar.");
                prTampil(errEl);
            } finally {
                btn.disabled = false;
                btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.4 4.8h3.2a1.6 1.6 0 0 1 1.6 1.6v11.2a1.6 1.6 0 0 1-1.6 1.6h-3.2"/><path d="M9.6 12h9"/><path d="m13 8.4 3.6 3.6-3.6 3.6"/><path d="M4.8 4.8v14.4"/></svg> <span>Masuk ke Konsol Distributor</span>`;
            }
        });

        // ── Load Portal Overview ──
        async function loadPortalOverview() {
            const token = getResellerToken();
            const pendingBanner = document.getElementById("tvPendingBanner");

            // Format tanggal lokal dinamis
            const now = new Date();
            const yest = new Date(Date.now() - 86400000);
            const lastM = new Date(now.getFullYear(), now.getMonth() - 1, 1);

            const elToday = document.getElementById("dateLabelToday");
            if (elToday) elToday.textContent = `Hari ini, ${now.toLocaleDateString("id-ID", { day: "numeric", month: "short" })}`;
            const elYest = document.getElementById("dateLabelYesterday");
            if (elYest) elYest.textContent = `Kemarin, ${yest.toLocaleDateString("id-ID", { day: "numeric", month: "short" })}`;
            const elThisM = document.getElementById("dateLabelThisMonth");
            if (elThisM) elThisM.textContent = `Bulan ini, ${now.toLocaleDateString("id-ID", { month: "short" })}`;
            const elLastM = document.getElementById("dateLabelLastMonth");
            if (elLastM) elLastM.textContent = `Bulan lalu, ${lastM.toLocaleDateString("id-ID", { month: "short" })}`;

            try {
                const cachedUser = JSON.parse(sessionStorage.getItem("nexshop-reseller-user") || "{}");
                if (cachedUser.fullname) {
                    document.getElementById("topWidgetFullName").textContent = cachedUser.fullname;
                    document.getElementById("sidebarUserName").textContent = cachedUser.fullname;
                    const inits = cachedUser.fullname.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();
                    document.getElementById("sidebarAvatar").textContent = inits || "NX";
                }
                if (cachedUser.email) {
                    document.getElementById("topWidgetEmail").textContent = cachedUser.email;
                }
            } catch (_) {}

            if (!token) {
                showPortalAuth();
                return;
            }

            let data = null;   // di luar try: supaya bisa dibaca di finally
            try {
                const res = await fetch(`${API_BASE}/reseller/portal/overview`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                data = await res.json().catch(() => ({}));

                if (res.status === 401) {
                    clearResellerSession();
                    showPortalAuth(data.message || "Sesi reseller sudah berakhir. Silakan masuk kembali.");
                    return;
                }

                if (res.status === 403) {
                    if (data.code === "PORTAL_ACCOUNT_REQUIRED" || data.code === "PORTAL_TOKEN_INVALID" || data.code === "PORTAL_IDENTITY_INVALID") {
                        clearResellerSession();
                        showPortalAuth(data.message || "Sesi akun belanja tidak dapat digunakan di Partner Portal. Gunakan akun Portal Reseller terpisah.");
                        return;
                    }
                    if (data.code === "RESELLER_NOT_REGISTERED") {
                        // Akun ini valid tapi belum pernah daftar jadi reseller sama
                        // sekali -- jangan tampilkan dashboard, arahkan ke form daftar.
                        clearResellerSession();
                        showPortalAuth();
                        switchAuthTab("register");
                        if (typeof showToast === "function") {
                            showToast(data.message || "Kamu belum terdaftar sebagai reseller. Silakan daftar dulu.");
                        }
                        return;
                    }
                }
                
                if (res.status === 503 && (data.code === "RESELLER_NOT_SETUP" || data.code === "RESELLER_PORTAL_NOT_SETUP")) {
                    clearResellerSession();
                    showPortalAuth();
                    const errEl = document.getElementById("loginErrorMsg");
                    if (errEl) {
                        errEl.textContent = data.message || "Portal Reseller belum siap di server. Admin perlu menerapkan migration terbaru.";
                        prTampil(errEl);
                    }
                    return;
                }

                if (!res.ok) {
                    throw new Error(data.message || "Sesi reseller tidak dapat diverifikasi.");
                }
                if (!data.user) {
                    throw new Error("Respons sesi reseller tidak valid.");
                }

                // Dashboard baru boleh terlihat setelah token diverifikasi server
                // dan overview mengembalikan identitas reseller yang sah.
                showPortalDashboard();
                {
                    currentResellerStatus = String(data.user.reseller_status || "none").toLowerCase();
                    const isApproved = (currentResellerStatus === "approved");
                    currentResellerProfile = {
                        email: data.user.email || "",
                        phone: data.user.phone || ""
                    };
                    const fullname = data.user.fullname || "Mitra Reseller";
                    const email = data.user.email || "";
                    // Jangan mengarang kode member. Kalau server belum
                    // mengirimkannya, tampilkan tanda strip -- bukan kode
                    // palsu yang kelihatan sah dan bisa ikut disalin mitra.
                    const memberCode = data.user.member_code || "—";
                    const balance = Number(data.user.balance) || 0;

                    // Update Top Header Widgets
                    document.getElementById("topWidgetFullName").textContent = fullname;
                    document.getElementById("topWidgetEmail").textContent = email;
                    document.getElementById("topWidgetMemberCode").textContent = memberCode;
                    document.getElementById("topWidgetBalance").textContent = "Rp " + balance.toLocaleString("id-ID");

                    // Update Sidebar User Info
                    document.getElementById("sidebarUserName").textContent = fullname;
                    const initials = fullname.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase() || "NX";
                    document.getElementById("sidebarAvatar").textContent = initials;

                    // Update Settings Form
                    const setFn = document.getElementById("settingsFullName");
                    if (setFn) setFn.value = fullname;
                    const setEm = document.getElementById("settingsEmail");
                    if (setEm) setEm.value = email;

                    // Update Status Banner, Chip & API Credentials
                    if (pendingBanner) {
                        prAtur(pendingBanner, !(isApproved), "flex");
                    }
                    const apiNotice = document.getElementById("apiPendingNotice");
                    if (apiNotice) {
                        prAtur(apiNotice, !(isApproved), "flex");
                    }
                    const statusChip = document.getElementById("topWidgetStatusChip");
                    if (statusChip) {
                        statusChip.innerHTML = isApproved 
                            ? `<span class="tv-badge-status tv-badge-sukses"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><path d="m8.4 12.4 2.4 2.4 4.8-5.2"/></svg> Akun Terverifikasi</span>` 
                            : `<span class="tv-badge-status tv-badge-pending"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.4 4.6h9.2"/><path d="M7.4 19.4h9.2"/><path d="M8.4 4.6c0 3.4 3.6 4.6 3.6 7.4s-3.6 4-3.6 7.4"/><path d="M15.6 4.6c0 3.4-3.6 4.6-3.6 7.4s3.6 4 3.6 7.4"/></svg> Menunggu Verifikasi</span>`;
                    }

                    if (isApproved) {
                        // Fallback lama "GOLD" menampilkan tingkatan yang
                        // belum tentu dimiliki akun ini -- mitra bisa mengira
                        // diskonnya lebih besar daripada yang sebenarnya.
                        const tierName = (data.user.reseller_tier && data.user.reseller_tier.name) || null;
                        const tierDiskon = Number(data.user.reseller_tier && data.user.reseller_tier.discount_percent) || 0;
                        activeTierInfo = tierName
                            ? { name: tierName, discount: tierDiskon, code: (data.user.reseller_tier && data.user.reseller_tier.code) || null }
                            : null;
                        document.getElementById("sidebarTierBadge").textContent =
                            tierName ? `${tierName} · ${tierDiskon}%` : "Tier belum diatur";
                        const brandTier = document.getElementById("portalBrandTier");
                        if (brandTier) brandTier.textContent = tierName ? tierName.toUpperCase() : "MITRA";

                        if (data.api_credentials) {
                            document.getElementById("inputApiKey").value = data.api_credentials.api_key || "Belum ada key";
                            document.getElementById("inputSecretKey").value = data.api_credentials.masked_secret || "••••••••••••••••";
                            document.getElementById("inputIpWhitelist").value = data.api_credentials.ip_whitelist || "";
                            document.getElementById("inputWebhookUrl").value = data.api_credentials.webhook_url || "";
                        }
                    } else {
                        activeTierInfo = null;
                        document.getElementById("sidebarTierBadge").textContent = "Menunggu verifikasi";
                        const brandTier = document.getElementById("portalBrandTier");
                        if (brandTier) brandTier.textContent = "MITRA";
                        document.getElementById("inputApiKey").value = "Akun belum diverifikasi oleh admin (Maksimal 3x24 Jam kerja)";
                        document.getElementById("inputSecretKey").value = "••••••••••••••••";
                    }

                    // Update Real Metrics
                    if (data.metrics) {
                        const m = data.metrics;
                        document.getElementById("statTodayCount").textContent = m.today?.count || 0;
                        document.getElementById("statTodayAmount").textContent = "Rp " + (m.today?.amount || 0).toLocaleString("id-ID");

                        document.getElementById("statYesterdayCount").textContent = m.yesterday?.count || 0;
                        document.getElementById("statYesterdayAmount").textContent = "Rp " + (m.yesterday?.amount || 0).toLocaleString("id-ID");

                        document.getElementById("statThisMonthCount").textContent = m.this_month?.count || 0;
                        document.getElementById("statThisMonthAmount").textContent = "Rp " + (m.this_month?.amount || 0).toLocaleString("id-ID");

                        document.getElementById("statLastMonthCount").textContent = m.last_month?.count || 0;
                        document.getElementById("statLastMonthAmount").textContent = "Rp " + (m.last_month?.amount || 0).toLocaleString("id-ID");

                        lastDailyChartData = m.daily_chart || [];
                        renderDynamicChart(lastDailyChartData);
                    } else {
                        lastDailyChartData = [];
                        renderDynamicChart([]);
                    }

                    // Indikator keamanan: status sebenarnya, bukan
                    // centang hijau permanen seperti versi sebelumnya.
                    renderSecurityIndicator(data.security_indicator || {}, isApproved);
                }
            } catch (err) {
                console.error("loadPortalOverview error:", err.message);
                showPortalAuth(err.message || "Portal reseller sedang tidak dapat diakses. Silakan coba lagi.");
            } finally {
                // ── BERITA: SELALU dirender, apa pun yang terjadi ──────────
                //
                // SEBELUMNYA: renderNewsFeed() dipanggil di AKHIR blok try.
                // Kalau ada satu error di baris mana pun sebelum itu (mis.
                // renderSecurityIndicator gagal karena field baru), berita
                // TIDAK PERNAH dirender dan teks "Memuat berita terbaru..."
                // dari HTML menggantung SELAMANYA — terlihat seperti loading
                // abadi padahal backend sudah menjawab.
                //
                // Sekarang: dijalankan di `finally` supaya empty state yang
                // jujur selalu tampil, bahkan saat bagian lain gagal.
                try {
                    renderNewsFeed((typeof data !== "undefined" && data && data.news) || []);
                } catch (e) {
                    console.error("renderNewsFeed gagal:", e.message);
                    renderNewsFeed([]);   // tetap tampilkan empty state jujur
                }
            }
        }

        // ── Tingkatan Reseller (data asli, bukan kartu hardcoded) ──
        //
        // Sebelumnya tiga kartu tier ditulis langsung di HTML lengkap dengan
        // persentase diskon dan "target transaksi" karangan. Angka-angka itu
        // tidak pernah berasal dari database, jadi mitra bisa membaca diskon
        // yang berbeda dari yang benar-benar diterapkan pada harganya.
        let tierSudahDimuat = false;

        async function loadTiers() {
            const grid = document.getElementById("tvTierGrid");
            if (!grid) return;

            try {
                const res = await fetch(`${API_BASE}/reseller/tiers`);
                if (!res.ok) throw new Error("Gagal memuat tingkatan");
                const tiers = await res.json();

                if (!Array.isArray(tiers) || !tiers.length) {
                    grid.innerHTML = `
                <div class="tv-section-card" class="pr-teks-bantu">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><path d="M12 11.2v5"/><path d="M12 7.8h.01"/></svg>
                    Tingkatan reseller belum dikonfigurasi admin.
                </div>`;
                    return;
                }

                // Aksen dan syarat berasal dari data server. Fallback hanya
                // menjaga keterbacaan pada deployment yang belum mengirim field eligibility.
                const fallbackRequirements = {
                    silver: "Belum ada minimum transaksi bulanan.",
                    gold: "Rata-rata transaksi per bulan minimal Rp50.000.000.",
                    platinum: "Rata-rata transaksi per bulan di atas Rp100.000.000."
                };
                const visualByCode = {
                    silver: { accent: "#94a3b8", className: "tv-tier-silver" },
                    gold: { accent: "#d4af37", className: "tv-tier-gold" },
                    platinum: { accent: "#a7b0bb", className: "tv-tier-platinum" }
                };
                const kodeAktif = activeTierInfo && activeTierInfo.code ? String(activeTierInfo.code) : null;
                const namaAktif = activeTierInfo && activeTierInfo.name ? String(activeTierInfo.name) : null;

                grid.innerHTML = tiers.map((t) => {
                    const kode = String(t.code || "").toLowerCase();
                    const visual = visualByCode[kode] || { accent: "#475467", className: "tv-tier-default" };
                    const warna = visual.accent;
                    const ini = (kodeAktif && String(t.code) === kodeAktif)
                        || (namaAktif && String(t.name) === namaAktif);
                    const diskon = Number(t.discount_percent) || 0;
                    const requirement = t.eligibility?.requirement || fallbackRequirements[kode] || "Syarat ditentukan oleh admin berdasarkan riwayat transaksi.";

                    return `
                <div class="tv-section-card tv-portal-tier-card ${visual.className}${ini ? " is-tingkatanku" : ""}">
                    <div class="tv-portal-tier-heading">
                        <h4 class="tv-portal-tier-title">${escapeHtml(t.name || t.code || "-")}</h4>
                        ${ini ? '<span class="tv-badge-status tv-badge-sukses">Tingkatan kamu</span>' : ""}
                    </div>
                    <div class="tv-portal-tier-discount">Diskon hingga ${diskon.toLocaleString("id-ID")}%</div>
                    <p class="tv-portal-tier-description">
                        ${escapeHtml(t.description || "Potongan otomatis di seluruh katalog NexShop.")}
                    </p>
                    <p class="tv-tier-requirement"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5"/><path d="M4 19h16"/><path d="m7 15 3.4-3.6 3 2.6L19 8.4"/></svg><span>${escapeHtml(requirement)}</span></p>
                </div>`;
                }).join("");
            } catch (err) {
                console.error("loadTiers:", err);
                grid.innerHTML = `
            <div class="tv-section-card" class="pr-pesan-gagal">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.6 20.4 19H3.6Z"/><path d="M12 10v4"/><path d="M12 16.6h.01"/></svg>
                Gagal memuat tingkatan reseller.
                <button type="button" class="tv-btn-deposit-action" class="pr-jarak-atas" data-tier-retry>Coba lagi</button>
            </div>`;
                const retryButton = grid.querySelector("[data-tier-retry]");
                if (retryButton) retryButton.addEventListener("click", loadTiers);
            }
        }

        // ── Indikator Keamanan (status nyata dari server) ──
        //
        // Tiap baris punya tiga kemungkinan keadaan dan ikon yang berbeda:
        //   aktif        -> centang hijau
        //   belum aktif  -> tanda seru kuning + tetap bisa diklik ke halaman
        //                   pengaturannya
        //   belum ada    -> ikon abu-abu, TIDAK diklaim sebagai fitur yang
        //                   tinggal dinyalakan (mis. 2FA yang memang belum
        //                   dibangun di NexShop)
        function renderSecurityIndicator(indikator, isApproved) {
            const wrap = document.getElementById("tvSecurityList");
            if (!wrap) return;

            const baris = [
                {
                    label: indikator.ip_whitelist_active ? "IP Whitelist aktif" : "IP Whitelist belum diatur",
                    aktif: !!indikator.ip_whitelist_active,
                    tersedia: true,
                    view: "view-api"
                },
                {
                    label: indikator.webhook_configured ? "Webhook terpasang" : "Webhook belum diatur",
                    aktif: !!indikator.webhook_configured,
                    tersedia: true,
                    view: "view-api"
                },
                {
                    label: isApproved ? "KYC terverifikasi" : "KYC menunggu tinjauan",
                    aktif: !!isApproved,
                    tersedia: true,
                    view: "view-settings"
                },
                {
                    label: "2FA belum tersedia",
                    aktif: false,
                    tersedia: indikator.two_factor_available === true,
                    view: "view-settings"
                }
            ];

        // Ikon SVG untuk daftar keamanan akun. Diletakkan di sini supaya
        // tidak ada string ikon FontAwesome yang tersisa di kode.
        const IkonKeamanan = {
            aktif: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><path d="m8.4 12.4 2.4 2.4 4.8-5.2"/></svg>',
            perhatian: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><path d="M12 8v4.4"/><path d="M12 15.8h.01"/></svg>',
            kosong: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/></svg>'
        };

            wrap.innerHTML = baris.map((b) => {
                // Ikon SVG sendiri (FontAwesome sudah tidak dipakai) dan
                // kelas warna, BUKAN gaya inline -- style="..." diblokir
                // CSP style-src-attr 'none' sehingga warnanya tidak akan
                // pernah terpakai.
                let ikon, kelasWarna;
                if (!b.tersedia) {
                    ikon = IkonKeamanan.kosong;
                    kelasWarna = "is-netral";
                } else if (b.aktif) {
                    ikon = IkonKeamanan.aktif;
                    kelasWarna = "is-aktif";
                } else {
                    ikon = IkonKeamanan.perhatian;
                    kelasWarna = "is-perhatian";
                }

                // Baris untuk fitur yang belum ada tidak dibuat bisa diklik --
                // menautkannya ke halaman pengaturan cuma bikin mitra mencari
                // tombol yang memang tidak pernah ada di sana.
                if (!b.tersedia) {
                    return `<span class="tv-security-link-item is-nonaktif">
                        <span class="tv-security-ikon ${kelasWarna}">${ikon}</span>
                        <span>${escapeHtml(b.label)}</span>
                    </span>`;
                }
                return `<a href="#" data-security-view="${b.view}" class="tv-security-link-item">
                    <span class="tv-security-ikon ${kelasWarna}">${ikon}</span>
                    <span>${escapeHtml(b.label)}</span>
                </a>`;
            }).join("");
            wrap.querySelectorAll("[data-security-view]").forEach((link) => {
                link.addEventListener("click", (event) => {
                    event.preventDefault();
                    switchConsoleView(link.dataset.securityView);
                });
            });
        }

        // ── Render Dynamic Chart From Real Data ──
        function renderDynamicChart(dailyData) {
            const canvas = document.getElementById("tvTransactionChart");
            if (!canvas) return;
            const ctx = canvas.getContext("2d");

            // Pasang pengamat ukuran LEBIH DULU, sebelum pemeriksaan apa pun.
            //
            // Urutan ini penting. Sebelumnya pengamat dipasang SETELAH
            // pemeriksaan "panel tersembunyi?", dan pemanggilan pertama
            // SELALU terjadi selagi panel masih tersembunyi (dashboard belum
            // dibuka). Fungsi berhenti lebih dulu, jadi pengamatnya tidak
            // pernah terpasang dan tidak ada apa pun yang memicu gambar
            // ulang saat panel dibuka. Akibatnya canvas.width tetap 300
            // (lebar bawaan) padahal lebar tampilnya 1026px.
            if (!canvas.dataset.prPantau) {
                canvas.dataset.prPantau = "1";
                if (window.ResizeObserver) {
                    // Amati elemen yang ukurannya BENAR-BENAR berubah saat
                    // panel dibuka. Sebelumnya yang diamati adalah wadah
                    // kanvas, yang lebarnya tetap 0 baik sebelum maupun
                    // sesudah panel tampil — jadi pengamat tidak pernah
                    // terpicu dan grafik tidak pernah digambar ulang.
                    let lebarTerakhir = 0;
                    const pantau = new ResizeObserver((entri) => {
                        const w = Math.round(entri[0].contentRect.width);
                        if (w > 0 && w !== lebarTerakhir) {
                            lebarTerakhir = w;
                            renderDynamicChart(lastDailyChartData);
                        }
                    });
                    // Amati beberapa kandidat: kanvas, wadah grafik, dan
                    // panel tampilan tempat grafik berada.
                    const sasaran = [
                        canvas,
                        canvas.parentElement,
                        canvas.closest(".tv-chart-container"),
                        canvas.closest(".tv-console-view")
                    ].filter(Boolean);
                    sasaran.forEach((el) => pantau.observe(el));
                }
            }

            // PENTING: kalau panelnya masih tersembunyi, getBoundingClientRect()
            // mengembalikan lebar 0 -> seluruh grafik digambar pada kanvas
            // selebar 0 piksel. Grafik tampak rusak: sumbu Y ada, garis dan
            // labelnya tidak. Jadi tunda dulu sampai panelnya tampil —
            // pengamat di atas akan memanggil ulang begitu lebarnya ada.
            const rect = canvas.getBoundingClientRect();
            if (!rect.width) {
                const percobaan = (renderDynamicChart._coba || 0) + 1;
                renderDynamicChart._coba = percobaan;
                if (percobaan <= 20) {
                    setTimeout(() => renderDynamicChart(dailyData), 250);
                }
                return;
            }
            renderDynamicChart._coba = 0;

            canvas.width = Math.round(rect.width * window.devicePixelRatio);
            canvas.height = Math.round(260 * window.devicePixelRatio);
            canvas.style.setProperty("--pr-kanvas-tinggi", "260px");
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

            const w = rect.width;
            const h = 260;
            const padding = { top: 20, right: 14, bottom: 35, left: 42 };
            const plotW = w - padding.left - padding.right;
            const plotH = h - padding.top - padding.bottom;

            ctx.clearRect(0, 0, w, h);

            // Tandai apakah datanya memang kosong (bukan nol karena kebetulan).
            // Tanpa penanda ini, grafik menggambar 7 hari bernilai 0 dan
            // hasilnya: grid kosong dengan sumbu Y 0-4 yang terlihat seperti
            // GRAFIK RUSAK, padahal artinya "belum ada transaksi".
            const dataKosong = !dailyData || !dailyData.length ||
                dailyData.every(d => !(Number(d && d.count) || 0));

            let list = dailyData;
            if (dataKosong) {
                const now = new Date();
                list = [];
                for (let i = 6; i>= 0; i--) {
                    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
                    list.push({
                        date: d.toLocaleDateString("id-ID", { day: "numeric", month: "short" }),
                        full_date: d.toISOString().slice(0, 10),
                        count: 0,
                        amount: 0
                    });
                }
            }

            if (list.length>= 2 && document.getElementById("chartDateRangeLabel")) {
                // Format Indonesia, BUKAN ISO. Sebelumnya label ini menulis
                // "2026-09-30 - 2026-10-06" sementara bagian lain halaman
                // memakai "7 Oktober" -- dua format berbeda dalam satu layar
                // terbaca tidak konsisten.
                const rapiTanggal = (nilai) => {
                    const teks = String(nilai || "").trim();
                    const cocok = teks.match(/^(\d{4})-(\d{2})-(\d{2})$/);
                    if (!cocok) return teks;
                    const bulan = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
                    const nomorBulan = Number(cocok[2]) - 1;
                    if (nomorBulan < 0 || nomorBulan > 11) return teks;
                    return `${Number(cocok[3])} ${bulan[nomorBulan]} ${cocok[1]}`;
                };
                const awal = rapiTanggal(list[0].full_date || list[0].date);
                const akhir = rapiTanggal(list[list.length - 1].full_date || list[list.length - 1].date);
                document.getElementById("chartDateRangeLabel").textContent = `${awal} - ${akhir}`;
            }

            const rawMax = Math.max(...list.map(d => Number(d.count) || 0));
            const maxVal = rawMax> 0 ? (rawMax % 2 === 0 ? rawMax : rawMax + 1) : 4;

            ctx.strokeStyle = "rgba(17, 24, 39, 0.08)";
            ctx.lineWidth = 1;
            for (let i = 0; i <= 4; i++) {
                const y = padding.top + (plotH / 4) * i;
                ctx.beginPath();
                ctx.moveTo(padding.left, y);
                ctx.lineTo(w - padding.right, y);
                ctx.stroke();

                ctx.fillStyle = "#475569";
                ctx.font = "11px 'Plus Jakarta Sans', sans-serif";
                ctx.textAlign = "right";
                const valLabel = Math.round(maxVal - (maxVal / 4) * i);
                ctx.fillText(String(valLabel), padding.left - 8, y + 4);
            }

            ctx.textAlign = "center";
            const xStep = plotW / (list.length - 1);
            list.forEach((item, idx) => {
                const x = padding.left + xStep * idx;
                ctx.fillText(item.date, x, h - 10);
            });

            const points = list.map((item, idx) => ({
                x: padding.left + xStep * idx,
                y: padding.top + plotH - ((Number(item.count) || 0) / maxVal) * plotH,
                count: Number(item.count) || 0
            }));

            const grad = ctx.createLinearGradient(0, padding.top, 0, h - padding.bottom);
            grad.addColorStop(0, "rgba(56, 189, 248, 0.35)");
            grad.addColorStop(0.7, "rgba(56, 189, 248, 0.08)");
            grad.addColorStop(1, "rgba(56, 189, 248, 0.0)");

            // Batang, mengikuti acuan (batang navy, batang hari ini emas).
            const lebarBar = Math.max(10, Math.min(42, (plotW / points.length) * 0.84));
            points.forEach((p, i) => {
                const tinggi = Math.max(0, padding.top + plotH - p.y);
                const x = p.x - lebarBar / 2;
                const y = padding.top + plotH - tinggi;
                const r = Math.min(3, lebarBar / 2);
                ctx.fillStyle = (i === points.length - 1) ? "#C9A227" : "#12173C";
                ctx.beginPath();
                ctx.moveTo(x, padding.top + plotH);
                ctx.lineTo(x, y + r);
                ctx.quadraticCurveTo(x, y, x + r, y);
                ctx.lineTo(x + lebarBar - r, y);
                ctx.quadraticCurveTo(x + lebarBar, y, x + lebarBar, y + r);
                ctx.lineTo(x + lebarBar, padding.top + plotH);
                ctx.closePath();
                ctx.fill();
            });

            // Kalau memang belum ada transaksi, tulis keterangannya di tengah.
            // Tanpa ini, grafik hanya menampilkan grid kosong dengan sumbu
            // 0-4 dan terlihat seperti RUSAK, bukan seperti "belum ada data".
            // Penanda kelas supaya CSS bisa memperkecil area grafik saat
            // belum ada transaksi. Tanpa ini, kanvas setinggi ~260px hanya
            // untuk menulis "Belum ada transaksi" -- pemborosan ruang paling
            // mencolok untuk akun baru.
            const wadahGrafik = canvas.closest(".tv-chart-container");
            if (wadahGrafik) {
                if (dataKosong) wadahGrafik.classList.add("is-kosong");
                else wadahGrafik.classList.remove("is-kosong");
            }

            if (dataKosong) {
                ctx.save();
                ctx.fillStyle = "#334155";
                ctx.font = "700 14px 'Plus Jakarta Sans', sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText("Belum ada transaksi pada rentang ini", padding.left + plotW / 2, padding.top + plotH / 2 - 11);
                ctx.fillStyle = "#475569";
                ctx.font = "12px 'Plus Jakarta Sans', sans-serif";
                ctx.fillText("Grafik akan terisi setelah transaksi pertama masuk.", padding.left + plotW / 2, padding.top + plotH / 2 + 13);
                ctx.restore();
            }
        }

        // ── Render Real News Feed ──
        function renderNewsFeed(newsList) {
            const listEl = document.getElementById("tvNewsFeedList");
            if (!listEl) return;
            if (!newsList || !newsList.length) {
                listEl.innerHTML = `<div class="pr-teks-kosong">Belum ada pengumuman terbaru.</div>`;
                return;
            }
            listEl.innerHTML = newsList.map(n => `
                <div class="tv-news-item">
                    <div class="tv-news-top-flex">
                        <h5 class="tv-news-item-title">${escapeHtml(n.title)}</h5>
                        <span class="tv-news-blue-dot"></span>
                    </div>
                    <div class="tv-news-meta">
                        <span>${escapeHtml(n.time_ago || 'Baru saja')}</span>
                        <span>${escapeHtml(n.date || '')}</span>
                    </div>
                </div>
            `).join("");
        }

        // ── Load Orders List ──
        async function loadPortalOrders() {
            const token = getResellerToken();
            const tbody = document.getElementById("tvOrdersTableBody");
            if (!tbody) return;

            try {
                const res = await fetch(`${API_BASE}/reseller/portal/orders`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                allOrders = await res.json().catch(() => ([]));
                window.allOrders = Array.isArray(allOrders) ? allOrders : (allOrders.orders || []);
                renderOrdersTable(allOrders);
            } catch (e) {
                tbody.innerHTML = `<tr><td colspan="7" class="pr-teks-kosong is-gagal">Gagal memuat transaksi: ${escapeHtml(e.message)}</td></tr>`;
            }
        }

        function renderOrdersTable(orders) {
            const tbody = document.getElementById("tvOrdersTableBody");
            if (!tbody) return;

            if (!orders || !orders.length) {
                tbody.innerHTML = `<tr><td colspan="7" class="pr-teks-kosong">Belum ada riwayat transaksi.</td></tr>`;
                return;
            }

            tbody.innerHTML = orders.map(o => `
                <tr>
                    <td data-label="Ref ID"><code class="pr-nilai-aksen">${escapeHtml(o.ref_id || o.id)}</code></td>
                    <td data-label="Waktu" class="pr-teks-bantu">${new Date(o.created_at).toLocaleString("id-ID")}</td>
                    <td data-label="Produk" class="pr-nilai-terang">${escapeHtml(o.produk)}</td>
                    <td data-label="Tujuan" class="pr-teks-utama">${escapeHtml(o.tujuan)}${o.server_id ? ` (${escapeHtml(o.server_id)})` : ''}</td>
                    <td data-label="Total" class="pr-nilai-utama">Rp ${(o.total || 0).toLocaleString("id-ID")}</td>
                    <td data-label="Status"><span class="tv-badge-status ${o.status === 'success' ? 'tv-badge-sukses' : (o.status === 'pending' ? 'tv-badge-pending' : 'tv-badge-gagal')}">${escapeHtml(o.status)}</span></td>
                    <td data-label="SN"><code class="pr-teks-bantu">${escapeHtml(o.sn || '-')}</code></td>
                </tr>
            `).join("");
        }

        function filterPortalOrders() {
            const q = (document.getElementById("inputSearchTrx")?.value || "").toLowerCase().trim();
            const filtered = allOrders.filter(o => 
                String(o.ref_id || o.id).toLowerCase().includes(q) ||
                String(o.tujuan || "").toLowerCase().includes(q) ||
                String(o.produk || "").toLowerCase().includes(q)
            );
            renderOrdersTable(filtered);
        }

        // ── Reveal / Mask Secret Key ──
        async function toggleSecretKey() {
            if (currentResellerStatus !== "approved") {
                showToast("Akun belum diverifikasi oleh admin (Maksimal 3x24 Jam kerja).");
                return;
            }

            const secretInput = document.getElementById("inputSecretKey");
            const toggleBtn = document.getElementById("btnToggleSecret");
            const token = getResellerToken();

            if (!isSecretRevealed) {
                if (!cachedSecret) {
                    try {
                        const password = window.prompt("Konfirmasi password Portal Reseller untuk membuka Secret Key:");
                        if (!password) return;
                        const stepUpRes = await fetch(`${API_BASE}/reseller/portal/secret/step-up`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                            body: JSON.stringify({ password })
                        });
                        const stepUpData = await stepUpRes.json();
                        if (!stepUpRes.ok || !stepUpData.step_up_token) throw new Error(stepUpData.message || "Verifikasi ulang gagal");
                        const res = await fetch(`${API_BASE}/reseller/portal/secret`, {
                            headers: {
                                Authorization: `Bearer ${token}`,
                                "X-Portal-Step-Up": stepUpData.step_up_token
                            }
                        });
                        const data = await res.json();
                        if (!res.ok || !data.secret_key) throw new Error(data.message || "Secret Key tidak tersedia");
                        if (data.secret_key) cachedSecret = data.secret_key;
                    } catch (e) {
                        showToast("Gagal mengambil Secret Key: " + e.message);
                        return;
                    }
                }
                secretInput.type = "text";
                secretInput.value = cachedSecret;
                toggleBtn.textContent = "Sembunyikan";
                isSecretRevealed = true;
            } else {
                secretInput.type = "password";
                secretInput.value = cachedSecret.slice(0, 7) + "••••••••••••••••" + cachedSecret.slice(-4);
                toggleBtn.textContent = "Buka";
                isSecretRevealed = false;
            }
        }

        // ── Rotate API Key ──
        document.getElementById("btnRotateApiKey").addEventListener("click", async () => {
            if (currentResellerStatus !== "approved") {
                showToast("Akun belum diverifikasi oleh admin (Maksimal 3x24 Jam kerja).");
                return;
            }

            if (!confirm("Me-rotate API Key akan menonaktifkan Key lama Anda. Lanjutkan?")) return;

            const token = getResellerToken();
            try {
                const res = await fetch(`${API_BASE}/reseller/portal/api-key/generate`, {
                    method: "POST",
                    headers: { Authorization: `Bearer ${token}` }
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || "Gagal rotate key");

                document.getElementById("inputApiKey").value = data.api_key;
                document.getElementById("inputSecretKey").value = data.secret_key;
                document.getElementById("inputSecretKey").type = "text";
                cachedSecret = data.secret_key;
                isSecretRevealed = true;

                showToast("API Key baru berhasil dibuat!");
            } catch (err) {
                showToast(err.message);
            }
        });

        // ── Save Portal Settings ──
        document.getElementById("formPortalSettings").addEventListener("submit", async (e) => {
            e.preventDefault();
            if (currentResellerStatus !== "approved") {
                showToast("Akun belum diverifikasi oleh admin (Maksimal 3x24 Jam kerja).");
                return;
            }

            const token = getResellerToken();
            const btn = document.getElementById("btnSaveSettings");
            btn.disabled = true;

            try {
                const res = await fetch(`${API_BASE}/reseller/portal/settings`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                    body: JSON.stringify({
                        ip_whitelist: document.getElementById("inputIpWhitelist").value.trim(),
                        webhook_url: document.getElementById("inputWebhookUrl").value.trim()
                    })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || "Gagal menyimpan");

                showToast("Pengaturan IP Whitelist & Webhook tersimpan!");
            } catch (err) {
                showToast(err.message);
            } finally {
                btn.disabled = false;
            }
        });

        // ── Test Webhook ──
        document.getElementById("btnTestWebhook").addEventListener("click", async () => {
            if (currentResellerStatus !== "approved") {
                showToast("Akun belum diverifikasi oleh admin (Maksimal 3x24 Jam kerja).");
                return;
            }

            const token = getResellerToken();
            try {
                const res = await fetch(`${API_BASE}/reseller/portal/test-webhook`, {
                    method: "POST",
                    headers: { Authorization: `Bearer ${token}` }
                });
                const data = await res.json();
                alert(data.message + "\n\nRespon Server:\n" + data.response_body);
            } catch (err) {
                showToast("Gagal tes webhook: " + err.message);
            }
        });

        let selectedDepositMethod = "qris";
        let activeResellerTopupPoll = null;

        function selectPaymentMethod(method, triggerEvent) {
            const allowedMethods = ["qris", "bca", "mandiri"];
            if (!allowedMethods.includes(method)) return;
            selectedDepositMethod = method;
            document.querySelectorAll("#formDepositSimulator .tv-deposit-method-option").forEach((btn) => {
                const selected = btn.dataset.depositMethod === method;
                btn.classList.toggle("is-selected", selected);
                btn.setAttribute("aria-pressed", String(selected));
            });
            showToast("Metode deposit dipilih: " + method.toUpperCase());
        }

        function setDepositPreset(amount) {
            const input = document.getElementById("inputDepositAmount");
            if (input) input.value = amount;
        }

        function cancelDepositQris() {
            if (activeResellerTopupPoll) {
                clearInterval(activeResellerTopupPoll);
                activeResellerTopupPoll = null;
            }
            prSembunyi(document.getElementById("depositQrisCard"));
            document.getElementById("depositVaCard").hidden = true;
            prSembunyi(document.getElementById("depositVaCard"));
            prSembunyi(document.getElementById("depositSuccessCard"));
            prTampil(document.getElementById("depositFormCard"));
            showToast("Deposit dibatalkan");
        }

        function resetDepositView() {
            if (activeResellerTopupPoll) {
                clearInterval(activeResellerTopupPoll);
                activeResellerTopupPoll = null;
            }
            prSembunyi(document.getElementById("depositQrisCard"));
            document.getElementById("depositVaCard").hidden = true;
            prSembunyi(document.getElementById("depositVaCard"));
            prSembunyi(document.getElementById("depositSuccessCard"));
            prTampil(document.getElementById("depositFormCard"));
            switchConsoleView("view-dashboard");
        }

        function startResellerTopupPolling({ topupId, amount, token, methodLabel }) {
            if (activeResellerTopupPoll) clearInterval(activeResellerTopupPoll);
            let pollCount = 0;
            activeResellerTopupPoll = setInterval(async () => {
                pollCount++;
                if (pollCount> 60) {
                    clearInterval(activeResellerTopupPoll);
                    activeResellerTopupPoll = null;
                    showToast("Waktu menunggu pembayaran habis. Silakan coba lagi.");
                    return;
                }
                try {
                    const checkRes = await fetch(`${API_BASE}/wallet/topup/${topupId}`, {
                        headers: { "Authorization": `Bearer ${token}` }
                    });
                    const checkData = await checkRes.json();
                    if (checkData.status === "PAID") {
                        clearInterval(activeResellerTopupPoll);
                        activeResellerTopupPoll = null;

                        prSembunyi(document.getElementById("depositQrisCard"));
                        document.getElementById("depositVaCard").hidden = true;
                        prSembunyi(document.getElementById("depositVaCard"));
                        prTampil(document.getElementById("depositSuccessCard"));
                        document.getElementById("resellerDepositSuccessMsg").textContent = `Deposit saldo sebesar Rp ${Number(amount).toLocaleString('id-ID')} berhasil diverifikasi.`;

                        loadPortalOverview();
                        loadPortalMutations();
                        showToast(`Pembayaran ${methodLabel} berhasil. Saldo deposit sudah masuk.`);
                    } else if (checkData.status === "FAILED" || checkData.status === "EXPIRED" || checkData.status === "CANCELLED") {
                        clearInterval(activeResellerTopupPoll);
                        activeResellerTopupPoll = null;
                        showToast("Status deposit: " + checkData.status);
                        cancelDepositQris();
                    }
                } catch (_) {}
            }, 3500);
        }

        async function handleDepositSubmit(e) {
            e.preventDefault();
            const token = getResellerToken();
            if (!token) {
                showToast("Silakan login terlebih dahulu");
                return;
            }

            const amount = parseInt(document.getElementById("inputDepositAmount")?.value, 10);
            if (!amount || amount < 100000) {
                showToast("Nominal deposit minimal Rp 100.000");
                return;
            }

            const submitBtn = document.getElementById("btnSubmitDeposit");
            const origText = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" class="pr-spin"><circle cx="12" cy="12" r="8.4" stroke-dasharray="34 14"/></svg> Menyiapkan Tagihan...`;

            try {
                const res = await fetch(`${API_BASE}/wallet/topup`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        amount: amount,
                        payment_method: selectedDepositMethod
                    })
                });

                const data = await res.json();
                if (!res.ok) throw new Error(data.message || "Gagal membuat invoice deposit");

                const paymentNo = String(data.payment_no || data.va || data.virtual_account || "").trim();
                const hasQrPayload = Boolean(data.qr_content || data.qr_image || paymentNo);

                if (selectedDepositMethod !== "qris" && paymentNo) {
                    const bankName = String(data.payment_name || "").trim() || (selectedDepositMethod === "bca" ? "BCA Virtual Account" : "Mandiri Virtual Account");
                    document.getElementById("resellerVaTitle").textContent = `${bankName} untuk Deposit Saldo`;
                    document.getElementById("resellerVaBank").textContent = bankName;
                    document.getElementById("resellerVaAmount").textContent = "Rp " + Number(amount).toLocaleString("id-ID");
                    document.getElementById("resellerVaNumber").textContent = paymentNo;
                    document.getElementById("resellerVaExpiry").textContent = data.expired
                        ? "Berlaku sampai: " + String(data.expired)
                        : "Masa berlaku mengikuti invoice provider.";

                    prSembunyi(document.getElementById("depositFormCard"));
                    prSembunyi(document.getElementById("depositQrisCard"));
                    prSembunyi(document.getElementById("depositSuccessCard"));
                    document.getElementById("depositVaCard").hidden = false;
                    prTampil(document.getElementById("depositVaCard"));

                    showToast(`${bankName} berhasil dibuat. Silakan transfer ke nomor VA.`);
                    startResellerTopupPolling({
                        topupId: data.topup_id,
                        amount,
                        token,
                        methodLabel: selectedDepositMethod === "bca" ? "BCA VA" : "Mandiri VA"
                    });
                } else if (selectedDepositMethod === "qris" && hasQrPayload) {
                    // Provider bisa mengembalikan URL gambar atau token QR mentah.
                    // Token tidak boleh langsung dimasukkan ke img.src karena akan
                    // dianggap URL dan menghasilkan kartu putih.
                    const rawImage = String(data.qr_image || "").trim();
                    const imageSource = /^(?:https?:\/\/|data:image\/|\/\/)/i.test(rawImage) ? rawImage : "";
                    const qrToken = String(data.qr_content || data.payment_no || (imageSource ? "" : data.qr_image || ""));
                    const qrUrl = imageSource;
                    const qrImage = document.getElementById("resellerQrisImage");
                    const qrTokenWrap = document.getElementById("resellerQrisToken");
                    const qrTokenValue = document.getElementById("resellerQrisTokenValue");
                    qrImage.onerror = () => {
                        qrImage.hidden = true;
                        qrImage.removeAttribute("src");
                        if (qrToken) qrTokenWrap.hidden = false;
                        showToast("Gambar QR gagal dimuat. Gunakan token QRIS yang tampil di bawah.");
                    };
                    qrImage.onload = () => {
                        qrImage.hidden = false;
                    };
                    if (qrUrl) {
                        qrImage.hidden = true;
                        qrImage.src = qrUrl;
                        qrImage.alt = qrToken ? "QRIS Code dari token pembayaran" : "QRIS Code";
                    } else {
                        qrImage.removeAttribute("src");
                        qrImage.hidden = true;
                    }
                    if (qrToken) {
                        qrTokenValue.textContent = qrToken;
                        qrTokenWrap.hidden = false;
                    } else {
                        qrTokenValue.textContent = "";
                        qrTokenWrap.hidden = true;
                    }
                    document.getElementById("resellerQrisAmount").textContent = "Rp " + Number(amount).toLocaleString("id-ID");

                    prSembunyi(document.getElementById("depositFormCard"));
                    prSembunyi(document.getElementById("depositSuccessCard"));
                    prTampil(document.getElementById("depositQrisCard"));

                    showToast("QRIS berhasil dibuat! Silakan scan untuk membayar.");

                    startResellerTopupPolling({
                        topupId: data.topup_id,
                        amount,
                        token,
                        methodLabel: "QRIS"
                    });
                } else if (data.payment_url) {
                    window.location.href = data.payment_url;
                } else {
                    throw new Error(data.message || `Provider tidak mengembalikan nomor ${selectedDepositMethod.toUpperCase()} VA.`);
                }

            } catch (err) {
                showToast("Gagal deposit: " + err.message);
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = origText;
            }
        }

        async function loadPortalMutations() {
            const token = getResellerToken();
            const tbody = document.getElementById("tvMutationsTableBody");
            if (!tbody) return;

            try {
                const res = await fetch(`${API_BASE}/wallet/mutations?limit=30`, {
                    headers: { "Authorization": `Bearer ${token}` }
                });
                const data = await res.json();
                const mutations = data.transactions || [];

                if (!mutations.length) {
                    tbody.innerHTML = `<tr><td colspan="5" class="pr-teks-kosong">Belum ada mutasi saldo tercatat.</td></tr>`;
                    return;
                }

                tbody.innerHTML = mutations.map(m => `
                    <tr>
                        <td data-label="Waktu" class="pr-teks-bantu">${new Date(m.created_at).toLocaleString("id-ID")}</td>
                        <td data-label="Jenis"><span class="tv-badge-status ${m.direction === 'IN' ? 'tv-badge-sukses' : 'tv-badge-gagal'}">${escapeHtml(m.type)}</span></td>
                        <td data-label="Nominal" class="pr-nilai-mutasi ${m.direction === 'IN' ? 'is-masuk' : 'is-keluar'}">${m.direction === 'IN' ? '+' : '-'} Rp ${Number(m.amount).toLocaleString("id-ID")}</td>
                        <td data-label="Saldo" class="pr-nilai-utama">Rp ${Number(m.balance_after).toLocaleString("id-ID")}</td>
                        <td data-label="Keterangan" class="pr-teks-bantu">${escapeHtml(m.description || m.reference_id)}</td>
                    </tr>
                `).join("");
            } catch (e) {
                tbody.innerHTML = `<tr><td colspan="5" class="pr-teks-kosong is-gagal">Gagal memuat mutasi: ${escapeHtml(e.message)}</td></tr>`;
            }
        }

        function handleSaveProfile(e) {
            e.preventDefault();
            showToast("Profil berhasil diperbarui!");
        }

        document.addEventListener("DOMContentLoaded", () => {
            clearLegacyResellerSession();
            window.NexShopAuthSecurity?.mountCaptcha("reseller-login", "resellerLoginTurnstile", "resellerLoginTurnstileStatus");
            window.NexShopAuthSecurity?.mountCaptcha("reseller-register", "resellerRegisterTurnstile", "resellerRegisterTurnstileStatus");
            document.getElementById("formTwoFactorVerify")?.addEventListener("submit", submitPortalTwoFactorVerification);
            document.getElementById("btnTwoFactorBack")?.addEventListener("click", hidePortalTwoFactorChallenge);
            document.getElementById("btnTwoFactorSetup")?.addEventListener("click", () => {
                document.getElementById("formTwoFactorSetup").hidden = false;
                document.getElementById("btnTwoFactorSetup").hidden = true;
                document.getElementById("twoFactorSetupPassword")?.focus();
            });
            document.getElementById("formTwoFactorSetup")?.addEventListener("submit", startPortalTwoFactorSetup);
            document.getElementById("formTwoFactorEnable")?.addEventListener("submit", confirmPortalTwoFactorEnable);
            document.getElementById("formTwoFactorDisable")?.addEventListener("submit", disablePortalTwoFactor);
            loadKontakAdmin();
            pasangSakelarLainnya();
            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.get("mode") === "register") {
                switchAuthTab("register");
            } else {
                // Tandai tab default sebagai aktif sejak halaman dibuka.
                // Tanpa ini, tidak ada tab yang terlihat aktif sampai
                // pengguna mengklik salah satunya.
                switchAuthTab("login");
            }
            loadPortalOverview();
            window.addEventListener("resize", () => { renderDynamicChart(lastDailyChartData); });
        });
