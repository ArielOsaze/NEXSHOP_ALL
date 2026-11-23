"use strict";

/**
 * UX topup NexShop — pola yang diambil dari benchmark toko topup besar:
 *   · Codashop  : kartu nominal dengan harga "Dari Rp", badge TERLARIS
 *   · UniPin    : tiga jaminan di atas nominal + langkah checkout bernomor
 *   · Eneba     : harga "From" + diskon jelas pada kartu
 *
 * Skrip ini hanya menambah elemen tampilan (stepper, trust strip, bilah beli
 * lengket di ponsel). Tidak menyentuh data, handler, atau alur checkout.
 */

(function () {
    var kurangi = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function buat(tag, kelas, teks) {
        var el = document.createElement(tag);
        if (kelas) el.className = kelas;
        if (teks) el.textContent = teks;
        return el;
    }

    /* ── Langkah checkout: Data → Nominal → Bayar ───────────────────────── */
    function pasangStepper() {
        var panel = document.querySelector(".mkt-step") || document.querySelector(".mkt-buy");
        if (!panel || document.querySelector(".nx-stepper")) return;

        var langkah = buat("ol", "nx-stepper");
        ["Data tujuan", "Pilih nominal", "Bayar"].forEach(function (nama, i) {
            var li = buat("li", "nx-stepper__item" + (i === 0 ? " is-active" : ""));
            li.appendChild(buat("span", "nx-stepper__num", String(i + 1)));
            li.appendChild(buat("span", "nx-stepper__label", nama));
            langkah.appendChild(li);
        });
        panel.parentNode.insertBefore(langkah, panel);
    }

    /* ── Tiga jaminan di atas daftar nominal ────────────────────────────── */
    function pasangJaminan() {
        var denom = document.querySelector(".mkt-denoms");
        if (!denom || document.querySelector(".nx-jaminan")) return;

        var bar = buat("div", "nx-jaminan");
        [
            ["ph-seal-check", "Distributor resmi"],
            ["ph-lightning", "Proses instan"],
            ["ph-shield-checkered", "Pembayaran aman"],
        ].forEach(function (item) {
            var sel = buat("span", "nx-jaminan__item");
            var ikon = buat("i", "ph-duotone " + item[0]);
            ikon.setAttribute("aria-hidden", "true");
            sel.appendChild(ikon);
            sel.appendChild(document.createTextNode(item[1]));
            bar.appendChild(sel);
        });
        denom.parentNode.insertBefore(bar, denom);
    }

    /* ── Bilah beli lengket di ponsel ───────────────────────────────────── */
    function pasangBilah() {
        if (document.querySelector(".nx-bilah")) return;
        var ringkas = document.querySelector(".mkt-summary") || document.querySelector(".mkt-checkout-summary");
        if (!ringkas) return;

        var bilah = buat("div", "nx-bilah");
        var total = buat("div", "nx-bilah__total");
        total.appendChild(buat("small", "", "Total"));
        var nilai = buat("strong", "", "—");
        total.appendChild(nilai);
        bilah.appendChild(total);

        var tombol = buat("button", "nx-bilah__cta", "Lanjut bayar");
        tombol.type = "button";
        tombol.addEventListener("click", function () {
            var target = document.querySelector(".mkt-summary button:not([disabled]), .mkt-checkout-summary button:not([disabled])");
            if (target) {
                target.scrollIntoView({ behavior: kurangi ? "auto" : "smooth", block: "center" });
                target.focus({ preventScroll: true });
            }
        });
        bilah.appendChild(tombol);
        document.body.appendChild(bilah);

        // Salin total dari ringkasan apa adanya — tidak menghitung ulang.
        function segarkan() {
            var sumber = document.querySelector(".mkt-checkout-price, .mkt-summary [data-total], .mkt-summary .mkt-price");
            var teks = sumber ? sumber.textContent.trim() : "—";
            nilai.textContent = teks || "—";
            var siap = document.querySelector(".mkt-summary button:not([disabled])");
            tombol.disabled = !siap;
        }
        segarkan();
        setInterval(segarkan, 1200);
    }

    function pasang() {
        pasangStepper();
        pasangJaminan();
        pasangBilah();
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pasang);
    else pasang();
})();
