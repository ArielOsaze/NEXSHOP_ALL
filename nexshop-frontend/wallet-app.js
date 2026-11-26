/* NexShop Wallet — saldo, mutasi, top up QRIS. */
(function () {
  "use strict";
  var token = "";
  try { token = localStorage.getItem("nexshop-public-token") || localStorage.getItem("token") || ""; } catch (e) {}

  if (!token) {
    window.location.replace("/login?next=/wallet");
    return;
  }

  var API = "/api";
  var el = function (id) { return document.getElementById(id); };
  var rupiah = function (n) { return "Rp" + Number(n || 0).toLocaleString("id-ID"); };
  var nominalTerpilih = 0;
  var pollTimer = null;

  function auth() { return { Authorization: "Bearer " + token, Accept: "application/json" }; }

  function muatSaldo() {
    fetch(API + "/wallet/me", { headers: auth() })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.d.message || "Gagal memuat dompet");
        var w = res.d.wallet || {};
        el("saldo").textContent = rupiah(w.balance);
        el("statusDompet").textContent = w.status || "aktif";
        renderMutasi(res.d.recent_transactions || []);
      })
      .catch(function (e) { el("topupStatus").textContent = e.message; });
  }

  function renderMutasi(items) {
    var box = el("mutasi");
    if (!items.length) { box.innerHTML = '<li class="wallet-empty">Belum ada mutasi.</li>'; return; }
    box.innerHTML = items.map(function (t) {
      var masuk = Number(t.amount || 0) >= 0;
      return "<li><span>" + (t.description || t.type || "Mutasi") + "<br><small>" +
        (t.created_at ? new Date(t.created_at).toLocaleString("id-ID") : "") + "</small></span><b style=\"color:" +
        (masuk ? "#047857" : "#B42318") + "\">" + (masuk ? "+" : "") + rupiah(t.amount) + "</b></li>";
    }).join("");
  }

  document.querySelectorAll("#nominalCepat button").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll("#nominalCepat button").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
      b.setAttribute("aria-pressed", "true");
      nominalTerpilih = Number(b.dataset.nom);
      el("nominal").value = Number(nominalTerpilih).toLocaleString("id-ID");
    });
  });

  el("btnTopup").addEventListener("click", function () {
    var nominal = Number(String(el("nominal").value || "").replace(/\D/g, "")) || nominalTerpilih;
    if (!nominal || nominal < 100000) { el("topupStatus").textContent = "Minimal top up Rp100.000."; return; }
    var btn = el("btnTopup");
    btn.disabled = true;
    el("topupStatus").textContent = "Membuat tagihan…";
    el("qrBox").hidden = true; el("qrBox").style.display = "none";

    fetch(API + "/wallet/topup", {
      method: "POST",
      headers: Object.assign({ "Content-Type": "application/json" }, auth()),
      body: JSON.stringify({ amount: nominal, payment_method: "qris" })
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.d.message || "Gagal membuat tagihan");
        el("topupStatus").textContent = "Tagihan dibuat. Scan QRIS di bawah.";
        if (res.d.qr_image) { el("qrImg").src = res.d.qr_image; el("qrBox").hidden = false; el("qrBox").style.display = "block"; }
        if (res.d.payment_url) {
          var link = el("qrLink");
          link.href = res.d.payment_url;
          link.style.display = res.d.qr_image ? "none" : "block";
          el("qrBox").hidden = false; el("qrBox").style.display = "block";
        }
        mulaiPoll(res.d.topup_id);
      })
      .catch(function (e) { el("topupStatus").textContent = e.message; })
      .finally(function () { btn.disabled = false; });
  });

  function mulaiPoll(id) {
    clearInterval(pollTimer);
    if (!id) return;
    pollTimer = setInterval(function () {
      fetch(API + "/wallet/topup/" + encodeURIComponent(id), { headers: auth() })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          var status = d && (d.status || (d.topup && d.topup.status));
          if (status && /paid|success|settled/i.test(status)) {
            clearInterval(pollTimer);
            el("topupStatus").textContent = "Pembayaran diterima. Saldo diperbarui.";
            muatSaldo();
          }
        })
        .catch(function () {});
    }, 5000);
  }

  muatSaldo();
})();
