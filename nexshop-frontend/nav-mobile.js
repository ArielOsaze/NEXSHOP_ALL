/**
 * Menu navigasi mobile untuk header `nx26`.
 *
 * Tombol burger di header tidak punya perilaku bawaan. Tanpa ini tombol hanya terlihat aktif
 * tetapi tidak membuka apa pun — pengguna mengira navigasi rusak. Drawer ditutup dengan Escape,
 * klik di luar, atau saat salah satu tautan dipilih.
 */
(function () {
  "use strict";

  var tombol = document.querySelector(".nx26-burger");
  var nav = document.querySelector(".nx26-nav");
  if (!tombol || !nav) return;

  function setTerbuka(terbuka) {
    nav.classList.toggle("is-open", terbuka);
    tombol.setAttribute("aria-expanded", String(terbuka));
  }

  tombol.addEventListener("click", function (event) {
    event.stopPropagation();
    setTerbuka(!nav.classList.contains("is-open"));
  });

  nav.addEventListener("click", function (event) {
    if (event.target.closest("a")) setTerbuka(false);
  });

  document.addEventListener("click", function (event) {
    if (!nav.classList.contains("is-open")) return;
    if (event.target.closest(".nx26-nav") || event.target.closest(".nx26-burger")) return;
    setTerbuka(false);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") setTerbuka(false);
  });
})();
