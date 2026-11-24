(function () {
  "use strict";
  var API = "/api";
  var el = function (id) { return document.getElementById(id); };
  var orderId = (new URLSearchParams(location.search).get("order") || "").trim();
  var timer = null, hitung = null, selesai = false, hargaTerakhir = 0;

  function rupiah(n) { return "Rp " + Number(n || 0).toLocaleString("id-ID"); }
  function pesan(t, jenis) { var p = el("pesan"); p.textContent = t; p.className = "pesan on " + (jenis || "err"); }

  function simpanRiwayat(d) {
    try {
      var kunci = "nexshop_orders";
      var daftar = JSON.parse(localStorage.getItem(kunci) || "[]");
      daftar = daftar.filter(function (x) { return x.id !== d.id; });
      daftar.unshift({ id: d.id, produk: d.nama_produk, harga: d.harga, status: d.status, waktu: d.created_at });
      localStorage.setItem(kunci, JSON.stringify(daftar.slice(0, 40)));
    } catch (e) { /* localStorage bisa diblokir */ }
  }

  function mulaiHitung(createdAt) {
    if (hitung) clearInterval(hitung);
    var akhir = new Date(createdAt).getTime() + 30 * 60 * 1000;
    function gambar() {
      var sisa = akhir - Date.now();
      if (sisa <= 0) {
        el("sisaWaktu").textContent = "kedaluwarsa";
        el("hitung").style.display = "none";
        clearInterval(hitung);
        return;
      }
      var m = Math.floor(sisa / 60000), s = Math.floor((sisa % 60000) / 1000);
      el("sisaWaktu").textContent = m + ":" + String(s).padStart(2, "0");
    }
    gambar();
    hitung = setInterval(gambar, 1000);
  }

  function tampilLunas(judul, sub) {
    selesai = true;
    if (timer) clearInterval(timer);
    if (hitung) clearInterval(hitung);
    el("blokQr").style.display = "none";
    el("langkahScan").style.display = "none";
    el("blokLunas").classList.add("on");
    el("judulLunas").textContent = judul;
    el("subLunas").textContent = sub;
    el("nominalLunas").textContent = rupiah(hargaTerakhir);
    el("btnInvoiceLunas").href = "/invoice?order=" + encodeURIComponent(orderId);
    el("judulHalaman").textContent = judul;
    el("subHalaman").textContent = sub;
    el("statusBox").className = "status ok";
    var titik = el("statusBox").querySelector(".dot");
    if (titik) titik.className = "dot ok";
    el("statusTeks").textContent = judul;
    // Tombol yang tidak relevan setelah lunas disembunyikan supaya tidak dobel.
    el("btnCek").style.display = "none";
    el("btnInvoice").style.display = "none";
    el("linkRiwayat").style.display = "none";
    el("hitung").style.display = "none";
  }

  function tampilGagal(judul, sub) {
    selesai = true;
    if (timer) clearInterval(timer);
    if (hitung) clearInterval(hitung);
    el("blokQr").style.display = "none";
    el("langkahScan").style.display = "none";
    el("blokLunas").classList.add("on");
    el("judulLunas").textContent = judul;
    el("subLunas").textContent = sub;
    el("judulHalaman").textContent = judul;
    el("subHalaman").textContent = sub;
    el("statusBox").className = "status bad";
    el("statusTeks").textContent = judul;
    el("nominalLunas").textContent = rupiah(hargaTerakhir);
    var lingkar = document.querySelector(".sukses-lingkar");
    if (lingkar) { lingkar.style.background = "#FEF3F2"; lingkar.style.color = "#B42318"; }
    var eyebrow = document.querySelector(".eyebrow");
    if (eyebrow) { eyebrow.textContent = "Pesanan tidak aktif"; eyebrow.style.color = "#B42318"; }
    el("btnCek").style.display = "none";
    el("btnInvoice").style.display = "none";
    el("linkRiwayat").style.display = "none";
  }

  function render(d) {
    var kunci = String(d.status || "").toLowerCase();
    el("kodeOrder").textContent = d.id;
    el("rProduk").textContent = d.nama_produk || "—";
    el("rTujuan").textContent = d.target_kind === "recipient_phone" ? "Voucher game" : (d.tujuan || "—");
    el("rEmail").textContent = d.email_samar || "—";
    el("nominal").innerHTML = rupiah(d.harga) + "<small>Nominal sudah termasuk kode unik. Bayar tepat sejumlah ini.</small>";
    el("rTotal").textContent = rupiah(d.harga);
    hargaTerakhir = Number(d.harga || 0);
    el("btnInvoice").href = "/invoice?order=" + encodeURIComponent(d.id);
    simpanRiwayat(d);

    if (d.qr_content && !selesai) {
      el("qrImg").src = API + "/topup/" + encodeURIComponent(d.id) + "/qr.png";
      mulaiHitung(d.created_at || new Date().toISOString());
    }

    if (["processing", "diproses", "paid", "sukses", "success", "completed"].indexOf(kunci) !== -1) {
      tampilLunas("Pembayaran diterima", "Pesanan sedang diproses otomatis.");
      ambilSn();
    } else if (["failed", "gagal", "expired", "cancelled"].indexOf(kunci) !== -1) {
      tampilGagal("Pesanan " + kunci, "Hubungi admin bila kamu sudah membayar.");
    } else {
      el("statusTeks").textContent = "Menunggu pembayaran…";
    }
  }

  function ambilSn() {
    fetch(API + "/topup/track/" + encodeURIComponent(orderId))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && d.tv_sn) {
          el("snBox").hidden = false;
          el("snBox").textContent = "SN: " + d.tv_sn;
        }
      })
      .catch(function () {});
  }

  // Tampilkan data pesanan secepat mungkin (endpoint publik, tanpa memanggil
  // GoBiz), baru kemudian picu pemeriksaan pembayaran di latar belakang.
  function muatCepat() {
    if (!orderId) return;
    fetch(API + "/topup/public-status/" + encodeURIComponent(orderId))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) render(d); })
      .catch(function () {});
  }

  function muat() {
    if (!orderId) {
      el("judulHalaman").textContent = "Pesanan tidak ditemukan";
      el("subHalaman").textContent = "URL tidak memuat ID pesanan.";
      return;
    }
    fetch(API + "/topup/" + encodeURIComponent(orderId) + "/cek-qris")
      .then(function (r) { if (!r.ok) throw new Error("Pesanan tidak ditemukan"); return r.json(); })
      .then(render)
      .catch(function (e) {
        el("statusBox").className = "status bad";
        el("statusTeks").textContent = e.message;
        pesan(e.message);
        if (timer) clearInterval(timer);
      });
  }

  document.addEventListener("DOMContentLoaded", function () {
    el("btnCek").addEventListener("click", function () {
      pesan("Memeriksa pembayaran…", "ok");
      muat();
      setTimeout(function () { pesan("Belum ada perubahan. Halaman ini memeriksa otomatis tiap 5 detik.", "ok"); }, 2500);
    });
    muatCepat();
    setTimeout(muat, 600);
    timer = setInterval(function () { if (!selesai) muat(); }, 5000);
  });
})();
