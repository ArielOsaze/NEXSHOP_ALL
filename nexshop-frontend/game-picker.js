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

  function render(filter) {
    var q = String(filter || "").toLowerCase();
    var items = opsi().filter(function (o) { return !q || o.textContent.toLowerCase().indexOf(q) !== -1; });
    if (!items.length) { list.innerHTML = '<p class="nx-pick__empty">Game tidak ditemukan.</p>'; return; }
    list.innerHTML = items.map(function (o) {
      var aktif = o.value === select.value;
      return '<button type="button" role="option" aria-selected="' + aktif + '" class="nx-pick__item' +
        (aktif ? " is-active" : "") + '" data-value="' + o.value.replace(/"/g, "&quot;") + '">' +
        '<span>' + o.textContent + '</span>' +
        (aktif ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l4 4 10-10"/></svg>' : "") +
        '</button>';
    }).join("");
  }

  function buka() {
    panel.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    render("");
    if (search) { search.value = ""; search.focus(); }
  }
  function tutup() {
    panel.hidden = true;
    btn.setAttribute("aria-expanded", "false");
  }

  btn.addEventListener("click", function () { panel.hidden ? buka() : tutup(); });
  if (search) search.addEventListener("input", function () { render(search.value); });
  list.addEventListener("click", function (e) {
    var item = e.target.closest(".nx-pick__item");
    if (!item) return;
    select.value = item.dataset.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    sinkronLabel(); tutup();
  });
  document.addEventListener("click", function (e) {
    if (!panel.hidden && !e.target.closest("#gamePick")) tutup();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") tutup(); });
  select.addEventListener("change", sinkronLabel);

  new MutationObserver(function () { sinkronLabel(); if (!panel.hidden) render(search ? search.value : ""); })
    .observe(select, { childList: true });
  sinkronLabel();
})();
