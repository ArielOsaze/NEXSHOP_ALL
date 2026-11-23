(function(){
  var grid = document.getElementById("populer");
  fetch("/api/topup/catalog/games?page=1&limit=12")
    .then(function(r){ return r.json(); })
    .then(function(d){
      var items = (d.items || []).filter(function(x){ return (x.product_count === undefined) || Number(x.product_count) > 0; });
      if (!items.length){ grid.innerHTML = '<p style="color:#4A5A63">Katalog belum tersedia.</p>'; return; }
      var totalEl = document.getElementById("jumlahLayanan");
      if (totalEl && d.total) totalEl.textContent = d.total + " layanan aktif";
      grid.innerHTML = items.map(function(g){
        var nama = g.name || g.nama || "Game";
        var logo = g.logo || g.gambar || "/images/nexshop-logo.webp";
        var harga = g.min_price || g.harga_mulai || null;
        return '<a class="card" href="/topup?layanan=' + encodeURIComponent(g.id) + '">'
          + '<img src="' + logo + '" alt="" loading="lazy">'
          + '<b>' + nama + '</b>'
          + '<small>' + (g.category || "Layanan") + '</small>'
          + (harga ? '<small>Mulai Rp ' + Number(harga).toLocaleString("id-ID") + '</small>' : '')
          + '</a>';
      }).join("");
    })
    .catch(function(){
      grid.innerHTML = '<p style="color:#4A5A63">Katalog belum bisa dimuat. <a href="/topup" style="color:#067A93;font-weight:600">Buka halaman Top Up</a>.</p>';
    })
    .finally(function(){ grid.setAttribute("aria-busy","false"); });
})();