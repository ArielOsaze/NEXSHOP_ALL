"use strict";

/**
 * NexShop Bits — port vanilla dari pola React Bits.
 *
 *   SplitText   : judul dipecah per kata, muncul bertahap
 *   TiltedCard  : kartu miring mengikuti kursor (maks 6°)
 *   CountUp     : angka naik sekali saat terlihat
 *
 * Semua efek mati saat pengguna memilih "kurangi gerakan". Tidak ada
 * dependensi dan tidak menyentuh data: hanya kelas, transform, dan teks angka.
 */

(function () {
    var kurangi = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* ── SplitText ──────────────────────────────────────────────────────── */
    function pecahJudul(el) {
        if (el.dataset.nxPecah === "1") return;
        var teks = el.textContent.trim();
        if (!teks) return;
        el.dataset.nxPecah = "1";
        if (kurangi) return;

        var kata = teks.split(/\s+/);
        el.textContent = "";
        kata.forEach(function (k, i) {
            var span = document.createElement("span");
            span.className = "nx-kata";
            span.textContent = k;
            span.style.setProperty("--nx-i", String(i));
            el.appendChild(span);
            el.appendChild(document.createTextNode(" "));
        });
        el.classList.add("nx-pecah");
    }

    function pasangSplit() {
        document.querySelectorAll("[data-nx-split], .mkt-hero h1").forEach(pecahJudul);
    }

    /* ── TiltedCard ─────────────────────────────────────────────────────── */
    function pasangTilt() {
        if (kurangi) return;
        document.querySelectorAll("[data-nx-tilt], .market-card, .mkt-produk-item").forEach(function (el) {
            if (el.dataset.nxTilt === "1") return;
            el.dataset.nxTilt = "1";
            var raf = null;
            el.addEventListener("pointermove", function (ev) {
                if (raf) return;
                raf = requestAnimationFrame(function () {
                    var r = el.getBoundingClientRect();
                    var px = (ev.clientX - r.left) / r.width - 0.5;
                    var py = (ev.clientY - r.top) / r.height - 0.5;
                    el.style.setProperty("--nx-ry", (px * 6).toFixed(2) + "deg");
                    el.style.setProperty("--nx-rx", (-py * 6).toFixed(2) + "deg");
                    raf = null;
                });
            }, { passive: true });
            el.addEventListener("pointerleave", function () {
                el.style.setProperty("--nx-ry", "0deg");
                el.style.setProperty("--nx-rx", "0deg");
            });
        });
    }

    /* ── CountUp ────────────────────────────────────────────────────────── */
    function angka(teks) {
        var m = teks.match(/-?[\d.]+/);
        if (!m) return null;
        var n = Number(m[0].replace(/\./g, ""));
        return isFinite(n) && n > 0 ? { nilai: n, mentah: m[0] } : null;
    }

    function hitung(el) {
        if (el.dataset.nxHitung === "1") return;
        var teks = el.textContent.trim();
        var info = angka(teks);
        if (!info) return;
        el.dataset.nxHitung = "1";
        if (kurangi) return;
        var awal = teks.slice(0, teks.indexOf(info.mentah));
        var akhir = teks.slice(teks.indexOf(info.mentah) + info.mentah.length);
        var t0 = performance.now();
        function langkah(t) {
            var p = Math.min(1, (t - t0) / 700);
            var e = 1 - Math.pow(1 - p, 3);
            el.textContent = awal + Math.round(info.nilai * e).toLocaleString("id-ID") + akhir;
            if (p < 1) requestAnimationFrame(langkah);
            else el.textContent = teks;
        }
        requestAnimationFrame(langkah);
    }

    function pasangHitung() {
        var sasaran = document.querySelectorAll("[data-nx-count], .mkt-price, .mkt-produk-harga");
        if (!sasaran.length) return;
        if (!("IntersectionObserver" in window)) {
            sasaran.forEach(hitung);
            return;
        }
        var io = new IntersectionObserver(function (entri) {
            entri.forEach(function (e) {
                if (e.isIntersecting) {
                    hitung(e.target);
                    io.unobserve(e.target);
                }
            });
        }, { threshold: 0.5 });
        sasaran.forEach(function (el) { io.observe(el); });
    }

    function pasang() {

    /* ── BlurText: teks kabur lalu tajam saat terlihat ─────────────────── */
    function pasangBlur() {
        if (kurangi) return;
        var sasaran = document.querySelectorAll("[data-nx-blur], .mkt-hero-lede, .mkt-hero-kicker");
        if (!("IntersectionObserver" in window)) return;
        var io = new IntersectionObserver(function (entri) {
            entri.forEach(function (e) {
                if (!e.isIntersecting) return;
                var el = e.target;
                if (el.dataset.nxBlur === "1") return;
                el.dataset.nxBlur = "1";
                var teks = el.textContent.trim();
                if (!teks) return;
                el.textContent = "";
                teks.split(/\s+/).forEach(function (k, i) {
                    var sp = document.createElement("span");
                    sp.className = "nx-blur-kata";
                    sp.textContent = k;
                    sp.style.setProperty("--nx-i", String(i));
                    el.appendChild(sp);
                    el.appendChild(document.createTextNode(" "));
                });
                el.classList.add("nx-blur");
                io.unobserve(el);
            });
        }, { threshold: 0.35 });
        sasaran.forEach(function (el) { io.observe(el); });
    }

    /* ── Magnet: tombol tertarik ke kursor ─────────────────────────────── */
    function pasangMagnet() {
        if (kurangi) return;
        document.querySelectorAll("[data-nx-magnet], .mkt-hero button, #mktSearchBtn").forEach(function (el) {
            if (el.dataset.nxMagnet === "1") return;
            el.dataset.nxMagnet = "1";
            el.addEventListener("pointermove", function (ev) {
                var r = el.getBoundingClientRect();
                var dx = (ev.clientX - (r.left + r.width / 2)) / r.width;
                var dy = (ev.clientY - (r.top + r.height / 2)) / r.height;
                el.style.transform = "translate(" + (dx * 4).toFixed(2) + "px," + (dy * 3).toFixed(2) + "px)";
            }, { passive: true });
            el.addEventListener("pointerleave", function () { el.style.transform = ""; });
        });
    }

    /* ── ClickSpark: percikan kecil saat klik ──────────────────────────── */
    function pasangSpark() {
        if (kurangi) return;
        document.addEventListener("pointerdown", function (ev) {
            var bungkus = document.createElement("span");
            bungkus.className = "nx-spark";
            bungkus.style.left = ev.clientX + "px";
            bungkus.style.top = ev.clientY + "px";
            for (var i = 0; i < 6; i++) {
                var garis = document.createElement("i");
                garis.style.setProperty("--nx-a", (i * 60) + "deg");
                bungkus.appendChild(garis);
            }
            document.body.appendChild(bungkus);
            setTimeout(function () { bungkus.remove(); }, 520);
        }, { passive: true });
    }

    /* ── FadeContent: kartu muncul saat masuk layar ────────────────────── */
    function pasangFade() {
        if (kurangi) return;
        var sasaran = document.querySelectorAll(".market-card, .mkt-produk-item, .tvd-card, .tvd-stat");
        if (!("IntersectionObserver" in window)) return;
        sasaran.forEach(function (el) { el.classList.add("nx-fade"); });
        var io = new IntersectionObserver(function (entri) {
            entri.forEach(function (e) {
                if (e.isIntersecting) {
                    e.target.classList.add("nx-fade-muncul");
                    io.unobserve(e.target);
                }
            });
        }, { threshold: 0.12 });
        sasaran.forEach(function (el) { io.observe(el); });
    }

        pasangSplit();
        pasangBlur();
        pasangMagnet();
        pasangSpark();
        pasangFade();
        pasangTilt();
        pasangHitung();
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pasang);
    else pasang();

    // Katalog dirender ulang setelah data tiba.
    document.addEventListener("nexshop:katalog-render", pasang);
})();
