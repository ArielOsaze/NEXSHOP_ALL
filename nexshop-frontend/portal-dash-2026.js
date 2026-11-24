/* Konsol portal reseller — perilaku kecil untuk lapisan tampilan baru:
   jam WIB, tanggal Indonesia, nama/kode di bilah atas, pencarian menu.
   Tidak menyentuh data akun; hanya menyalin teks yang sudah dirender JS lama. */
(function () {
    "use strict";

    var hari = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    var bulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

    function teks(el) {
        return el ? (el.textContent || "").trim() : "";
    }

    function isiJam() {
        var el = document.getElementById("prClock");
        if (!el) return;
        var now = new Date();
        // Waktu Indonesia Barat, tanpa bergantung zona perangkat.
        var wib = new Date(now.getTime() + (now.getTimezoneOffset() + 420) * 60000);
        var hh = String(wib.getHours()).padStart(2, "0");
        var mm = String(wib.getMinutes()).padStart(2, "0");
        var ss = String(wib.getSeconds()).padStart(2, "0");
        el.textContent = hh + ":" + mm + ":" + ss;
    }

    function isiTanggal() {
        var el = document.getElementById("prWelcomeDate");
        if (!el) return;
        var now = new Date();
        var wib = new Date(now.getTime() + (now.getTimezoneOffset() + 420) * 60000);
        el.textContent = hari[wib.getDay()] + ", " + wib.getDate() + " " +
            bulan[wib.getMonth()] + " " + wib.getFullYear();
    }

    function inisial(nama) {
        var bersih = String(nama || "").trim();
        if (!bersih) return "N";
        var bagian = bersih.split(/\s+/).filter(Boolean);
        if (bagian.length === 1) return bagian[0].slice(0, 1).toUpperCase();
        return (bagian[0].slice(0, 1) + bagian[bagian.length - 1].slice(0, 1)).toUpperCase();
    }

    function salinIdentitas() {
        var nama = teks(document.getElementById("topWidgetFullName"));
        var kode = teks(document.getElementById("topWidgetMemberCode"));
        var email = teks(document.getElementById("topWidgetEmail"));

        var nameEl = document.getElementById("prTopName");
        var codeEl = document.getElementById("prTopCode");
        var avEl = document.getElementById("prTopAvatar");
        var welcomeEl = document.getElementById("prWelcomeName");

        var namaValid = nama && nama !== "Memuat akun mitra..." && !/^Memuat/i.test(nama);
        if (namaValid) {
            if (nameEl) nameEl.textContent = nama;
            if (welcomeEl) welcomeEl.textContent = nama;
            if (avEl) avEl.textContent = inisial(nama);
        } else if (email && email !== "...") {
            if (nameEl && /Memuat/.test(nameEl.textContent)) nameEl.textContent = email.split("@")[0];
        }

        if (codeEl && kode && kode !== "...") codeEl.textContent = kode;
    }

    function sambungIdentitas() {
        salinIdentitas();
        var obs = new MutationObserver(salinIdentitas);
        ["topWidgetFullName", "topWidgetMemberCode", "topWidgetEmail"].forEach(function (id) {
            var el = document.getElementById(id);
            if (el) obs.observe(el, { childList: true, characterData: true, subtree: true });
        });
        // Beberapa data masuk lewat render ulang lambat; salin ulang beberapa kali.
        [800, 2000, 4000].forEach(function (ms) { setTimeout(salinIdentitas, ms); });
    }

    function sambungPencarian() {
        var input = document.getElementById("prMenuSearch");
        var menu = document.querySelector(".tv-sidebar-menu");
        if (!input || !menu) return;

        function saring() {
            var kata = input.value.trim().toLowerCase();
            var terlihat = 0;
            menu.querySelectorAll(".tv-nav-link").forEach(function (btn) {
                var cocok = !kata || teks(btn).toLowerCase().indexOf(kata) !== -1;
                btn.style.display = cocok ? "" : "none";
                if (cocok) terlihat += 1;
            });
            menu.querySelectorAll(".pr-navlabel").forEach(function (label) {
                var grup = [];
                var n = label.nextElementSibling;
                while (n && !n.classList.contains("pr-navlabel")) {
                    if (n.classList && n.classList.contains("tv-nav-link")) grup.push(n);
                    n = n.nextElementSibling;
                }
                var ada = grup.some(function (b) { return b.style.display !== "none"; });
                label.style.display = ada ? "" : "none";
            });
            var grupMore = menu.querySelector(".tv-nav-more");
            if (grupMore && kata && grupMore.style.display === "none") {
                var second = document.getElementById("tvNavSecondary");
                if (second) second.style.display = "none";
            }
            return terlihat;
        }

        input.addEventListener("input", saring);
        document.addEventListener("keydown", function (ev) {
            if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") {
                ev.preventDefault();
                input.focus();
                input.select();
            }
            if (ev.key === "Escape" && document.activeElement === input) {
                input.value = "";
                saring();
                input.blur();
            }
        });
    }

    // Tombol "Terima Semua" pada banner cookie: pastikan biru solid + teks
    // putih. Lapisan lama memakai selektor ber-ID dengan !important,
    // jadi nilai ini dipasang inline (diizinkan style-src-attr).
    function warnaiCookie() {
        var btn = document.querySelector(".nexshop-cookie-banner .nexshop-cookie-button--primary");
        if (!btn || btn.dataset.prxWarna === "1") return;
        btn.dataset.prxWarna = "1";
        btn.style.setProperty("background", "#0E6A9B", "important");
        btn.style.setProperty("color", "#FFFFFF", "important");
        btn.style.setProperty("-webkit-text-fill-color", "#FFFFFF", "important");
        btn.style.setProperty("border-color", "#0E6A9B", "important");
    }

    function susunDashboard() {
        if (document.querySelector('#view-dashboard[data-static="1"]')) return;
        var stats = document.querySelector(".tv-transaksi-stats-row");
        var wadah = document.getElementById("tvdStats");
        if (stats && wadah && stats.parentElement !== wadah) wadah.appendChild(stats);

        var rail = document.querySelector("#view-dashboard .tv-main-grid-row > .tv-section-card:last-child");
        if (rail) {
            rail.classList.add("tvd-rail");
            var widgets = document.querySelectorAll(".tv-top-widgets-grid > .tv-card-widget");
            var keamanan = widgets[widgets.length - 1];
            if (keamanan && keamanan.parentElement !== rail) {
                rail.insertBefore(keamanan, rail.firstChild);
                keamanan.classList.add("tvd-rail-card");
            }
        }
    }

    function isiSapaan() {
        var now = new Date();
        var wib = new Date(now.getTime() + (now.getTimezoneOffset() + 420) * 60000);
        var jam = wib.getHours();
        var kata = jam < 11 ? "pagi" : jam < 15 ? "siang" : jam < 19 ? "sore" : "malam";
        var greet = document.getElementById("tvdGreet");
        if (greet) greet.textContent = kata;
    }

    function lengkapiRail() {
        if (document.querySelector('#view-dashboard[data-static="1"]')) return;
        var rail = document.querySelector(".tvd-rail");
        if (!rail || rail.dataset.lengkap === "1") return;
        rail.dataset.lengkap = "1";

        var tier = teks(document.getElementById("sidebarTierBadge")) || "Mitra";

        var level = document.createElement("section");
        level.className = "tvd-level";
        level.innerHTML =
            '<div class="tvd-level-head"><span class="tvd-level-badge">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.4 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8Z"/></svg>' +
            '<strong id="tvdLevelTier">' + tier.replace(/\s*·.*$/, "") + '</strong></span>' +
            '<a href="#" class="tvd-level-link" data-view-target="view-tiers">Lihat benefit</a></div>' +
            '<p class="tvd-level-sub">Tingkat akun kamu saat ini</p>' +
            '<div class="tvd-level-bar"><i></i></div>' +
            '<div class="tvd-level-note">Naikkan omzet bulanan untuk membuka level berikutnya.</div>';

        var cepat = document.createElement("section");
        cepat.className = "tvd-quick";
        cepat.innerHTML =
            '<h3>Aksi cepat</h3>' +
            '<div class="tvd-quick-row">' +
            '<button type="button" data-view-target="view-products">' +
            '<svg viewBox="0 0 24 24"><path d="M3.6 8.2 12 4.4l8.4 3.8-8.4 3.8z"/><path d="M3.6 12.2 12 16l8.4-3.8"/><path d="M3.6 16.2 12 20l8.4-3.8"/></svg>Beli produk</button>' +
            '<button type="button" data-view-target="view-api">' +
            '<svg viewBox="0 0 24 24"><path d="M9 8.4 5.8 12 9 15.6"/><path d="m15 8.4 3.2 3.6L15 15.6"/></svg>API docs</button>' +
            '</div>';

        rail.insertBefore(level, rail.firstChild);
        var daftarBerita = rail.querySelector(".tv-news-list");
        if (daftarBerita && daftarBerita.parentElement === rail) {
            rail.insertBefore(cepat, daftarBerita);
        } else if (daftarBerita && daftarBerita.closest(".tv-section-card") !== rail) {
            rail.insertBefore(cepat, daftarBerita.closest(".tv-section-card"));
        } else {
            rail.appendChild(cepat);
        }

        function perbaruiTier() {
            var b = document.getElementById("sidebarTierBadge");
            var t = document.getElementById("tvdLevelTier");
            var nilai = teks(b);
            if (t && nilai && nilai !== "—" && nilai !== "...") {
                t.textContent = nilai.replace(/\s*·.*$/, "");
            }
        }
        perbaruiTier();
        [1000, 2500, 5000].forEach(function (ms) { setTimeout(perbaruiTier, ms); });

        rail.querySelectorAll("[data-view-target]").forEach(function (el) {
            el.addEventListener("click", function (ev) {
                ev.preventDefault();
                var target = el.getAttribute("data-view-target");
                var nav = document.querySelector('.tv-nav-link[data-view="' + target + '"]');
                if (nav) nav.click();
            });
        });
    }

    function subteksStatistik() {
        var pasangan = [
            ["statTodayCount", "statYesterdayCount", "tvdSubTodayCount", "vs kemarin"],
            ["statTodayAmount", "statYesterdayAmount", "tvdSubTodayAmount", "vs kemarin"],
            ["statThisMonthCount", "statLastMonthCount", "tvdSubThisMonthCount", "bulan lalu"],
            ["statThisMonthAmount", "statLastMonthAmount", "tvdSubThisMonthAmount", "bulan lalu"]
        ];
        pasangan.forEach(function (p) {
            var lain = document.getElementById(p[1]);
            var sub = document.getElementById(p[2]);
            if (!sub) return;
            sub.textContent = p[3] + " " + (teks(lain) || "0");
        });
    }


    // Target tingkat diambil dari katalog tingkat reseller (endpoint publik),
    // bukan angka tetap: Silver -> Gold Rp50.000.000, Gold -> Platinum Rp100.000.000.
    function dasarApi() {
        if (window.API_BASE) return String(window.API_BASE).replace(/\/$/, "");
        var meta = document.querySelector('meta[name="api-base"]');
        if (meta && meta.content) return meta.content.replace(/\/$/, "");
        return location.origin + "/api";
    }

    function ambilTingkat() {
        if (window.__tvdTingkat) return Promise.resolve(window.__tvdTingkat);
        return fetch(dasarApi() + "/reseller/tiers")
            .then(function (r) { return r.ok ? r.json() : []; })
            .then(function (d) { window.__tvdTingkat = Array.isArray(d) ? d : []; return window.__tvdTingkat; })
            .catch(function () { window.__tvdTingkat = []; return []; });
    }

    function tulisanTingkat(nilaiOmzet) {
        ambilTingkat().then(function (daftar) {
            var pct = document.getElementById("tvdLevelPct");
            var fill = document.getElementById("tvdLevelFill");
            var catatan = document.getElementById("tvdLevelNote");
            var judul = document.getElementById("tvdLevelNext");
            if (!daftar.length) {
                if (catatan) {
                    catatan.textContent = "Rp " + Number(nilaiOmzet).toLocaleString("id-ID") + " omzet bulan ini";
                }
                return;
            }

            var label = teks(document.getElementById("sidebarTierBadge")).toLowerCase();
            var kodeSekarang = (label.split(/[\s··]/)[0] || "silver");
            var indeks = daftar.findIndex(function (t) {
                return String(t.code || "").toLowerCase() === kodeSekarang ||
                    String(t.name || "").toLowerCase() === kodeSekarang;
            });
            if (indeks < 0) indeks = 0;

            var sekarang = daftar[indeks];
            var berikut = daftar[indeks + 1];
            if (judul && berikut) judul.textContent = "Menuju " + (berikut.name || berikut.code);

            var minimum = 0;
            if (berikut) {
                minimum = Number((berikut.eligibility && berikut.eligibility.minimum) ||
                    berikut.min_monthly || berikut.min_transaction || berikut.minimum || 0) || 0;
            }
            var persen = minimum > 0
                ? Math.max(0, Math.min(100, Math.round((Number(nilaiOmzet) / minimum) * 100)))
                : 100;
            if (pct) pct.textContent = persen + "%";
            if (fill) fill.style.setProperty("--tvd-level", (persen === 0 ? 0 : Math.max(4, persen)) + "%");

            if (catatan) {
                var teksCatatan = "Rp " + Number(nilaiOmzet).toLocaleString("id-ID");
                if (minimum > 0) {
                    teksCatatan += " / Rp " + minimum.toLocaleString("id-ID") + " omzet bulan ini";
                    var kurang = minimum - Number(nilaiOmzet);
                    if (kurang > 0) teksCatatan += " · kurang Rp " + kurang.toLocaleString("id-ID") + " lagi";
                } else {
                    teksCatatan += " omzet bulan ini · tingkat tertinggi";
                }
                catatan.textContent = teksCatatan;
            }
        });
    }

    function isiTampilanStatis() {
        if (!document.querySelector('#view-dashboard[data-static="1"]')) return;

        function salin(idSumber, idTujuan, bersih) {
            var sumber = document.getElementById(idSumber);
            var tujuan = document.getElementById(idTujuan);
            var nilai = teks(sumber);
            if (!tujuan || !nilai || /^Memuat/i.test(nilai)) return;
            tujuan.textContent = bersih ? bersih(nilai) : nilai;
        }

        function namaAkun() {
            var sumber = ["topWidgetFullName", "sidebarUserName", "prTopName"];
            var cadangan = "";
            try {
                var simpan = JSON.parse(sessionStorage.getItem("nexshop-reseller-user") || "{}");
                cadangan = simpan.fullname || simpan.name || "";
            } catch (e) { cadangan = ""; }
            for (var i = 0; i < sumber.length; i++) {
                var el = document.getElementById(sumber[i]);
                var nilai = el ? (el.textContent || "").trim() : "";
                if (nilai && !/^Memuat/i.test(nilai) && nilai !== "—" && !/^mitra$/i.test(nilai)) return nilai;
            }
            return cadangan;
        }

        function perbarui() {
            var tujuanNama = document.getElementById("tvdName");
            var nama = namaAkun();
            if (tujuanNama && nama) tujuanNama.textContent = nama.split(" ")[0];
            salin("topWidgetMemberCode", "tvdCode");
            salin("topWidgetBalance", "tvdBalanceAmount");

            var badge = teks(document.getElementById("sidebarTierBadge"));
            var lvl = document.getElementById("tvdLevelTier");
            if (lvl && badge && badge !== "\u2014" && !/^Menunggu/i.test(badge)) {
                lvl.textContent = badge.replace(/\s*\u00b7.*$/, "");
            }

            var omzet = teks(document.getElementById("statThisMonthAmount")).replace(/[^0-9]/g, "");
            var nilaiOmzet = parseInt(omzet || "0", 10);
            tulisanTingkat(nilaiOmzet);

            var daftar = document.getElementById("tvSecurityList");
            var chip = document.getElementById("tvdSecChip");
            if (daftar && chip) {
                var baris = daftar.children.length;
                var beres = daftar.querySelectorAll(".is-aktif, .tv-sec-ok, .is-ok").length;
                chip.textContent = (beres || 0) + " dari " + (baris || 2);
            }
        }

        perbarui();
        [400, 900, 1500, 2500, 4000, 6000, 9000, 13000].forEach(function (ms) { setTimeout(perbarui, ms); });
        ["topWidgetFullName", "sidebarUserName"].forEach(function (id) {
            var el = document.getElementById(id);
            if (!el || el.dataset.tvdPantau === "1") return;
            el.dataset.tvdPantau = "1";
            if (window.MutationObserver) {
                new MutationObserver(function () { perbarui(); }).observe(el, { childList: true, characterData: true, subtree: true });
            }
        });

        if (!window.__tvdIsiStatis) {
            window.__tvdIsiStatis = setInterval(perbarui, 2000);
            setTimeout(function () { clearInterval(window.__tvdIsiStatis); }, 40000);
        }

        var mata = document.getElementById("tvdEye");
        var saldo = document.getElementById("tvdBalanceAmount");
        if (mata && saldo) {
            mata.addEventListener("click", function () {
                var tersembunyi = mata.getAttribute("data-sembunyi") === "1";
                mata.setAttribute("data-sembunyi", tersembunyi ? "0" : "1");
                var asli = teks(document.getElementById("topWidgetBalance")) || saldo.textContent;
                saldo.textContent = tersembunyi ? asli : "Rp \u2022\u2022\u2022\u2022";
            });
        }

        var tombolSalin = document.getElementById("tvdCopyCode");
        if (tombolSalin) {
            tombolSalin.addEventListener("click", function () {
                var kode = teks(document.getElementById("tvdCode"));
                if (kode && navigator.clipboard) navigator.clipboard.writeText(kode);
            });
        }

        function warnaiTombol() {
            document.querySelectorAll(".tvd-quick-row button, .tvd-btn-gold, .tvd-btn-ghost").forEach(function (b) {
                if (b.classList.contains("tvd-btn-gold")) return;
                b.style.setProperty("color", b.classList.contains("tvd-btn-ghost") ? "#FFFFFF" : "#0F172A", "important");
                b.style.setProperty("-webkit-text-fill-color", b.classList.contains("tvd-btn-ghost") ? "#FFFFFF" : "#0F172A", "important");
            });
        }
        warnaiTombol();

        function warnaiSeg() {
            document.querySelectorAll(".tvd-seg button").forEach(function (b) {
                var aktif = b.classList.contains("active");
                b.style.setProperty("color", aktif ? "#0F172A" : "#475569", "important");
                b.style.setProperty("-webkit-text-fill-color", aktif ? "#0F172A" : "#475569", "important");
            });
        }
        warnaiSeg();

        var seg = document.querySelector(".tvd-seg");
        if (seg) {
            seg.addEventListener("click", function (ev) {
                var tombol = ev.target.closest("button[data-range]");
                if (!tombol) return;
                seg.querySelectorAll("button").forEach(function (b) { b.classList.remove("active"); });
                tombol.classList.add("active");
                var label = document.getElementById("chartDateRangeLabel");
                if (label) label.textContent = tombol.getAttribute("data-range") + " hari terakhir";
                warnaiSeg();
            });
        }
    }

    function kepalaHalaman() {
        var peta = {
            "view-products": ["Produk", "Produk", "Katalog harga modal mitra, tersinkron dengan NexShop."],
            "view-deposit": ["Transaksi", "Deposit saldo", "Tambahkan saldo modal untuk transaksi."],
            "view-mutasi": ["Transaksi", "Mutasi saldo", "Semua pergerakan kredit: transaksi, deposit, dan refund."],
            "view-transactions": ["Transaksi", "Transaksi", "Riwayat pesanan beserta status dan nomor serinya."],
            "view-tiers": ["Akun", "Tingkat kemitraan", "Bandingkan benefit setiap level mitra."],
            "view-api": ["Akun", "Integrasi API", "Kelola API key, webhook, dan IP whitelist."],
            "view-settings": ["Akun", "Pengaturan", "Data akun dan preferensi portal."],
            "view-news": ["Akun", "Berita & pembaruan", "Pengumuman terbaru dari admin NexShop."]
        };

        Object.keys(peta).forEach(function (id) {
            var view = document.getElementById(id);
            if (!view || view.querySelector(":scope > .tvd-page-head")) return;
            var isi = peta[id];
            var kepala = document.createElement("header");
            kepala.className = "tvd-page-head";
            kepala.innerHTML =
                '<nav class="tvd-page-crumb"><span>' + isi[0] + '</span><b>' + isi[1] + '</b></nav>' +
                '<h2>' + isi[1] + '</h2><p>' + isi[2] + '</p>';
            view.insertBefore(kepala, view.firstChild);
        });
    }

    // Merek untuk tampilan ponsel: elemen baru supaya tidak terkena aturan lama.
    function pindahView(id) {
        var nav = document.querySelector('.tv-nav-link[data-view="' + id + '"]');
        if (nav) { nav.click(); return true; }
        return false;
    }

    function pasangNavigasiTombol() {
        if (window.__tvdNavTombol) return;
        window.__tvdNavTombol = 1;
        document.addEventListener("click", function (ev) {
            var bertarget = ev.target.closest("[data-view-target]");
            if (bertarget) {
                ev.preventDefault();
                pindahView(bertarget.getAttribute("data-view-target"));
                return;
            }
            var deposit = ev.target.closest(".tvd-btn-deposit");
            if (deposit && !deposit.hasAttribute("data-view-target")) {
                pindahView("view-deposit");
            }
        }, true);
    }

    function placeholderRingkas() {
        var input = document.getElementById("tvdSearch");
        if (!input) return;
        function pas() {
            input.setAttribute("placeholder", window.innerWidth <= 640
                ? "Cari produk atau transaksi"
                : "Cari produk, kode SKU, ID transaksi, atau mutasi...");
        }
        pas();
        window.addEventListener("resize", pas);
    }

    function merekPonsel() {
        var papan = document.querySelector("#sectionAuth .tv-auth-card");
        if (!papan || papan.querySelector(".ax-mobile-brand")) return;
        var el = document.createElement("div");
        el.className = "ax-mobile-brand";
        el.innerHTML = '<img src="/images/nexshop-logo-transparent.webp" alt="NexShop" width="32" height="32"><span>NexShop</span>';
        papan.insertBefore(el, papan.firstChild);
    }

    function judulTabAuth() {
        var judul = document.getElementById("axAuthTitle");
        var sub = document.getElementById("axAuthSubtitle");
        if (!judul) return;

        function terapkan() {
            var daftar = document.getElementById("authPaneRegister");
            var masuk = document.getElementById("authPaneLogin");
            var modeDaftar = daftar && !daftar.hidden && getComputedStyle(daftar).display !== "none";
            var modeMasuk = masuk && !masuk.hidden && getComputedStyle(masuk).display !== "none";
            if (modeDaftar && !modeMasuk) {
                judul.textContent = "Buat akun reseller";
                if (sub) sub.textContent = "Daftar gratis, mulai transaksi dengan harga modal mitra.";
            } else {
                judul.textContent = "Masuk ke akun";
                if (sub) sub.textContent = "Selamat datang kembali. Masukkan email dan password untuk melanjutkan.";
            }
        }

        ["tabBtnLogin", "tabBtnRegister"].forEach(function (id) {
            var t = document.getElementById(id);
            if (t) t.addEventListener("click", function () { setTimeout(terapkan, 60); });
        });
        terapkan();
        [500, 1500, 3000].forEach(function (ms) { setTimeout(terapkan, ms); });
    }

    // ── Penjaga kontras: hitung latar efektif lalu pilih warna teks terbaik ──
    function perbaikiKontras() {
        var SELEKTOR = [
            ".tv-brand-title span", ".tv-brand-sub", ".tv-brand-tag", ".pr-navlabel", ".pr-sidebar-version",
            ".tv-nav-link", ".tv-nav-link *", ".tv-user-avatar", ".tv-user-name", ".tv-badge-role", ".tv-badge-tier",
            ".tv-section-title", ".tv-section-title span", ".tv-portal-tier-title", ".tv-portal-tier-discount",
            ".tv-btn-deposit-action", ".tv-btn-deposit-action span", ".tv-deposit-method-option",
            ".tvd-stat small", ".tvd-stat-top span", ".tvd-date", ".tvd-page-head p", ".tvd-page-crumb",
            ".tvd-balance-label", ".tvd-balance-note", ".tvd-level-link", ".tvd-level-note", ".tv-portal-password-link",
            "#btnLoginSubmit", "#btnLoginSubmit span", "#btnSubmitDeposit", "#btnSubmitDeposit span",
            ".tv-auth-card-title", ".tv-auth-card-subtitle", ".ax-bantuan", ".tv-auth-tab",
            "#btnSaveSettings", "#btnSaveSettings *", "[data-csp-style=\"s6e07a330028fb1\"]"
        ];

        function latar(el) {
            var e = el;
            while (e && e.nodeType === 1) {
                var c = getComputedStyle(e);
                var g = c.backgroundImage || "";
                if (g && g !== "none") {
                    var m = g.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/);
                    if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
                }
                var bg = c.backgroundColor || "";
                var m2 = bg.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
                if (m2 && (m2[4] === undefined || Number(m2[4]) > 0.5)) {
                    return [Number(m2[1]), Number(m2[2]), Number(m2[3])];
                }
                e = e.parentElement;
            }
            return [255, 255, 255];
        }

        function luminansi(rgb) {
            return rgb.map(function (v) {
                var c = v / 255;
                return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
            }).reduce(function (a, v, i) { return a + v * [0.2126, 0.7152, 0.0722][i]; }, 0);
        }

        function rasio(a, b) {
            var la = luminansi(a), lb = luminansi(b);
            return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
        }

        // Ikon di tombol biru harus putih (aturan lama mewarnainya cokelat).
        ["#btnLoginSubmit svg", "#btnLoginSubmit svg *", "#btnSubmitDeposit svg", "#btnSubmitDeposit svg *",
         ".tv-auth-primary svg", ".tv-auth-primary svg *"].forEach(function (sel) {
            document.querySelectorAll(sel).forEach(function (el) {
                el.style.setProperty("stroke", "#FFFFFF", "important");
                el.style.setProperty("fill", "none", "important");
            });
        });

        var kandidat = ["#FFFFFF", "#0F172A", "#5B7180", "#B9C7DC"];
        SELEKTOR.forEach(function (sel) {
            document.querySelectorAll(sel).forEach(function (el) {
                var c = getComputedStyle(el);
                if (c.display === "none" || c.visibility === "hidden") return;
                var teks = (el.textContent || "").trim();
                if (!teks) return;
                var belakang = latar(el);
                var warna = c.color.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/);
                if (!warna) return;
                var sekarang = [Number(warna[1]), Number(warna[2]), Number(warna[3])];
                var ukuran = parseFloat(c.fontSize) || 14;
                var tebal = Number(c.fontWeight) || 400;
                var besar = ukuran >= 24 || (ukuran >= 18.66 && tebal >= 700);
                var ambang = besar ? 3 : 4.5;
                if (rasio(sekarang, belakang) >= ambang) return;

                var terbaik = kandidat[0], nilaiTerbaik = 0;
                kandidat.forEach(function (k) {
                    var m = k.match(/#(..)(..)(..)/);
                    var rgb = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
                    var n = rasio(rgb, belakang);
                    if (n > nilaiTerbaik) { nilaiTerbaik = n; terbaik = k; }
                });
                if (nilaiTerbaik >= ambang) {
                    el.style.setProperty("color", terbaik, "important");
                    el.style.setProperty("-webkit-text-fill-color", terbaik, "important");
                }
            });
        });
    }

    function mulai() {
        isiJam();
        setInterval(isiJam, 1000);
        isiTanggal();
        // Tanggal berganti saat halaman dibiarkan terbuka.
        setInterval(isiTanggal, 60000);
        sambungIdentitas();
        sambungPencarian();
        warnaiCookie();
        susunDashboard();
        lengkapiRail();
        subteksStatistik();
        isiTampilanStatis();
        judulTabAuth();
        merekPonsel();
        placeholderRingkas();
        pasangNavigasiTombol();
        perbaikiKontras();
        [600, 1500, 3000, 6000, 9000, 14000].forEach(function (ms) { setTimeout(perbaikiKontras, ms); });
        document.addEventListener("click", function () { setTimeout(perbaikiKontras, 400); }, true);
        kepalaHalaman();
        isiSapaan();

        var tier = document.getElementById("sidebarTierBadge");
        var vip = document.getElementById("tvdVipTier");
        if (tier && vip && teks(tier)) vip.textContent = teks(tier);

        var namaSumber = document.getElementById("topWidgetFullName");
        var kodeSumber = document.getElementById("topWidgetMemberCode");
        function salinHeader() {
            var n = teks(namaSumber);
            var k = teks(kodeSumber);
            var elN = document.getElementById("tvdName");
            var elK = document.getElementById("tvdCode");
            if (elN && n && !/^Memuat/i.test(n)) elN.textContent = n.split(" ")[0];
            if (elK && k && k !== "...") elK.textContent = k;
        }
        salinHeader();
        [900, 2500, 5000].forEach(function (ms) { setTimeout(salinHeader, ms); });

        var tanggal = document.getElementById("tvdDate");
        function tanggalWib() {
            if (!tanggal) return;
            var sekarang = new Date();
            var bagian = new Intl.DateTimeFormat("id-ID", {
                weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta"
            }).format(sekarang);
            tanggal.textContent = bagian + " · Ringkasan aktivitas toko kamu";
        }
        tanggalWib();

        // Sapaan mengikuti jam WIB saat halaman dibuka, dan ikut berubah
        // kalau halaman dibiarkan terbuka melewati pergantian waktu.
        var kepalaSapaan = document.querySelector(".tvd-greeting");
        function sapaanWib() {
            if (!kepalaSapaan || !kepalaSapaan.firstChild || kepalaSapaan.firstChild.nodeType !== 3) return;
            var jam = Number(new Intl.DateTimeFormat("en-GB", {
                hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Jakarta"
            }).format(new Date()));
            var kata = jam < 11 ? "Selamat pagi" : (jam < 15 ? "Selamat siang" : (jam < 19 ? "Selamat sore" : "Selamat malam"));
            var baru = kata + ", ";
            if (kepalaSapaan.firstChild.nodeValue !== baru) kepalaSapaan.firstChild.nodeValue = baru;
        }
        sapaanWib();
        setInterval(function () { sapaanWib(); tanggalWib(); }, 30000);
        document.addEventListener("visibilitychange", function () {
            if (!document.hidden) { sapaanWib(); tanggalWib(); }
        });

        function salinOmzet() {
            var sumber = document.getElementById("statThisMonthAmount");
            var target = document.getElementById("tvdVipOmzet");
            if (sumber && target && teks(sumber)) target.textContent = teks(sumber).replace(/^Rp\s?/, "Rp ");
        }
        salinOmzet();
        [1200, 3000, 6000].forEach(function (ms) { setTimeout(salinOmzet, ms); });


        // Tandai chip nominal yang cocok dengan isian, agar jelas mana aktif.
        function segarkanChip() {
            var input = document.getElementById("inputDepositAmount");
            if (!input) return;
            var nilai = parseInt(String(input.value || "").replace(/[^0-9]/g, ""), 10) || 0;
            document.querySelectorAll("button.tv-btn-deposit-action").forEach(function (b) {
                if (b.dataset && b.dataset.depositMethod) return;
                var angka = parseInt((b.textContent || "").replace(/[^0-9]/g, ""), 10) || 0;
                if (!angka) return;
                b.classList.toggle("is-selected", angka === nilai);
            });
        }
        segarkanChip();
        ["input", "change", "keyup"].forEach(function (ev) {
            var i = document.getElementById("inputDepositAmount");
            if (i) i.addEventListener(ev, segarkanChip);
        });
        setInterval(segarkanChip, 1500);


        // Panel kiri dan kanan di halaman Produk punya area gulir sendiri,
        // jadi menggulir daftar game tidak menggeser panel detail dan
        // sebaliknya. Tinggi panel dihitung dari sisa layar.
        function aturTinggiProduk() {
            var layar = document.getElementById("view-products");
            if (!layar || !layar.classList.contains("active")) return;
            var belah = layar.querySelector(".tvp-split");
            if (!belah) return;
            if (window.matchMedia("(max-width: 1023px)").matches) {
                layar.style.removeProperty("--tvp-panel-h");
                return;
            }
            var atas = belah.getBoundingClientRect().top;
            var tinggi = Math.max(520, Math.round(window.innerHeight - atas - 24));
            layar.style.setProperty("--tvp-panel-h", tinggi + "px");
        }
        aturTinggiProduk();
        window.addEventListener("resize", aturTinggiProduk);
        setInterval(aturTinggiProduk, 1200);


        // Setelah katalog lengkap, baris hitung "… produk NexShop tersedia"
        // tidak perlu tampil lagi karena jumlahnya sudah ada di subjudul,
        // kotak informasi, dan bilah alat.
        function sembunyikanProgresKatalog() {
            var el = document.getElementById("tvProductCatalogProgress");
            if (el && /tersedia/i.test(el.textContent || "")) el.hidden = true;
        }
        setTimeout(sembunyikanProgresKatalog, 6000);
        setInterval(sembunyikanProgresKatalog, 4000);


        // Tandai tombol tampilan yang sedang aktif (Grid Foto / Tabel Rinci)
        // supaya terlihat jelas mana yang hidup.
        function tandaiTampilanProduk() {
            var grid = document.getElementById("btnViewGrid");
            var tabel = document.getElementById("btnViewTable");
            if (!grid || !tabel) return;
            var kisi = document.getElementById("tvProductsGridView");
            var modeKisi = kisi ? getComputedStyle(kisi).display !== "none" : true;
            grid.classList.toggle("is-aktif", modeKisi);
            tabel.classList.toggle("is-aktif", !modeKisi);
            grid.setAttribute("aria-pressed", modeKisi ? "true" : "false");
            tabel.setAttribute("aria-pressed", modeKisi ? "false" : "true");
        }
        tandaiTampilanProduk();
        setInterval(tandaiTampilanProduk, 1200);


        // ── Pencarian global: produk, transaksi, dan mutasi ───────────────
        // Sebelumnya kotak cari hanya menyaring menu samping sehingga terasa
        // "tidak bisa mencari apa-apa". Sekarang hasilnya nyata dan bisa
        // diklik untuk membuka halaman terkait.
        var pencarianTimer = null;

        function rupiahCari(nilai) {
            return "Rp " + (Number(nilai) || 0).toLocaleString("id-ID");
        }

        function daftarDari(nilai, kunci) {
            if (Array.isArray(nilai)) return nilai;
            if (nilai && Array.isArray(nilai[kunci])) return nilai[kunci];
            if (nilai && Array.isArray(nilai.items)) return nilai.items;
            if (nilai && Array.isArray(nilai.data)) return nilai.data;
            return [];
        }

        function kumpulanPencarian() {
            var hasil = [];
            var produk = daftarDari(window.allProducts, "products");
            var pesanan = daftarDari(window.allOrders, "orders");
            var mutasi = daftarDari(window.depositRiwayat || window.saldoMutasi, "mutations");

            produk.forEach(function (p) {
                hasil.push({
                    jenis: "Produk",
                    judul: (p.nama || "Produk"),
                    keterangan: (p.kode_produk || "-") + (p.operator ? " · " + p.operator : ""),
                    nilai: (p.kode_produk || "") + " " + (p.nama || "") + " " + (p.operator || "") + " " + (p.kategori || ""),
                    aksi: function () {
                        var pindah = document.querySelector('.tv-nav-link[data-view="view-products"]');
                        if (pindah) pindah.click();
                        var kotak = document.getElementById("inputSearchProduct");
                        if (kotak) {
                            kotak.value = p.kode_produk || p.nama || "";
                            kotak.dispatchEvent(new Event("input", { bubbles: true }));
                        }
                    }
                });
            });

            pesanan.forEach(function (o) {
                hasil.push({
                    jenis: "Transaksi",
                    judul: o.product_name || o.produk || "Transaksi",
                    keterangan: [o.id, o.target, o.status].filter(Boolean).join(" · "),
                    nilai: [o.id, o.product_name, o.target, o.status].filter(Boolean).join(" "),
                    aksi: function () {
                        var pindah = document.querySelector('.tv-nav-link[data-view="view-transactions"]');
                        if (pindah) pindah.click();
                    }
                });
            });

            mutasi.forEach(function (m) {
                hasil.push({
                    jenis: "Mutasi",
                    judul: (m.description || m.deskripsi || "Mutasi saldo"),
                    keterangan: [rupiahCari(m.amount), (m.created_at || "").slice(0, 10)].filter(Boolean).join(" · "),
                    nilai: [m.description, m.id, m.amount].filter(Boolean).join(" "),
                    aksi: function () {
                        var pindah = document.querySelector('.tv-nav-link[data-view="view-mutations"]');
                        if (pindah) pindah.click();
                    }
                });
            });

            return hasil;
        }

        function tutupHasilCari() {
            var panel = document.getElementById("tvSearchResults");
            var kotak = document.getElementById("tvdSearch");
            if (panel) { panel.hidden = true; panel.innerHTML = ""; }
            if (kotak) kotak.setAttribute("aria-expanded", "false");
        }

        function gambarHasilCari(kata) {
            var panel = document.getElementById("tvSearchResults");
            var kotak = document.getElementById("tvdSearch");
            if (!panel || !kotak) return;

            var kunci = String(kata || "").trim().toLowerCase();
            if (!kunci) { tutupHasilCari(); return; }

            var semua = kumpulanPencarian();
            var cocok = semua.filter(function (x) { return x.nilai.toLowerCase().indexOf(kunci) !== -1; });

            // Kelompokkan per jenis, ambil maksimal 6 tiap jenis.
            var jenis = {};
            cocok.forEach(function (x) {
                jenis[x.jenis] = jenis[x.jenis] || [];
                if (jenis[x.jenis].length < 6) jenis[x.jenis].push(x);
            });

            var isi = "";
            Object.keys(jenis).forEach(function (nama) {
                isi += '<div class="tvd-cari-grup">' + nama + '</div>';
                jenis[nama].forEach(function (x) {
                    isi += '<button type="button" class="tvd-cari-baris" role="option" data-cari-jenis="' + nama + '" data-cari-nilai="' +
                        String(x.nilai).replace(/"/g, "&quot;") + '">' +
                        '<span class="tvd-cari-judul">' + (x.judul || "-") + '</span>' +
                        '<span class="tvd-cari-ket">' + (x.keterangan || "") + '</span></button>';
                });
            });

            if (!isi) {
                isi = '<div class="tvd-cari-kosong">Tidak ada hasil untuk “' + kata.replace(/[<>&]/g, "") + '”. Coba kode SKU, nama produk, ID transaksi, atau keterangan mutasi.</div>';
            }

            panel.innerHTML = isi;
            panel.hidden = false;
            kotak.setAttribute("aria-expanded", "true");

            panel.querySelectorAll("[data-cari-jenis]").forEach(function (tombol) {
                tombol.addEventListener("click", function () {
                    var nilai = tombol.dataset.cariNilai;
                    var target = semua.filter(function (x) { return x.nilai === nilai; })[0];
                    tutupHasilCari();
                    if (target && typeof target.aksi === "function") target.aksi();
                });
            });
        }

        function pasangPencarianGlobal() {
            var kotak = document.getElementById("tvdSearch");
            if (!kotak || kotak.dataset.tvdCari === "1") return;
            kotak.dataset.tvdCari = "1";

            kotak.addEventListener("input", function () {
                clearTimeout(pencarianTimer);
                var kata = kotak.value;
                pencarianTimer = setTimeout(function () { gambarHasilCari(kata); }, 160);
            });

            kotak.addEventListener("keydown", function (ev) {
                if (ev.key === "Escape") { kotak.value = ""; tutupHasilCari(); }
                if (ev.key === "Enter") {
                    ev.preventDefault();
                    var pertama = document.querySelector("#tvSearchResults [data-cari-jenis]");
                    if (pertama) pertama.click();
                }
            });

            kotak.addEventListener("focus", function () {
                if (kotak.value.trim()) gambarHasilCari(kotak.value);
            });

            document.addEventListener("click", function (ev) {
                if (!ev.target.closest(".tvd-topbar-cari")) tutupHasilCari();
            });
        }

        pasangPencarianGlobal();
        setInterval(pasangPencarianGlobal, 2000);
        new MutationObserver(warnaiCookie).observe(document.body, { childList: true, subtree: true });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", mulai, { once: true });
    } else {
        mulai();
    }
})();
