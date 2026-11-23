(function(){
  var API = "/api";
  var semua = [], kategori = "", terpilih = null, grup = null, produk = null;

  function rupiah(n){ return "Rp " + (Number(n)||0).toLocaleString("id-ID"); }
  function el(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }

  function renderChips(){
    var jenis = {};
    semua.forEach(function(g){ var j = (g.jenis || g.type || "game"); jenis[j] = (jenis[j]||0)+1; });
    var daftar = [["","Semua ("+semua.length+")"]];
    Object.keys(jenis).forEach(function(j){ daftar.push([j, j.charAt(0).toUpperCase()+j.slice(1)+" ("+jenis[j]+")"]); });
    el("chips").innerHTML = daftar.map(function(d){
      return '<button class="chip" type="button" data-kat="'+esc(d[0])+'" aria-pressed="'+(kategori===d[0])+'">'+esc(d[1])+'</button>';
    }).join("");
  }

  function renderGrid(){
    var q = el("q").value.trim().toLowerCase();
    var data = semua.filter(function(g){
      var okKat = !kategori || (g.jenis||g.type||"game") === kategori;
      var nama = (g.nama || g.name || "").toLowerCase();
      return okKat && (!q || nama.indexOf(q) !== -1);
    });
    el("jumlahGrid").textContent = data.length + " layanan";
    if (!data.length){
      el("grid").innerHTML = '<p style="color:#5B6B7C">Tidak ada layanan yang cocok. Coba kata lain.</p>';
      return;
    }
    el("grid").innerHTML = data.slice(0, 60).map(function(g){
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
    }).join("");
  }

  function muat(){
    el("grid").setAttribute("aria-busy","true");
    fetch(API + "/topup/catalog/operators?page=1&limit=120")
      .then(function(r){ return r.json(); })
      .then(function(d){
        semua = (d.items || d.data || []).map(function(x){
          return Object.assign({}, x, { nama: x.nama || x.name, jenis: x.jenis || x.type });
        });
        renderChips(); renderGrid();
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
        produk = d.items || d.data || [];
        if (!produk.length){ el("denoms").innerHTML = '<p style="color:#5B6B7C">Belum ada nominal untuk layanan ini.</p>'; return; }
        el("denoms").innerHTML = produk.slice(0, 40).map(function(p, i){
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
    el("rTotal").textContent = rupiah(terpilih.harga || terpilih.price || 0);
    segarkan();
  }

  function segarkan(){
    var tujuan = el("tujuan").value.trim();
    el("rTujuan").textContent = tujuan || "—";
    el("btnLanjut").disabled = !(terpilih && tujuan);
  }

  el("q").addEventListener("input", renderGrid);
  el("btnCari").addEventListener("click", renderGrid);
  el("chips").addEventListener("click", function(e){
    var b = e.target.closest(".chip"); if (!b) return;
    kategori = b.getAttribute("data-kat"); renderChips(); renderGrid();
  });
  el("grid").addEventListener("click", function(e){
    var b = e.target.closest(".card"); if (!b) return;
    var g = semua.filter(function(x){ return String(x.id) === b.getAttribute("data-id"); })[0];
    if (g) buka(g);
  });
  el("denoms").addEventListener("click", function(e){
    var b = e.target.closest(".denom"); if (!b || !produk) return;
    pilih(Number(b.getAttribute("data-i")));
  });
  el("tujuan").addEventListener("input", segarkan);
  el("pTutup").addEventListener("click", function(){ el("panel").classList.remove("on"); });
  el("btnLanjut").addEventListener("click", function(){
    if (!grup || !terpilih) return;
    var q = "?layanan=" + encodeURIComponent(grup.id) + "&produk=" + encodeURIComponent(terpilih.kode_produk || terpilih.id || "") + "&tujuan=" + encodeURIComponent(el("tujuan").value.trim());
    window.location.href = "/marketplace" + q;
  });

  muat();
})();