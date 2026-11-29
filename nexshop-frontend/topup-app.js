
  // Gambar operator dari CDN supplier diperkecil di server: kualitas tetap,
  // byte yang diunduh jauh lebih kecil.
  function nxImg(url, w) {
    if (!url) return "";
    if (url.charAt(0) === "/") return url;
    return "/api/img?w=" + (w || 96) + "&u=" + encodeURIComponent(url);
  }

(function(){
  var API = "/api";
  var semua = [], kategori = "", terpilih = null, grup = null, produk = null;

  function rupiah(n){ return "Rp " + (Number(n)||0).toLocaleString("id-ID"); }
  function el(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }

  // Harus sama persis dengan slugifyCatalogName() di backend: "&" -> "and".
  // Sebelumnya "Free Fire & FFMAX" menjadi "free-fire-ffmax" (404), padahal
  // slug resmi API adalah "free-fire-and-ffmax".
  function slugifyNama(value){
    return String(value||"")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function renderChips(){
    if (!document.getElementById("chips")) return;
    var jenis = {};
    semua.forEach(function(g){ var j = (g.jenis || g.type || "game"); jenis[j] = (jenis[j]||0)+1; });
    var daftar = [["","Semua ("+semua.length+")"]];
    Object.keys(jenis).forEach(function(j){ daftar.push([j, j.charAt(0).toUpperCase()+j.slice(1)+" ("+jenis[j]+")"]); });
    el("chips").innerHTML = daftar.map(function(d){
      return '<button class="chip" type="button" data-kat="'+esc(d[0])+'" aria-pressed="'+(kategori===d[0])+'">'+esc(d[1])+'</button>';
    }).join("");
  }

  var TAMPIL = 0, BATCH = 20, HASIL = [], POPULER_ID = {};

  function kartu(g){
    var nama = g.nama || g.name || "Layanan";
    var ikon = g.logo || g.gambar || g.image || g.icon || "";
    var ket = g.kategori || g.category || g.jenis || "";
    var harga = g.harga_mulai || g.min_price || g.price || null;
    return '<button class="card" type="button" data-id="'+esc(g.id)+'">'
      + (ikon ? '<img src="'+esc(nxImg(ikon, 640))+'" alt="" loading="lazy" decoding="async">' : '<img alt="" src="/images/nexshop-route-mark.svg">')
      + '<b>'+esc(nama)+'</b>'
      + '<small>'+esc(ket)+'</small>'
      + '<span class="price">'+(harga ? 'Mulai <strong>'+rupiah(harga)+'</strong>' : 'Lihat nominal')+'</span>'
      + '</button>';
  }

  function sisa(){ return TAMPIL < HASIL.length; }

  function perbaruiMuat(){
    var m = el("muat");
    if (m) m.hidden = !sisa();
  }

  var terakhirTambah = 0;
  function tambahBatch(){
    var sekarang = Date.now();
    if (sekarang - terakhirTambah < 300) return;
    terakhirTambah = sekarang;
    if (!sisa()) return;
    var potong = HASIL.slice(TAMPIL, TAMPIL + BATCH);
    el("grid").insertAdjacentHTML("beforeend", potong.map(kartu).join(""));
    TAMPIL += potong.length;
    perbaruiMuat();
  }

  function renderGrid(){
    var q = el("q").value.trim().toLowerCase();
    HASIL = semua.filter(function(g){
      var okKat = !kategori || (g.jenis||g.type||"game") === kategori;
      var nama = (g.nama || g.name || "").toLowerCase();
      return okKat && (q ? true : !POPULER_ID[g.id]) && (!q || nama.indexOf(q) !== -1);
    });
    el("jumlahGrid").textContent = HASIL.length + " layanan";
    TAMPIL = 0;
    if (!HASIL.length){
      el("grid").innerHTML = '<p style="color:#5B6B7C">Tidak ada layanan yang cocok. Coba kata lain.</p>';
      perbaruiMuat();
      return;
    }
    el("grid").innerHTML = "";
    terakhirTambah = 0;
    tambahBatch();
  }

  var POPULER_NAMA = [
    "mobile legends", "pubg", "valorant", "free fire", "call of duty",
    "genshin", "arena of valor", "magic chess", "delta force", "honor of kings"
  ];

  function renderPopuler(){
    var box = el("populer"), kepala = el("kepalaPopuler");
    if (!box) return;
    var dipakai = {};
    var populer = [];
    POPULER_NAMA.forEach(function(kata){
      var g = semua.filter(function(x){
        var nama = (x.nama || x.name || "").toLowerCase();
        return nama.indexOf(kata) !== -1 && !dipakai[x.id];
      })[0];
      if (g) { populer.push(g); dipakai[g.id] = true; }
    });
    POPULER_ID = dipakai;

    if (!populer.length){ box.hidden = true; if (kepala) kepala.hidden = true; return; }
    box.innerHTML = populer.map(kartu).join("");
    box.hidden = false;
    if (kepala) kepala.hidden = false;
  }

  function muat(){
    el("grid").setAttribute("aria-busy","true");
    (async function(){
      var r1 = await fetch(API + "/topup/catalog/games?page=1&limit=60");
      var d1 = await r1.json();
      var kumpul = (d1.items || d1.data || []).slice();
      // Ikuti total_pages dari API, bukan daftar halaman tetap 2..5. Jumlah
      // game berubah-ubah, jadi permintaan ke halaman yang tidak ada hanya
      // membuang kuota (dan sempat memicu 404 di audit).
      var totalHalaman = Math.max(1, Math.min(20, Number(d1.total_pages) || 1));
      if (d1.has_more && totalHalaman > 1) {
        var sisa = await Promise.all(
          Array.from({ length: totalHalaman - 1 }, function(_, i){ return i + 2; }).map(function(hal){
            return fetch(API + "/topup/catalog/games?page=" + hal + "&limit=60")
              .then(function(r){ return r.json(); })
              .then(function(d){ return d.items || d.data || []; })
              .catch(function(){ return []; });
          })
        );
        sisa.forEach(function(bagian){ kumpul = kumpul.concat(bagian); });
      }
      return kumpul;
    })()
      .then(function(items){
        semua = items.filter(function(x){ return (x.product_count === undefined) || Number(x.product_count) > 0; }).map(function(x){
          return Object.assign({}, x, { nama: x.nama || x.name, jenis: "game" });
        });
        // Angka hero dan grid memakai satu sumber: jumlah kartu yang benar-benar dirender.
        var heroJumlah = document.querySelector(".nx26-hero .nx26-eyebrow");
        if (heroJumlah) heroJumlah.textContent = "Katalog resmi · " + semua.length + " game";
        renderChips(); renderPopuler(); renderGrid();
      })
      .catch(function(){
        el("grid").innerHTML = '<p style="color:#B42318">Katalog gagal dimuat. Coba muat ulang halaman.</p>';
      })
      .finally(function(){ el("grid").setAttribute("aria-busy","false"); });
  }

  function buka(g){
    // Kartu langsung membuka halaman layanan sendiri, bukan panel yang
    // menggulung halaman ke bawah.
    var slug = g.slug || slugifyNama(g.nama || g.name || g.id);
    location.href = "/game?slug=" + encodeURIComponent(slug);
  }

  function pilih(i){
    terpilih = produk[i];
    Array.prototype.forEach.call(el("denoms").querySelectorAll(".denom"), function(b, idx){
      b.setAttribute("aria-pressed", String(idx === i));
    });
    el("rProduk").textContent = terpilih.nama || terpilih.name || "—";
    el("rTotal").textContent = rupiah(terpilih.harga || terpilih.price || terpilih.harga_jual || 0);
    segarkan();
  }

  function segarkan(){
    var tujuan = el("tujuan").value.trim();
    el("rTujuan").textContent = tujuan || "—";
    el("btnLanjut").disabled = !(terpilih && tujuan);
  }

  el("q").addEventListener("input", renderGrid);
  el("btnCari").addEventListener("click", renderGrid);
  var btnMuat = el("btnMuat");
  if (btnMuat) btnMuat.addEventListener("click", tambahBatch);
  var sentinel = el("sentinel");
  if (sentinel && "IntersectionObserver" in window) {
    new IntersectionObserver(function(entries){
      if (entries[0].isIntersecting) tambahBatch();
    }, { rootMargin: "320px" }).observe(sentinel);
  }
  var chips = el("chips");
  if (chips) chips.addEventListener("click", function(e){
    var b = e.target.closest(".chip"); if (!b) return;
    kategori = b.getAttribute("data-kat"); renderChips(); renderPopuler(); renderGrid();
  });
  function klikKartu(e){
    var b = e.target.closest(".card, .pcard"); if (!b) return;
    var g = semua.filter(function(x){ return String(x.id) === b.getAttribute("data-id"); })[0];
    if (g) buka(g);
  }
  el("grid").addEventListener("click", klikKartu);
  var pop = el("populer");
  if (pop) pop.addEventListener("click", klikKartu);
  el("denoms").addEventListener("click", function(e){
    var b = e.target.closest(".denom"); if (!b || !produk) return;
    pilih(Number(b.getAttribute("data-i")));
  });
  el("tujuan").addEventListener("input", segarkan);
  el("pTutup").addEventListener("click", function(){ el("panel").classList.remove("on"); });
  el("btnLanjut").addEventListener("click", function(){
    if (!grup || !terpilih) return;
    var slugGrup = grup.slug || slugifyNama(grup.nama || grup.name || grup.id);
    var q = "?slug=" + encodeURIComponent(slugGrup) + "&produk=" + encodeURIComponent(terpilih.kode_produk || terpilih.id || "") + "&tujuan=" + encodeURIComponent(el("tujuan").value.trim());
    var srv = el("server") ? el("server").value.trim() : "";
    if (srv) q += "&server=" + encodeURIComponent(srv);
    window.location.href = "/checkout" + q;
  });

  muat();
})();