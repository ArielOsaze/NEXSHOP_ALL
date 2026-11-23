"use strict";

/**
 * Efek tampilan minimalis (adaptasi pola React Bits) tanpa React:
 *   - Spotlight Card : sorot lembut mengikuti kursor pada kartu dashboard
 *   - Count Up       : angka kartu statistik naik sekali saat terlihat
 *
 * Tidak menyentuh data atau handler apa pun: hanya kelas dan angka tampilan.
 * Semua efek dimatikan bila pengguna memilih "kurangi gerakan".
 */

(function () {
    var kurangiGerak = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* ── Spotlight ──────────────────────────────────────────────────────── */
    function pasangSorot() {
        var kartu = document.querySelectorAll("#sectionDashboard .tvd-card:not(.tvd-card-navy):not(.tvd-balance)");
        Array.prototype.forEach.call(kartu, function (el) {
            if (el.dataset.nxSorot === "1") return;
            el.dataset.nxSorot = "1";
            el.classList.add("nx-sorot");
            var antre = false;
            var x = 0;
            var y = 0;
            el.addEventListener("pointermove", function (ev) {
                var kotak = el.getBoundingClientRect();
                x = ((ev.clientX - kotak.left) / kotak.width) * 100;
                y = ((ev.clientY - kotak.top) / kotak.height) * 100;
                if (antre) return;
                antre = true;
                requestAnimationFrame(function () {
                    el.style.setProperty("--nx-x", x.toFixed(1) + "%");
                    el.style.setProperty("--nx-y", y.toFixed(1) + "%");
                    antre = false;
                });
            }, { passive: true });
        });
    }

    /* ── Count Up ───────────────────────────────────────────────────────── */
    function angkaDari(teks) {
        var cocok = teks.match(/-?[\d.]+/);
        if (!cocok) return null;
        var nilai = Number(cocok[0].replace(/\./g, ""));
        if (!isFinite(nilai) || nilai === 0) return null;
        return { nilai: nilai, mentah: cocok[0] };
    }

    function formatAngka(nilai, contoh) {
        var hasil = Math.round(nilai).toLocaleString("id-ID");
        // Pertahankan gaya pemisah ribuan yang dipakai teks aslinya.
        if (contoh.indexOf(".") === -1) hasil = hasil.replace(/\./g, "");
        return hasil;
    }

    function animasiAngka(el) {
        if (el.dataset.nxHitung === "1") return;
        var teks = el.textContent.trim();
        var info = angkaDari(teks);
        if (!info) return;
        el.dataset.nxHitung = "1";
        if (kurangiGerak) return;

        var awalan = teks.slice(0, teks.indexOf(info.mentah));
        var akhiran = teks.slice(teks.indexOf(info.mentah) + info.mentah.length);
        var mulai = performance.now();
        var durasi = 720;

        function langkah(sekarang) {
            var t = Math.min(1, (sekarang - mulai) / durasi);
            var halus = 1 - Math.pow(1 - t, 3);
            el.textContent = awalan + formatAngka(info.nilai * halus, info.mentah) + akhiran;
            if (t < 1) requestAnimationFrame(langkah);
            else el.textContent = teks;
        }

        requestAnimationFrame(langkah);
    }

    function pasangHitung() {
        var angka = document.querySelectorAll("#sectionDashboard .tvd-card-angka, #sectionDashboard .tvd-card-angka strong");
        if (!angka.length) return;
        if (!("IntersectionObserver" in window)) {
            Array.prototype.forEach.call(angka, animasiAngka);
            return;
        }
        var pengamat = new IntersectionObserver(function (entri) {
            entri.forEach(function (e) {
                if (e.isIntersecting) {
                    animasiAngka(e.target);
                    pengamat.unobserve(e.target);
                }
            });
        }, { threshold: 0.4 });
        Array.prototype.forEach.call(angka, function (el) {
            pengamat.observe(el);
        });
    }

    function pasang() {
        pasangSorot();
        pasangHitung();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", pasang);
    } else {
        pasang();
    }

    // Dashboard dirender ulang saat data tiba; pasang lagi tanpa menggandakan.
    document.addEventListener("nexshop:dashboard-render", pasang);
})();
