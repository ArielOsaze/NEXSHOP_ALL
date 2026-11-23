"use strict";

/**
 * Spotlight Card untuk marketplace/topup (pola React Bits, tanpa React).
 * Hanya menulis dua variabel CSS pada kartu yang sedang disentuh kursor.
 */

(function () {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    var kartu = ".market-card, .mkt-pay-card";
    var antre = false;
    var sasaran = null;
    var x = 50;
    var y = 0;

    document.addEventListener("pointermove", function (ev) {
        var el = ev.target && ev.target.closest ? ev.target.closest(kartu) : null;
        if (!el) return;
        var kotak = el.getBoundingClientRect();
        if (!kotak.width || !kotak.height) return;
        sasaran = el;
        x = ((ev.clientX - kotak.left) / kotak.width) * 100;
        y = ((ev.clientY - kotak.top) / kotak.height) * 100;
        if (antre) return;
        antre = true;
        requestAnimationFrame(function () {
            if (sasaran) {
                sasaran.style.setProperty("--nx-x", x.toFixed(1) + "%");
                sasaran.style.setProperty("--nx-y", y.toFixed(1) + "%");
            }
            antre = false;
        });
    }, { passive: true });
})();
