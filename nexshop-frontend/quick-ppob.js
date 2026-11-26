/* Tab Pulsa & PLN di panel Top Up Kilat: tampil inline, bukan redirect. */
(function () {
  "use strict";
  var API = "/api";
  var state = { pulsa: null, pln: null };

  function el(id) { return document.getElementById(id); }
  function rupiah(n) { return "Rp" + Number(n || 0).toLocaleString("id-ID"); }

  function setTab(tab) {
    document.querySelectorAll("[data-order-tab]").forEach(function (b) {
      b.setAttribute("aria-selected", String(b.dataset.orderTab === tab));
    });
    var gameSteps = document.querySelectorAll(".nx26-quick .nx26-step2:not([data-order-panel])");
    gameSteps.forEach(function (s) { s.hidden = tab !== "game"; });
    ["pulsa", "pln"].forEach(function (k) {
      var p = document.querySelector('[data-order-panel="' + k + '"]');
      if (p) p.hidden = tab !== k;
    });
    var foot = document.querySelector(".nx26-quick-foot");
    if (foot) foot.hidden = tab !== "game";
    if (tab === "pulsa" && !state.pulsa) muatPulsa();
    if (tab === "pln" && !state.pln) muatPln();
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-order-tab]");
    if (!b || !b.closest(".nx26-quick")) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setTab(b.dataset.orderTab);
  }, true);

  function renderNominals(box, products, kategori) {
    if (!box) return;
    if (!products.length) { box.innerHTML = '<p class="nx26-step2-hint">Nominal belum tersedia.</p>'; return; }
    box.innerHTML = products.slice(0, 8).map(function (p) {
      var harga = p.harga_jual || p.price || 0;
      return '<a class="nx26-nominal" href="/marketplace?kategori=' + encodeURIComponent(kategori) +
        '&produk=' + encodeURIComponent(p.id) + '"><strong>' + (p.nama || "Nominal") +
        '</strong><span>' + rupiah(harga) + '</span></a>';
    }).join("");
  }

  function produkOperator(id, box, kategori) {
    if (!id) return;
    fetch(API + "/topup/catalog/group/operator/" + encodeURIComponent(id) + "/products?limit=12")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { renderNominals(box, (d && d.products) || [], kategori); })
      .catch(function () {});
  }

  function muatPulsa() {
    state.pulsa = true;
    var sel = el("pulsaOperator");
    fetch(API + "/topup/catalog/operators?kategori=Pulsa&limit=40")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var items = (d && d.items) || [];
        if (!sel) return;
        sel.innerHTML = items.map(function (o) {
          return '<option value="' + o.id + '">' + o.name + "</option>";
        }).join("") || '<option value="">Tidak ada operator</option>';
        if (items[0]) produkOperator(items[0].id, el("pulsaNominals"), "Pulsa");
      })
      .catch(function () {});
    if (sel) sel.addEventListener("change", function () {
      produkOperator(sel.value, el("pulsaNominals"), "Pulsa");
    });
  }

  function muatPln() {
    state.pln = true;
    fetch(API + "/topup/catalog/operators?kategori=PLN&limit=5")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var items = (d && d.items) || [];
        if (items[0]) produkOperator(items[0].id, el("plnNominals"), "PLN");
      })
      .catch(function () {});
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTab("game"); });
  else setTab("game");
})();
