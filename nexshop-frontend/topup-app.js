(function(){
  var API = "/api";
  var semua = [], kategori = "", terpilih = null, grup = null, produk = null;

  function rupiah(n){ return "Rp " + (Number(n)||0).toLocaleString("id-ID"); }
  function el(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }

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
      + (ikon ? '<img src="'+esc(ikon)+'" alt="" loading="lazy">' : '<img alt="" src="/images/nexshop-logo.webp">')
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
    box.innerHTML = populer.map(function(g){
      var nama = g.nama || g.name || "Game";
      var ikon = g.logo || g.gambar || g.image || "";
      var harga = g.harga_mulai || g.min_price || null;
      return '<button class="pcard" type="button" data-id="'+esc(g.id)+'">'
        + (ikon ? '<img src="'+esc(ikon)+'" alt="" loading="lazy">' : '<img src="/images/nexshop-logo.webp" alt="">')
        + '<span><b>'+esc(nama)+'</b><small>'+(harga ? 'Mulai '+rupiah(harga) : 'Lihat nominal')+'</small></span>'
        + '</button>';
    }).join("");
    box.hidden = false;
    if (kepala) kepala.hidden = false;
  }

  function muat(){
    el("grid").setAttribute("aria-busy","true");
    (async function(){
      var kumpul = [], hal = 1, lanjut = true;
      while (lanjut && hal <= 5) {
        var r = await fetch(API + "/topup/catalog/games?page=" + hal + "&limit=60");
        var d = await r.json();
        kumpul = kumpul.concat(d.items || d.data || []);
        lanjut = !!d.has_more; hal++;
      }
      return kumpul;
    })()
      .then(function(items){
        semua = items.filter(function(x){ return (x.product_count === undefined) || Number(x.product_count) > 0; }).map(function(x){
          return Object.assign({}, x, { nama: x.nama || x.name, jenis: "game" });
        });
        renderChips(); renderPopuler(); renderGrid();
      })
      .catch(function(){
        el("grid").innerHTML = '<p style="color:#B42318">Katalog gagal dimuat. Coba muat ulang halaman.</p>';
      })
      .finally(function(){ el("grid").setAttribute("aria-busy","false"); });
  }

  function buka(g){
    grup = g; terpilih = null; produk = null;
    el("panel").classList.add("on");
    el("pNama").textContent = g.nama || g.name || "Layanan";
    el("pKet").textContent = g.kategori || g.category || g.jenis || "";
    el("pIkon").src = g.logo || g.gambar || g.image || g.icon || "/images/nexshop-logo.webp";
    el("rLayanan").textContent = g.nama || g.name || "—";
    el("rProduk").textContent = "—";
    el("rTujuan").textContent = "—";
    el("rTotal").textContent = "Rp 0";
    el("btnLanjut").disabled = true;
    el("denoms").innerHTML = '<p style="color:#5B6B7C">Memuat nominal…</p>';
    el("panel").scrollIntoView({ behavior: "smooth", block: "start" });

    fetch(API + "/topup/catalog/group/" + encodeURIComponent(g.jenis || "game") + "/" + encodeURIComponent(g.id) + "/products")
      .then(function(r){ return r.json(); })
      .then(function(d){
        produk = (d.products || d.items || d.data || []).filter(function(x){ return x.is_active !== false && String(x.status || "").toLowerCase() !== "inactive"; });
        if (!produk.length){ el("denoms").innerHTML = '<p style="color:#5B6B7C">Belum ada nominal untuk layanan ini.</p>'; return; }
        el("denoms").innerHTML = produk.map(function(p, i){
          var nama = p.nama || p.name || p.kode_produk || "Nominal";
          var harga = p.harga || p.price || p.harga_jual || 0;
          return '<button class="denom" type="button" data-i="'+i+'" aria-pressed="false"><b>'+esc(nama)+'</b><strong>'+rupiah(harga)+'</strong></button>';
        }).join("");
      })
      .catch(function(){ el("denoms").innerHTML = '<p style="color:#B42318">Gagal memuat nominal.</p>'; });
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
    var slugGrup = grup.slug || String(grup.id || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    var q = "?slug=" + encodeURIComponent(slugGrup) + "&produk=" + encodeURIComponent(terpilih.kode_produk || terpilih.id || "") + "&tujuan=" + encodeURIComponent(el("tujuan").value.trim());
    var srv = el("server") ? el("server").value.trim() : "";
    if (srv) q += "&server=" + encodeURIComponent(srv);
    window.location.href = "/checkout" + q;
  });

  muat();
})();