/* Pemilih game: panel pencarian menggantikan dropdown native. */
(function () {
  "use strict";
  var select = document.getElementById("orderGame");
  var btn = document.getElementById("gamePickBtn");
  var label = document.getElementById("gamePickLabel");
  var panel = document.getElementById("gamePickPanel");
  var search = document.getElementById("gamePickSearch");
  var list = document.getElementById("gamePickList");
  if (!select || !btn || !panel || !list) return;

  function opsi() {
    return Array.prototype.slice.call(select.options).filter(function (o) { return o.value; });
  }

  function sinkronLabel() {
    var o = select.options[select.selectedIndex];
    label.textContent = o && o.value ? o.textContent : "Pilih game";
  }

  function items() {
    return Array.prototype.slice.call(list.querySelectorAll(".nx-pick__item"));
  }

  function tandaiAktif(item) {
    items().forEach(function (el) {
      var aktif = el === item;
      el.classList.toggle("is-active", aktif);
      el.setAttribute("aria-selected", String(aktif));
      if (aktif) el.scrollIntoView({ block: "nearest" });
    });
    if (item) list.setAttribute("aria-activedescendant", item.id || "");
  }

  function render(filter) {
    var q = String(filter || "").toLowerCase();
    var daftar = opsi().filter(function (o) { return !q || o.textContent.toLowerCase().indexOf(q) !== -1; });
    if (!daftar.length) { list.innerHTML = '<p class="nx-pick__empty">Game tidak ditemukan.</p>'; return; }
    list.innerHTML = daftar.map(function (o, i) {
      var aktif = o.value === select.value;
      return '<button type="button" role="option" id="gamePickOpt' + i + '" aria-selected="' + aktif + '" class="nx-pick__item' +
        (aktif ? " is-active" : "") + '" data-value="' + o.value.replace(/"/g, "&quot;") + '">' +
        '<span>' + o.textContent + '</span>' +
        (aktif ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l4 4 10-10"/></svg>' : "") +
        '</button>';
    }).join("");
  }

  function pilihItem(item) {
    select.value = item.dataset.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    sinkronLabel();
    tutup(true);
  }

  function buka() {
    panel.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    render("");
    if (search) { search.value = ""; search.focus(); }
  }
  function tutup(kembalikanFokus) {
    panel.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    // Fokus tidak boleh tertinggal di input yang sudah tersembunyi.
    if (kembalikanFokus !== false) btn.focus();
  }

  btn.addEventListener("click", function () { panel.hidden ? buka() : tutup(); });
  if (search) search.addEventListener("input", function () { render(search.value); });
  list.addEventListener("click", function (e) {
    var item = e.target.closest(".nx-pick__item");
    if (item) pilihItem(item);
  });
  document.addEventListener("click", function (e) {
    if (!panel.hidden && !e.target.closest("#gamePick")) tutup(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !panel.hidden) { e.preventDefault(); tutup(true); return; }
    if (panel.hidden) return;
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Enter") return;
    var semua = items();
    if (!semua.length) return;
    var sekarang = semua.indexOf(document.activeElement);
    if (e.key === "Enter") {
      var dipilih = sekarang >= 0 ? semua[sekarang] : semua.find(function (el) { return el.classList.contains("is-active"); });
      if (dipilih) { e.preventDefault(); pilihItem(dipilih); }
      return;
    }
    e.preventDefault();
    var berikut = e.key === "ArrowDown"
      ? semua[Math.min(semua.length - 1, sekarang + 1)]
      : semua[Math.max(0, sekarang <= 0 ? 0 : sekarang - 1)];
    if (berikut) { berikut.focus(); tandaiAktif(berikut); }
  });
  select.addEventListener("change", sinkronLabel);

  new MutationObserver(function () { sinkronLabel(); if (!panel.hidden) render(search ? search.value : ""); })
    .observe(select, { childList: true });
  sinkronLabel();
})();
