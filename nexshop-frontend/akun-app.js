/* Halaman Akun — profil, avatar, logout. */
(function () {
  "use strict";
  var token = "";
  try { token = localStorage.getItem("nexshop-public-token") || localStorage.getItem("token") || ""; } catch (e) {}
  if (!token) { window.location.replace("/login?next=/akun"); return; }

  var API = "/api";
  var el = function (id) { return document.getElementById(id); };
  var user = null;

  function auth() { return { Authorization: "Bearer " + token, Accept: "application/json" }; }

  function render(u) {
    user = u || {};
    var nama = user.fullname || user.name || "Pengguna NexShop";
    el("nama").textContent = nama;
    el("email").textContent = user.email || "—";
    el("telepon").textContent = user.whatsapp || user.phone || "Nomor belum ditambahkan";
    var av = el("avatar");
    if (user.avatar_url) {
      av.style.backgroundImage = "url('" + String(user.avatar_url).replace(/'/g, "%27") + "')";
      av.textContent = "";
      av.classList.add("has-foto");
    } else {
      av.textContent = String(nama).charAt(0).toUpperCase();
    }
    el("statusAkun").textContent = user.email_verified ? "Akun terverifikasi" : "Akun aktif";
    try { localStorage.setItem("nexshop_user", JSON.stringify(user)); } catch (e) {}
  }

  fetch(API + "/users/me", { headers: auth() })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { render(d && (d.user || d.data || d)); })
    .catch(function () { render(JSON.parse(localStorage.getItem("nexshop_user") || "{}")); });

  el("avatarBtn").addEventListener("click", function () { el("avatarInput").click(); });

  el("avatarInput").addEventListener("change", function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) { el("akunStatus").textContent = "Ukuran foto maksimal 3 MB."; return; }
    el("akunStatus").textContent = "Mengunggah foto…";
    var fd = new FormData();
    fd.append("image", file);
    fetch(API + "/upload?type=avatar", { method: "POST", headers: { Authorization: "Bearer " + token }, body: fd })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok || !res.d.url) throw new Error(res.d.message || "Gagal upload foto");
        return fetch(API + "/users/me/avatar", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ avatar_url: res.d.url })
        }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); });
      })
      .then(function (res) {
        if (!res.ok) throw new Error(res.d.message || "Gagal menyimpan foto");
        user.avatar_url = res.d.avatar_url;
        render(user);
        el("akunStatus").textContent = "Foto profil diperbarui.";
      })
      .catch(function (err) { el("akunStatus").textContent = err.message; });
  });

  el("logoutBtn").addEventListener("click", function () {
    try {
      localStorage.removeItem("nexshop-public-token");
      localStorage.removeItem("token");
      localStorage.removeItem("nexshop_user");
    } catch (e) {}
    window.location.assign("/");
  });
})();
