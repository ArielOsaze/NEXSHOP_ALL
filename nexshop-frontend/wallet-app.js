/* NexWallet — saldo, top up QRIS, mutasi. */
(function () {
  "use strict";
  var token = "";
  try { token = localStorage.getItem("nexshop-public-token") || localStorage.getItem("token") || ""; } catch (e) {}
  if (!token) { window.location.replace("/login?next=/wallet"); return; }

  var API = "/api";
  var el = function (id) { return document.getElementById(id); };
  var rupiah = function (n) { return "Rp" + Number(n || 0).toLocaleString("id-ID"); };
  var nominal = 0;
  var semuaMutasi = [];
  var filter = "all";
  var cari = "";
  var poll = null;
  var sisaDetik = 0;
  var timerInt = null;

  function auth() { return { Authorization: "Bearer " + token, Accept: "application/json" }; }

  function muat() {
    fetch(API + "/wallet/me", { headers: auth() })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.d.message || "Gagal memuat dompet");
        var w = res.d.wallet || {};
        el("saldo").textContent = rupiah(w.balance);
        el("statusDompet").textContent = (w.status || "aktif").toLowerCase();
        el("walletId").textContent = w.id ? ("ID " + String(w.id).slice(0, 8).toUpperCase()) : "NexWallet";
        semuaMutasi = res.d.recent_transactions || [];
        renderMutasi();
      })
      .catch(function (e) { el("topupStatus").textContent = e.message; });
  }

  function renderMutasi() {
    var box = el("mutasi");
    var data = semuaMutasi.filter(function (t) {
      var masuk = Number(t.amount || 0) >= 0;
      if (filter === "in" && !masuk) return false;
      if (filter === "out" && masuk) return false;
      var teks = ((t.description || "") + " " + (t.type || "") + " " + (t.reference || "")).toLowerCase();
      return !cari || teks.indexOf(cari) !== -1;
    });
    if (!data.length) { box.innerHTML = '<li class="w-empty">Belum ada mutasi.</li>'; return; }
    box.innerHTML = data.map(function (t) {
      var masuk = Number(t.amount || 0) >= 0;
      var waktu = t.created_at ? new Date(t.created_at).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
      var ket = t.description || t.type || "Mutasi saldo";
      return '<li class="w-item"><span class="w-ic">' + (masuk ? "↓" : "↑") + '</span>' +
        '<span class="w-body"><b>' + ket + '</b><small>' + (t.reference ? t.reference + " · " : "") + waktu + '</small></span>' +
        '<span class="w-amount ' + (masuk ? "in" : "") + '">' + (masuk ? "+" : "") + rupiah(t.amount) + "</span></li>";
    }).join("");
  }

  document.querySelectorAll("#nominalCepat button").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll("#nominalCepat button").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
      b.setAttribute("aria-pressed", "true");
      nominal = Number(b.dataset.nom);
      el("nominal").value = nominal.toLocaleString("id-ID");
    });
  });

  el("nominal").addEventListener("input", function () {
    var v = String(el("nominal").value || "").replace(/\D/g, "");
    if (!v) { el("nominal").value = ""; return; }
    el("nominal").value = Number(v).toLocaleString("id-ID");
    nominal = Number(v);
    document.querySelectorAll("#nominalCepat button").forEach(function (x) {
      x.setAttribute("aria-pressed", String(Number(x.dataset.nom) === nominal));
    });
  });

  document.querySelectorAll("#histTabs button").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll("#histTabs button").forEach(function (x) { x.setAttribute("aria-selected", "false"); });
      b.setAttribute("aria-selected", "true");
      filter = b.dataset.filter;
      renderMutasi();
    });
  });
  el("histSearch").addEventListener("input", function () { cari = el("histSearch").value.trim().toLowerCase(); renderMutasi(); });

  function mulaiTimer(detik) {
    sisaDetik = detik || 900;
    el("timer").hidden = false;
    clearInterval(timerInt);
    function tick() {
      var m = Math.floor(sisaDetik / 60), s = sisaDetik % 60;
      el("timer").textContent = m + ":" + (s < 10 ? "0" : "") + s;
      if (sisaDetik <= 0) { clearInterval(timerInt); el("timer").textContent = "Kedaluwarsa"; }
      sisaDetik--;
    }
    tick();
    timerInt = setInterval(tick, 1000);
  }

  el("btnTopup").addEventListener("click", function () {
    var n = Number(String(el("nominal").value || "").replace(/\D/g, "")) || nominal;
    if (!n || n < 100000) { el("topupStatus").textContent = "Minimal top up Rp100.000."; return; }
    var btn = el("btnTopup");
    btn.disabled = true;
    el("topupStatus").textContent = "Membuat tagihan…";
    el("payEmpty").hidden = true;
    el("payBox").hidden = false;
    el("qrImg").hidden = true;
    el("qrHint").textContent = "Menyiapkan kode QRIS…";
    el("qrLink").hidden = true;

    fetch(API + "/wallet/topup", {
      method: "POST",
      headers: Object.assign({ "Content-Type": "application/json" }, auth()),
      body: JSON.stringify({ amount: n, payment_method: "qris" })
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.d.message || "Gagal membuat tagihan");
        el("topupStatus").textContent = "Tagihan dibuat. Scan QRIS untuk membayar.";
        el("paySum").innerHTML =
          '<div><span>Nominal top up</span><b>' + rupiah(res.d.amount || n) + '</b></div>' +
          '<div><span>Biaya admin</span><b>Rp0</b></div>' +
          '<div class="w-total"><span>Total dibayar</span><b>' + rupiah(res.d.amount || n) + '</b></div>';
        if (res.d.qr_image) { el("qrImg").src = res.d.qr_image; el("qrImg").hidden = false; el("qrHint").textContent = "Scan dengan aplikasi pembayaran apa pun."; }
        if (res.d.payment_url) { el("qrLink").href = res.d.payment_url; el("qrLink").hidden = !!res.d.qr_image; }
        if (!res.d.qr_image && !res.d.payment_url) el("qrHint").textContent = "Kode pembayaran tidak tersedia. Coba lagi.";
        mulaiTimer(900);
        pantau(res.d.topup_id);
      })
      .catch(function (e) { el("topupStatus").textContent = e.message; el("payBox").hidden = true; el("payEmpty").hidden = false; })
      .finally(function () { btn.disabled = false; });
  });

  function pantau(id) {
    clearInterval(poll);
    if (!id) return;
    poll = setInterval(function () {
      fetch(API + "/wallet/topup/" + encodeURIComponent(id), { headers: auth() })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          var st = d && (d.status || (d.topup && d.topup.status));
          if (st && /paid|success|settled/i.test(st)) {
            clearInterval(poll); clearInterval(timerInt);
            el("timer").textContent = "Lunas";
            el("topupStatus").textContent = "Pembayaran diterima. Saldo diperbarui.";
            muat();
          }
        })
        .catch(function () {});
    }, 5000);
  }

  muat();
})();
