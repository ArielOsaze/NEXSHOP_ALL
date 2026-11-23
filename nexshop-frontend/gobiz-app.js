(function () {
  "use strict";
  var API = "/api/gobiz";
  var el = function (id) { return document.getElementById(id); };
  var otpToken = "", deviceId = "";

  function kunci() { return sessionStorage.getItem("gobizKey") || el("kunci").value.trim(); }
  function pesan(t, jenis) { var p = el("pesan"); p.textContent = t; p.className = "pesan on " + (jenis || "err"); }
  function bersih() { el("pesan").className = "pesan"; }

  function panggil(path, opts) {
    var o = opts || {};
    o.headers = Object.assign({ "Content-Type": "application/json", "x-gobiz-key": kunci() }, o.headers || {});
    return fetch(API + path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.message || "HTTP " + r.status);
        return d;
      });
    });
  }

  function tampilStatus(d) {
    if (d.connected) {
      el("badge").textContent = "TERHUBUNG";
      el("badge").className = "badge ok";
      el("statusTeks").textContent = (d.outlet || "Merchant") + " · " + (d.phone || "") +
        (d.merchant_id ? " · merchant " + d.merchant_id : "");
    } else {
      el("badge").textContent = "BELUM LOGIN";
      el("badge").className = "badge bad";
      el("statusTeks").textContent = "Belum ada sesi GoBiz tersimpan.";
    }
  }

  function muatStatus() {
    if (!kunci()) { el("badge").textContent = "ISI KUNCI"; el("badge").className = "badge bad"; el("statusTeks").textContent = "Masukkan kunci admin untuk mulai."; return; }
    panggil("/status").then(tampilStatus).catch(function (e) {
      el("badge").textContent = "GAGAL";
      el("badge").className = "badge bad";
      el("statusTeks").textContent = e.message;
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var tersimpan = sessionStorage.getItem("gobizKey");
    if (tersimpan) el("kunci").value = tersimpan;

    el("kunci").addEventListener("change", function () {
      sessionStorage.setItem("gobizKey", el("kunci").value.trim());
      muatStatus();
    });

    el("btnOtp").addEventListener("click", function () {
      bersih();
      var hp = el("hp").value.trim();
      if (!hp) { pesan("Isi nomor HP merchant dulu."); return; }
      sessionStorage.setItem("gobizKey", el("kunci").value.trim());
      el("btnOtp").disabled = true;
      panggil("/request-otp", { method: "POST", body: JSON.stringify({ phone: hp }) })
        .then(function (d) {
          otpToken = d.otpToken; deviceId = d.deviceId;
          el("bagianOtp").hidden = false;
          pesan("OTP dikirim ke " + (d.phone || hp) + ". Masukkan kodenya di bawah.", "ok");
        })
        .catch(function (e) { pesan(e.message); })
        .finally(function () { el("btnOtp").disabled = false; });
    });

    el("btnVerifikasi").addEventListener("click", function () {
      bersih();
      var otp = el("otp").value.trim();
      if (!otp) { pesan("Isi kode OTP."); return; }
      el("btnVerifikasi").disabled = true;
      panggil("/verify-otp", {
        method: "POST",
        body: JSON.stringify({ phone: el("hp").value.trim(), otp: otp, otpToken: otpToken, deviceId: deviceId })
      })
        .then(function (d) {
          tampilStatus({ connected: true, outlet: d.outlet, phone: d.phone, merchant_id: d.merchant_id });
          pesan("Sesi tersimpan. Poller akan mencocokkan transaksi tiap 30 detik.", "ok");
          el("bagianOtp").hidden = true;
          el("otp").value = "";
        })
        .catch(function (e) { pesan(e.message); })
        .finally(function () { el("btnVerifikasi").disabled = false; });
    });

    el("btnPoll").addEventListener("click", function () {
      bersih();
      el("btnPoll").disabled = true;
      panggil("/poll", { method: "POST", body: JSON.stringify({ menit: 120 }) })
        .then(function (d) { pesan("Diperiksa " + d.diperiksa + " transaksi · lunas " + d.lunas + " · dicocokkan " + d.dicocokkan, "ok"); })
        .catch(function (e) { pesan(e.message); })
        .finally(function () { el("btnPoll").disabled = false; });
    });

    el("btnHapus").addEventListener("click", function () {
      bersih();
      panggil("/session", { method: "DELETE" })
        .then(function () { tampilStatus({ connected: false }); pesan("Sesi dihapus.", "ok"); })
        .catch(function (e) { pesan(e.message); });
    });

    muatStatus();
  });
})();
