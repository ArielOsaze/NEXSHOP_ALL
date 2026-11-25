(function () {
  "use strict";
  var API = "/api/gobiz";
  var el = function (id) { return document.getElementById(id); };
  var otpToken = "", deviceId = "";

  function pesan(t, jenis) { var p = el("pesan"); p.textContent = t; p.className = "pesan on " + (jenis || "err"); }
  function bersih() { el("pesan").className = "pesan"; }

  function panggil(path, opts) {
    var o = opts || {};
    o.credentials = "same-origin";
    o.headers = Object.assign({ "Content-Type": "application/json" }, o.headers || {});
    return fetch(API + path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.message || "HTTP " + r.status);
        return d;
      });
    });
  }

  /**
   * Tukar kunci admin dengan cookie HttpOnly.
   *
   * Kunci tidak disimpan di JavaScript atau sessionStorage: setelah unlock,
   * server mengirim cookie yang tidak bisa dibaca skrip. Kunci hanya diketik
   * sekali per perangkat (berlaku 30 hari).
   */
  function buka(kunci) {
    return fetch(API + "/unlock", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: kunci })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.message || "Kunci admin salah.");
        return true;
      });
    });
  }

  function fieldKunci() { return el("kunci") ? el("kunci").closest(".gobiz-field") : null; }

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

  function tampilKunci(teks) {
    el("badge").textContent = "ISI KUNCI";
    el("badge").className = "badge bad";
    el("statusTeks").textContent = teks || "Masukkan kunci admin sekali. Setelah itu halaman terbuka sendiri.";
    var f = fieldKunci();
    if (f) f.hidden = false;
    if (el("kunci")) el("kunci").focus();
  }

  function muatStatus() {
    return panggil("/status").then(function (d) {
      var f = fieldKunci();
      if (f) f.hidden = true;
      tampilStatus(d);
    }).catch(function (e) {
      if (/kunci|401/i.test(e.message)) {
        tampilKunci(e.message);
      } else {
        el("badge").textContent = "GAGAL";
        el("badge").className = "badge bad";
        el("statusTeks").textContent = e.message;
      }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var f = fieldKunci();
    if (f) f.hidden = true;

    el("kunci").addEventListener("change", function () {
      var k = el("kunci").value.trim();
      if (!k) return;
      el("statusTeks").textContent = "Membuka…";
      buka(k).then(function () {
        el("kunci").value = "";
        bersih();
        return muatStatus();
      }).catch(function (e) {
        pesan(e.message);
        tampilKunci(e.message);
      });
    });

    el("btnOtp").addEventListener("click", function () {
      bersih();
      var hp = el("hp").value.trim();
      if (!hp) { pesan("Isi nomor HP merchant dulu."); return; }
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
