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
            if (elN && n && !/^Memuat/i.test(n)) elN.textContent = n;
            if (elK && k && k !== "...") elK.textContent = k;
        }
        salinHeader();
        [900, 2500, 5000].forEach(function (ms) { setTimeout(salinHeader, ms); });

        var tanggal = document.getElementById("tvdDate");
        if (tanggal) {
            var now = new Date();
            var wib = new Date(now.getTime() + (now.getTimezoneOffset() + 420) * 60000);
            tanggal.textContent = hari[wib.getDay()] + ", " + wib.getDate() + " " +
                bulan[wib.getMonth()] + " " + wib.getFullYear() + " · Ringkasan aktivitas toko kamu";
        }

        function salinOmzet() {
            var sumber = document.getElementById("statThisMonthAmount");
            var target = document.getElementById("tvdVipOmzet");
            if (sumber && target && teks(sumber)) target.textContent = teks(sumber).replace(/^Rp\s?/, "Rp ");
        }
        salinOmzet();
        [1200, 3000, 6000].forEach(function (ms) { setTimeout(salinOmzet, ms); });

        var cariGlobal = document.getElementById("tvdSearch");
        if (cariGlobal) {
            cariGlobal.addEventListener("input", function () {
                var kata = cariGlobal.value.trim().toLowerCase();
                document.querySelectorAll(".tv-nav-link").forEach(function (btn) {
                    var cocok = !kata || teks(btn).toLowerCase().indexOf(kata) !== -1;
                    btn.style.display = cocok ? "" : "none";
                });
            });
        }
        new MutationObserver(warnaiCookie).observe(document.body, { childList: true, subtree: true });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", mulai, { once: true });
    } else {
        mulai();
    }
})();
