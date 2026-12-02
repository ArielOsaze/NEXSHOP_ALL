/* Gambar artikel dari sumber luar bisa 404; ganti dengan bidang netral. */
(function () {
  var cadangan = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#F5F7FB"/><text x="50%" y="50%" font-family="Inter,sans-serif" font-size="18" fill="#526176" text-anchor="middle">NexShop News</text></svg>'
  );
  document.addEventListener("error", function (e) {
    var t = e.target;
    if (t && t.tagName === "IMG" && !t.dataset.nwsImgFallback) {
      t.dataset.nwsImgFallback = "1";
      t.src = cadangan;
    }
  }, true);
})();

/* NexShop News — portal client.
 *
 * TUGAS
 *   Merender seluruh permukaan portal: ticker, paket utama, strip indeks,
 *   sorotan + terpopuler, paginasi, band data, kolom opini, webinar, dan
 *   langganan. Semua data artikel datang dari /api/news/articles.
 *
 * ── KENAPA DIPISAH DARI berita.html ─────────────────────────────────────
 *   Dulu logika ini berupa blok <script> inline 14 KB di dalam HTML. Blok
 *   inline tidak bisa di-cache, dan setiap perubahannya menuntut hash CSP
 *   baru di nginx DAN _headers. Berkas eksternal dilayani `script-src
 *   'self'` yang sudah diizinkan, jadi TIDAK ada hash yang perlu diperbarui.
 *
 * ── ATURAN CSP YANG MENGIKAT SELURUH BERKAS INI ─────────────────────────
 *   CSP produksi memuat `style-src-attr 'none'` dan `script-src-attr 'none'`.
 *   Artinya:
 *     1. JANGAN pernah menulis atribut style pada markup yang dibuat di
 *        sini. Sudah diuji dengan Chrome: atribut itu diblokir, sedangkan
 *        CSSOM (el.style.height = "40%") berjalan normal. Grafik di bawah
 *        memakai CSSOM karena itu — bukan karena selera.
 *     2. JANGAN pernah menulis handler onclick sebagai atribut pada markup.
 *        Versi lama halaman ini memakai cara itu pada tombol "Coba Lagi",
 *        dan tombol itu memang tidak berfungsi di produksi. Di sini semua
 *        aksi memakai addEventListener.
 *   Catatan: jangan tulis contoh atributnya secara harfiah di komentar ini.
 *   regtest/sim19_security_marketplace.js memindai seluruh berkas JS dengan
 *   pola teks, jadi komentar yang memuat contohnya ikut terbaca sebagai
 *   pelanggaran.
 *
 * ── DATA: MANA YANG NYATA, MANA YANG CONTOH ─────────────────────────────
 *   NYATA (dari database):
 *     artikel, kategori, tanggal, gambar, penulis, word_count, view_count,
 *     pencarian server, dan paginasi.
 *   CONTOH (di news-sample-data.js, diberi tanda "contoh" di layar):
 *     indeks pasar, webinar, laporan/riset, kolom opini, langganan.
 *   Backend belum punya tabel untuk yang contoh, jadi menampilkannya tanpa
 *   penanda akan menyesatkan pembaca. Penanda itu hilang sendiri begitu
 *   nilainya diganti.
 *
 * ── KELAS YANG DIJAGA KONTRAK PRODUKSI ──────────────────────────────────
 *   .article-card, .card-title, .page-btn, .page-btn.active,
 *   .page-btn[aria-label='Halaman berikutnya'], #paginationWrap,
 *   #catFilterWrap, #catNavLinks. Lihat catatan lengkap di news-portal.css.
 */

(function () {
    "use strict";

    var API_BASE = (function () {
        var host = window.location.hostname;
        if (host === "nexshop.cloud" || host === "www.nexshop.cloud") return "https://nexshop.cloud/api";
        return "/api";
})();

    var NEWS_API = API_BASE + "/news/articles";
    /* 18, bukan 12. Paket utama memakai 5 artikel teratas (1 hero + 4
       pendamping), jadi grid "Artikel Terbaru" mengambil sisanya. Dengan 12,
       grid hanya menyisakan 7 kartu dan terlihat kosong. Batas keras server
       adalah PUBLIC_PAGE_SIZE * 2 = 24, jadi 18 aman. */
    var PAGE_SIZE = 18;
    var SAMPLE = window.NEXSHOP_NEWS_SAMPLE || {};

    var els = {
        loader: document.getElementById("appLoader"),
        ticker: document.getElementById("nwsTicker"),
        tickerTrack: document.getElementById("nwsTickerTrack"),
        lead: document.getElementById("nwsLead"),
        leadSide: document.getElementById("nwsLeadSide"),
        market: document.getElementById("nwsMarket"),
        marketLabel: document.getElementById("nwsMarketLabel"),
        marketList: document.getElementById("nwsMarketList"),
        popular: document.getElementById("nwsPopular"),
        grid: document.getElementById("articlesGrid"),
        pagination: document.getElementById("paginationWrap"),
        totalCount: document.getElementById("totalCount"),
        report: document.getElementById("nwsReport"),
        opinionSection: document.getElementById("nwsOpinionSection"),
        opinion: document.getElementById("nwsOpinion"),
        webinarSection: document.getElementById("nwsWebinarSection"),
        webinar: document.getElementById("nwsWebinar"),
        subscribe: document.getElementById("nwsSubscribe"),
        catFilter: document.getElementById("catFilterWrap"),
        searchForm: document.getElementById("nwsSearchForm"),
        searchInput: document.getElementById("nwsSearchInput"),
        articlesTitle: document.getElementById("nwsArticlesTitle")
    };

    var state = {
        page: 1,
        category: "",
        search: "",
        totalPages: 1,
        urut: "populer",
        loading: false,
        articles: [],
        categories: []
    };

    /* ─────────────────────────────────────────────────────────────────────
       Bantuan
       ───────────────────────────────────────────────────────────────────── */

    function esc(value) {
        return String(value === null || value === undefined ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    /* Hanya URL http(s) yang dipakai. Gambar dari skema lain (mis. data:
       raksasa atau javascript:) tidak pernah masuk ke atribut src. */
    function safeUrl(value) {
        var raw = String(value || "").trim();
        if (/^https?:\/\//i.test(raw)) return raw;
        /* PENTING: gambar yang disimpan sebagai jalur lokal (mis. hasil
           tangkapan layar situs resmi: "/images/moonton.webp") DULU DITOLAK
           oleh baris ini, sehingga berita yang fotonya jalur lokal selalu
           tampil dengan kotak kosong / ikon surat kabar -- padahal fotonya
           ADA. Dilaporkan pemilik toko: "masih banyak foto yg ga tampil
           dan thumbnail foto berita gada".
           Sekarang jalur lokal yang aman (diawali "/" tapi bukan "//")
           diterima, sama seperti yang sudah dilakukan pada gambar sisipan
           di berita-artikel.html. */
        if (raw.charAt(0) === "/" && raw.charAt(1) !== "/") return raw;
        return "";
    }

    /* Sampul kategori dipakai saat artikel tidak punya foto atau fotonya 404.
       Berkas statis di /images/news-fallback/ dibuat sekali, bukan kotak abu-abu. */
    var FALLBACK_KATEGORI = {
        teknologi: 1, esports: 1, gaming: 1, olahraga: 1, internasional: 1,
        ekonomi: 1, kesehatan: 1, nasional: 1, hiburan: 1
    };

    function fallbackImage(category) {
        var k = String(category || "").toLowerCase().trim();
        return "/images/news-fallback/" + (FALLBACK_KATEGORI[k] ? k : "umum") + ".jpg";
    }

    function imgTag(src, fallback, alt, eager) {
        return '<img src="' + esc(src) + '" data-fallback="' + esc(fallback) + '" alt="'
            + esc(alt || "") + '" loading="' + (eager ? "eager" : "lazy") + '" decoding="async">';
    }

    /* Gambar yang gagal dimuat (404 dari data lama) langsung diganti sampul
       kategori. Listener capture dipasang sekali, bukan atribut onerror
       karena CSP produksi melarang skrip inline. */
    document.addEventListener("error", function (event) {
        var img = event.target;
        if (!img || img.tagName !== "IMG" || !img.getAttribute) return;
        var fb = img.getAttribute("data-fallback");
        if (fb && img.getAttribute("src") !== fb) img.setAttribute("src", fb);
    }, true);

    /* Satu tempat yang menentukan bentuk URL artikel. Dipakai semua kartu,
       supaya tidak ada kartu yang diam-diam memakai .html lagi.
       URL bersih /berita/:slug adalah kontrak produksi
       (regtest/sim17_clean_urls_news_brand.js). */
    function articlePath(slug) {
        if (!slug) return "/berita";
        return `/berita/${encodeURIComponent(slug)}`;
    }

    function relativeDate(value) {
        if (!value) return "";
        var then = new Date(value);
        if (isNaN(then.getTime())) return "";
        var diff = Math.floor((Date.now() - then.getTime()) / 1000);
        if (diff < 60) return "baru saja";
        if (diff < 3600) return Math.floor(diff / 60) + " menit lalu";
        if (diff < 86400) return Math.floor(diff / 3600) + " jam lalu";
        if (diff < 604800) return Math.floor(diff / 86400) + " hari lalu";
        return then.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    }

    function readingTime(wordCount) {
        var words = Number(wordCount) || 0;
        if (words <= 0) return "";
        return Math.max(1, Math.ceil(words / 200)) + " menit baca";
    }

    function initialOf(name) {
        var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return "?";
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    function sampleFlag(isSample) {
        return isSample ? '<span class="nws-sample-flag">contoh</span>' : "";
    }

    function imageOrEmpty(url, alt, className) {
        var src = safeUrl(url);
        if (!src) {
            return '<div class="' + className + " " + className + '--empty" aria-hidden="true">'
                + '<i class="ph-duotone ph-newspaper"></i></div>';
        }
        return '<div class="' + className + '">'
            + '<img src="' + esc(src) + '" alt="' + esc(alt || "") + '" loading="lazy" decoding="async">'
            + "</div>";
    }

    function metaLine(article) {
        var bits = [];
        if (article.published_at) {
            bits.push('<time datetime="' + esc(article.published_at) + '">' + esc(relativeDate(article.published_at)) + "</time>");
        }
        var rt = readingTime(article.word_count);
        if (rt) bits.push("<span>" + esc(rt) + "</span>");
        var views = Number(article.view_count) || 0;
        if (views > 0) bits.push("<span>" + esc(views.toLocaleString("id-ID")) + " kali dibaca</span>");
        if (!bits.length) return "";
        return '<div class="card-meta">'
            + bits.join('<span class="dot" aria-hidden="true"></span>')
            + "</div>";
    }

    /* ─────────────────────────────────────────────────────────────────────
       Kartu artikel
       Tiga bentuk, satu sumber data. Semua memakai articlePath().
       ───────────────────────────────────────────────────────────────────── */

    function renderHero(article) {
        var badge = article.category
            ? '<span class="article-cat-badge">' + esc(article.category) + "</span>"
            : "";
        var heroSrc = safeUrl(article.image_url) || fallbackImage(article.category);
        var media = '<div class="hero-media">'
            + imgTag(heroSrc, fallbackImage(article.category), article.image_alt || article.title, true)
            + badge + "</div>";

        return '<a class="hero-article" href="' + esc(articlePath(article.slug)) + '">'
            + media
            + '<h2 class="hero-title">' + esc(article.title || "") + "</h2>"
            + (article.excerpt ? '<p class="hero-excerpt">' + esc(article.excerpt) + "</p>" : "")
            + '<div class="article-meta-line">'
            + "<span>" + esc(article.author || "NexShop Editorial") + "</span>"
            + '<span class="dot" aria-hidden="true"></span>'
            + "<time datetime=\"" + esc(article.published_at || "") + "\">" + esc(relativeDate(article.published_at)) + "</time>"
            + (readingTime(article.word_count)
                ? '<span class="dot" aria-hidden="true"></span><span>' + esc(readingTime(article.word_count)) + "</span>"
                : "")
            + "</div></a>";
    }

    function renderSideItem(article) {
        var src = safeUrl(article.image_url);
        var fb = fallbackImage(article.category);
        /* Foto yang hilang diganti sampul kategori: kartu tetap punya gambar,
           tidak ada kotak abu-abu atau ikon surat kabar yang terlihat rusak. */
        var media = '<span class="nws-side-item__media">'
            + imgTag(src || fb, fb, "") + '</span>';
        return '<a class="nws-side-item" href="' + esc(articlePath(article.slug)) + '">'
            + media
            + "<span>"
            + '<span class="nws-side-item__title">' + esc(article.title || "") + "</span>"
            + '<span class="nws-side-item__meta">' + esc(relativeDate(article.published_at) || "Baru") + "</span>"
            + "</span></a>";
    }

    /* Kartu grid. Nama kelas `.article-card` dan `.card-title` adalah kontrak
       produksi (regtest/qa_news_pagination_production.js) — jangan diganti. */
    function renderCard(article) {
        var src = safeUrl(article.image_url);
        var fb = fallbackImage(article.category);
        return '<a class="article-card" href="' + esc(articlePath(article.slug)) + '">'
            + '<div class="article-card__media">'
            + imgTag(src || fb, fb, article.image_alt || article.title)
            + '</div>'
            + (article.category
                ? '<span class="article-cat-badge">' + esc(article.category) + "</span>"
                : "")
            + '<h3 class="card-title">' + esc(article.title || "") + "</h3>"
            + (article.excerpt ? '<p class="card-excerpt">' + esc(article.excerpt) + "</p>" : "")
            + metaLine(article)
            + "</a>";
    }

    function renderSkeleton(count) {
        var one = '<div class="nws-skeleton" aria-hidden="true">'
            + '<div class="nws-skeleton__media"></div>'
            + '<div class="nws-skeleton__line"></div>'
            + '<div class="nws-skeleton__line nws-skeleton__line--short"></div>'
            + "</div>";
        var out = "";
        for (var i = 0; i < count; i += 1) out += one;
        return out;
    }

    /* ─────────────────────────────────────────────────────────────────────
       Bagian yang memakai data contoh
       ───────────────────────────────────────────────────────────────────── */

    function renderMarket() {
        var cfg = SAMPLE.market;
        if (!els.market) return;

        // ── Data NYATA dari penyedia, bukan data contoh ──────────────────
        //
        // Pemilik toko: "data dummy ... diganti dengan real data terkini
        // misal ada indeks terkini itu hrs bnr bnr pake real data
        // terupdate". Jadi angka diambil dari /api/news/market-indices,
        // yang meneruskannya dari penyedia resmi (Bank Sentral Eropa,
        // CoinGecko, Yahoo Finance).
        //
        // Kalau pengambilan gagal, bagian ini DISEMBUNYIKAN -- bukan
        // diisi angka contoh. Menampilkan angka pasar karangan jauh lebih
        // buruk daripada tidak menampilkan apa pun.
        if (!cfg || !cfg.enabled) {
            els.market.hidden = true;
        }
        ambilIndeksNyata();
    }

    /* Ambil & tampilkan indeks pasar nyata */
    var indeksSedangDiambil = false;
    function ambilIndeksNyata() {
        if (indeksSedangDiambil) return;
        indeksSedangDiambil = true;
        els.market.hidden = true;

        fetch(NEWS_API.replace(/\/articles$/, "") + "/market-indices", {
            headers: { Accept: "application/json" }
        })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (j) {
                var d = j && j.success ? j.data : null;
                var daftar = (d && d.indeks) || [];
                if (!daftar.length) { els.market.hidden = true; return; }

                els.market.hidden = false;
                els.marketLabel.textContent = "Indeks terkini";
                els.marketList.innerHTML = daftar.map(function (item) {
                    var turun = typeof item.ubah === "number" && item.ubah < 0;
                    var trend = turun ? "is-down" : "is-up";
                    var angka = formatAngka(item.nilai, item.desimal);
                    var tandaUbah = item.ubah === null || item.ubah === undefined ? ""
                        : (turun ? "▼ " : "▲ ") + Math.abs(item.ubah).toFixed(2) + (item.satuanUbah || "%");
                    // Judul memuat nama penyedia + waktu ambil: pembaca bisa
                    // memverifikasi angkanya sendiri.
                    var judul = "Sumber: " + item.penyedia
                        + (item.waktu || item.tanggal ? " · " + waktuIndo(item.waktu || item.tanggal) : "");
                    return '<li class="nws-market__item" title="' + esc(judul) + '">'
                        + '<span class="nws-market__name">' + esc(item.label) + "</span>"
                        + '<span class="nws-market__value">'
                        + '<span class="nws-market__number">' + esc((item.satuan || "") + angka) + "</span>"
                        + (tandaUbah ? '<span class="nws-market__change ' + trend + '">' + esc(tandaUbah) + "</span>" : "")
                        + "</span></li>";
                }).join("");
            })
            .catch(function () { els.market.hidden = true; })
            .then(function () { indeksSedangDiambil = false; });
    }

    /* Angka dengan pemisah ribuan gaya Indonesia */
    function formatAngka(nilai, desimal) {
        if (typeof nilai !== "number" || !isFinite(nilai)) return "-";
        var d = typeof desimal === "number" ? desimal : 2;
        return nilai.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
    }

    /* Waktu dari penyedia, ditulis dalam bahasa Indonesia */
    function waktuIndo(waktu) {
        try {
            var t = new Date(waktu);
            if (isNaN(t.getTime())) return String(waktu);
            return t.toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
        } catch (e) { return String(waktu); }
    }

    function renderReport() {
        var cfg = SAMPLE.report;
        if (!els.report) return;
        if (!cfg || !cfg.enabled) {
            els.report.hidden = true;
            return;
        }
        els.report.hidden = false;

        var bars = cfg.bars || [];
        var values = bars.map(function (b) { return Number(b.value) || 0; });
        var max = Math.max.apply(null, values.concat([1]));

        var barsHtml = bars.map(function (bar) {
            return '<div class="nws-chart__bar">'
                + '<div class="nws-chart__fill" data-value="' + esc(String(Number(bar.value) || 0)) + '"></div>'
                + '<span class="nws-chart__label">' + esc(bar.label) + "</span>"
                + "</div>";
        }).join("");

        var statsHtml = (cfg.stats || []).map(function (stat) {
            return '<li class="nws-stat">'
                + '<span class="nws-stat__value">' + esc(stat.value) + "</span>"
                + '<span class="nws-stat__label">' + esc(stat.label) + "</span>"
                + sampleFlag(cfg.sample)
                + "</li>";
        }).join("");

        els.report.innerHTML = '<div class="nws-shell">'
            + '<div class="nws-report__head">'
            + '<p class="nws-report__kicker">' + esc(cfg.kicker || "Data & riset")
            + (cfg.sample ? " " + sampleFlag(true) : "") + "</p>"
            + '<h2 class="nws-report__title">' + esc(cfg.title || "") + "</h2>"
            + (cfg.body ? '<p class="nws-report__body">' + esc(cfg.body) + "</p>" : "")
            + "</div>"
            + '<div class="nws-report__panel">'
            + "<div>"
            + '<p class="nws-chart__title">' + esc(cfg.chartTitle || "") + "</p>"
            + '<div class="nws-chart__bars">' + barsHtml + "</div>"
            + "</div>"
            + '<ul class="nws-report__stats">' + statsHtml + "</ul>"
            + "</div></div>";

        /* Tinggi batang lewat CSSOM, BUKAN atribut style: CSP produksi
           memuat `style-src-attr 'none'` yang memblokir atribut style. */
        var fills = els.report.querySelectorAll(".nws-chart__fill");
        for (var i = 0; i < fills.length; i += 1) {
            var value = Number(fills[i].getAttribute("data-value")) || 0;
            fills[i].style.height = Math.max(2, Math.round((value / max) * 100)) + "%";
        }
    }

    function renderOpinion() {
        var cfg = SAMPLE.opinion;
        if (!els.opinion) return;
        if (!cfg || !cfg.enabled || !(cfg.items || []).length) {
            if (els.opinionSection) els.opinionSection.hidden = true;
            return;
        }
        if (els.opinionSection) els.opinionSection.hidden = false;
        els.opinion.innerHTML = cfg.items.map(function (item) {
            var photo = safeUrl(item.photo);
            return '<article class="nws-opinion__item">'
                + '<span class="nws-opinion__quote" aria-hidden="true">&ldquo;</span>'
                + '<h3 class="nws-opinion__title">' + esc(item.title) + "</h3>"
                + (item.excerpt ? '<p class="nws-opinion__excerpt">' + esc(item.excerpt) + "</p>" : "")
                + '<div class="nws-opinion__author">'
                + '<span class="nws-opinion__avatar">'
                + (photo ? '<img src="' + esc(photo) + '" alt="" loading="lazy">' : esc(initialOf(item.author)))
                + "</span><span>"
                + '<span class="nws-opinion__name">' + esc(item.author) + "</span>"
                + '<span class="nws-opinion__role">' + esc(item.role) + "</span>"
                + "</span></div></article>";
        }).join("");
    }

    function renderWebinar() {
        var cfg = SAMPLE.webinar;
        if (!els.webinar) return;
        if (!cfg || !cfg.enabled) {
            if (els.webinarSection) els.webinarSection.hidden = true;
            return;
        }
        if (els.webinarSection) els.webinarSection.hidden = false;
        els.webinar.innerHTML = '<div class="nws-shell"><div class="nws-webinar">'
            + "<div>"
            + '<span class="nws-webinar__badge">'
            + '<i class="ph-duotone fa-calendar" aria-hidden="true"></i>' + esc(cfg.badge || "Webinar")
            + (cfg.sample ? " &middot; " + sampleFlag(true) : "")
            + "</span>"
            + '<h2 class="nws-webinar__title">' + esc(cfg.title || "") + "</h2>"
            + (cfg.body ? '<p class="nws-webinar__body">' + esc(cfg.body) + "</p>" : "")
            + (cfg.dateLabel
                ? '<span class="nws-webinar__date"><i class="ph-duotone ph-clock" aria-hidden="true"></i>'
                    + esc(cfg.dateLabel) + "</span>"
                : "")
            + "</div>"
            + '<a class="nws-webinar__cta" href="' + esc(safeUrl(cfg.ctaUrl) || "#") + '">'
            + esc(cfg.ctaLabel || "Daftar") + ' <i class="ph-duotone ph-arrow-right" aria-hidden="true"></i></a>'
            + "</div></div>";
    }

    /* ─────────────────────────────────────────────────────────────────────
       Langganan notifikasi berita

       ARAHAN PEMILIK TOKO (verbatim):
         "sama tambahkan fitur langganan biar jdi kalo ada berita baru
          nexshop kirim notif"
         "notif berita dr atas gitu langsung dr web apa bisa"
         "jd notif di hp masuk dr web"

       DUA JALAN LANGGANAN
         1. Tombol "Aktifkan notifikasi" (utama) — Web Push. Sekali tekan,
            peramban minta izin, lalu notifikasi sistem muncul di HP tiap
            ada berita baru. Tanpa isi data apa pun.
         2. Formulir WhatsApp (cadangan) — untuk peramban yang belum
            mendukung notifikasi web (mis. iPhone lama). Cukup nama + nomor.
       ───────────────────────────────────────────────────────────────────── */

    var SW_BERITA = "/news-sw.js";

    function perambanDukungPush() {
        return ("serviceWorker" in navigator) && ("PushManager" in window) && ("Notification" in window);
    }

    /* Ubah kunci publik VAPID (base64url) jadi byte yang diminta peramban. */
    function urlBase64KeUint8(base64) {
        var padding = new Array((4 - (base64.length % 4)) % 4 + 1).join("=");
        var b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
        var mentah = window.atob(b64);
        var keluaran = new Uint8Array(mentah.length);
        for (var i = 0; i < mentah.length; i++) keluaran[i] = mentah.charCodeAt(i);
        return keluaran;
    }

    function setStatusPush(el, teks, nada) {
        if (!el) return;
        el.textContent = teks;
        if (nada) el.setAttribute("data-nada", nada);
        else el.removeAttribute("data-nada");
    }

    function ambilKunciVapid() {
        return fetch(API_BASE + "/news/push-config", { headers: { Accept: "application/json" } })
            .then(function (r) { return r.json(); })
            .then(function (j) { return j && j.enabled ? j.publicKey : null; })
            .catch(function () { return null; });
    }

    function pasangTombolMati(btn, status) {
        btn.disabled = false;
        btn.classList.add("nws-push__btn--mati");
        btn.setAttribute("data-aksi", "matikan");
        btn.innerHTML = '<i class="ph-duotone ph-bell-slash" aria-hidden="true"></i> Matikan notifikasi';
        setStatusPush(status, "Notifikasi aktif di perangkat ini. Kamu akan diberi tahu setiap ada berita baru.", "ok");
    }

    function pasangTombolAktif(btn, status) {
        btn.disabled = false;
        btn.classList.remove("nws-push__btn--mati");
        btn.setAttribute("data-aksi", "aktifkan");
        btn.innerHTML = '<i class="ph-duotone ph-bell" aria-hidden="true"></i> Aktifkan notifikasi';
        setStatusPush(status, "", null);
    }

    function aktifkanPush(btn, status, formEl) {
        btn.disabled = true;
        setStatusPush(status, "Meminta izin notifikasi…", null);

        // Permintaan izin HARUS dari sentuhan pengguna, jadi ini langkah pertama.
        Notification.requestPermission()
            .then(function (izin) {
                if (izin !== "granted") {
                    btn.disabled = false;
                    setStatusPush(status, izin === "denied"
                        ? "Notifikasi diblokir untuk situs ini. Buka pengaturan situs di peramban, izinkan notifikasi, lalu coba lagi."
                        : "Izin notifikasi belum diberikan.", "galat");
                    return null;
                }
                setStatusPush(status, "Menyiapkan notifikasi…", null);
                return Promise.all([navigator.serviceWorker.register(SW_BERITA), ambilKunciVapid()]);
            })
            .then(function (hasil) {
                if (!hasil) return null;
                var kunci = hasil[1];
                if (!kunci) throw new Error("kunci notifikasi belum diatur di server");
                return navigator.serviceWorker.ready.then(function (reg) {
                    return reg.pushManager.getSubscription().then(function (ada) {
                        if (ada) return ada;
                        return reg.pushManager.subscribe({
                            userVisibleOnly: true,
                            applicationServerKey: urlBase64KeUint8(kunci)
                        });
                    });
                });
            })
            .then(function (sub) {
                if (!sub) return null;
                var namaIsi = formEl ? formEl.querySelector('input[name="name"]') : null;
                return fetch(API_BASE + "/news/push-subscribe", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        subscription: sub.toJSON(),
                        name: (namaIsi && namaIsi.value) || ""
                    })
                }).then(function (r) {
                    if (!r.ok) throw new Error("server menolak langganan");
                    return sub;
                });
            })
            .then(function (sub) {
                if (!sub) return;
                pasangTombolMati(btn, status);
            })
            .catch(function (err) {
                btn.disabled = false;
                setStatusPush(status, "Gagal mengaktifkan notifikasi: "
                    + (err && err.message ? err.message : "coba lagi sebentar lagi."), "galat");
            });
    }

    function matikanPush(btn, status) {
        btn.disabled = true;
        setStatusPush(status, "Mematikan notifikasi…", null);
        navigator.serviceWorker.getRegistration()
            .then(function (reg) {
                if (!reg) return null;
                return reg.pushManager.getSubscription().then(function (sub) {
                    if (!sub) return null;
                    var endpoint = sub.endpoint;
                    return sub.unsubscribe().then(function () {
                        return fetch(API_BASE + "/news/push-unsubscribe", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ endpoint: endpoint })
                        }).catch(function () {});
                    });
                });
            })
            .then(function () {
                pasangTombolAktif(btn, status);
                setStatusPush(status, "Notifikasi dimatikan di perangkat ini.", null);
            })
            .catch(function () {
                btn.disabled = false;
                setStatusPush(status, "Gagal mematikan notifikasi. Coba lagi.", "galat");
            });
    }

    function periksaStatusPush(btn, status) {
        if (!perambanDukungPush()) {
            btn.disabled = true;
            setStatusPush(status, "Peramban ini belum mendukung notifikasi web. Pakai formulir WhatsApp di bawah — hasilnya sama.", null);
            return;
        }
        if (Notification.permission === "denied") {
            setStatusPush(status, "Notifikasi diblokir untuk situs ini. Buka pengaturan situs di peramban lalu izinkan notifikasi.", "galat");
            return;
        }
        navigator.serviceWorker.getRegistration()
            .then(function (reg) {
                if (!reg) return null;
                return reg.pushManager.getSubscription();
            })
            .then(function (sub) {
                if (sub) pasangTombolMati(btn, status);
            })
            .catch(function () {});
    }

    /* ─────────────────────────────────────────────────────────────────────
       Slot iklan

       ARAHAN PEMILIK TOKO (verbatim):
         "tambahkan siapa tau ada pihak yg mau isi iklan"

       Tiga slot: header (banner lebar), sidebar (kotak di rel Terpopuler),
       footer (banner lebar). Isinya diambil dari /api/news/ads?slot=...
       Setiap iklan diberi label kecil "Iklan" — praktik baku portal berita.
       Kalau belum ada pemasang, slot menampilkan ajakan ke /pasang-iklan
       supaya pihak yang tertarik bisa langsung menawarkan diri.
       ───────────────────────────────────────────────────────────────────── */

    var SLOT_IKLAN = [
        { slot: "header", id: "nwsAdHeader" },
        { slot: "sidebar", id: "nwsAdSidebar" },
        { slot: "footer", id: "nwsAdFooter" }
    ];

    function ajakanIklan(slot) {
        var pesan = slot === "sidebar"
            ? "Jangkau ribuan pembaca NexShop News setiap hari."
            : "Tampilkan usaha kamu di portal berita NexShop News.";
        return '<a class="nws-ad__rumah" href="/pasang-iklan">'
            + '<span class="nws-ad__rumah-judul">Pasang iklan di sini</span>'
            + '<span class="nws-ad__rumah-teks">' + esc(pesan) + "</span>"
            + "</a>";
    }

    function renderSlotIklan(cfg) {
        var wadah = document.getElementById(cfg.id);
        if (!wadah) return;

        fetch(API_BASE + "/news/ads?slot=" + encodeURIComponent(cfg.slot), { headers: { Accept: "application/json" } })
            .then(function (r) {
                if (!r.ok) throw new Error("HTTP " + r.status);
                return r.json();
            })
            .then(function (j) {
                var daftar = (j && j.data) || [];
                wadah.hidden = false;
                if (!daftar.length) {
                    wadah.innerHTML = '<span class="nws-ad__label">Iklan</span>' + ajakanIklan(cfg.slot);
                    return;
                }
                wadah.innerHTML = daftar.map(function (x) {
                    var isi = x.gambar_url
                        ? '<img class="nws-ad__img" src="' + esc(x.gambar_url) + '" alt="'
                          + esc(x.judul || x.pemasang || "Iklan") + '" loading="lazy">'
                        : '<span class="nws-ad__teks">' + esc(x.judul || x.teks || x.pemasang || "Iklan") + "</span>";
                    return '<span class="nws-ad__label">Iklan</span>'
                        + '<a class="nws-ad__link" href="' + esc(x.link) + '" target="_blank" rel="noopener nofollow sponsored">'
                        + isi
                        + "</a>"
                        + (x.pemasang ? '<span class="nws-ad__by">' + esc(x.pemasang) + "</span>" : "");
                }).join("");
            })
            .catch(function () {
                // Gagal memuat iklan tidak boleh menyisakan slot kosong —
                // tampilkan ajakan supaya ruang tetap berguna.
                wadah.hidden = false;
                wadah.innerHTML = '<span class="nws-ad__label">Iklan</span>' + ajakanIklan(cfg.slot);
            });
    }

    function renderIklan() {
        SLOT_IKLAN.forEach(renderSlotIklan);
    }

function renderSubscribe() {
        var cfg = SAMPLE.subscribe;
        if (!els.subscribe) return;
        if (!cfg || !cfg.enabled) {
            els.subscribe.hidden = true;
            return;
        }
        els.subscribe.hidden = false;

        var endpoint = cfg.endpoint || (API_BASE + "/news/subscribe");

        // Tombol notifikasi (Web Push) — jalan utama.
        var blokPush = '<div class="nws-push">'
            + '<div class="nws-push__head"><i class="ph-duotone ph-bell" aria-hidden="true"></i> Notifikasi langsung di HP</div>'
            + '<p class="nws-push__hint">' + esc(cfg.pushHint || "Sekali tekan, notifikasi muncul di layar HP kamu setiap ada berita baru — langsung dari web, tanpa aplikasi.") + "</p>"
            + '<button type="button" class="nws-push__btn" id="nwsPushBtn" data-aksi="aktifkan">'
            + '<i class="ph-duotone ph-bell" aria-hidden="true"></i> Aktifkan notifikasi</button>'
            + '<p class="nws-push__status" id="nwsPushStatus" role="status"></p>'
            + "</div>";

        // Formulir WhatsApp — cadangan.
        var form = '<div class="nws-form__divider">atau lewat WhatsApp</div>'
            + '<label class="nws-form__label">Nama'
            + '<input type="text" name="name" autocomplete="name" required></label>'
            + '<label class="nws-form__label">Nomor WhatsApp'
            + '<input type="tel" name="phone" inputmode="tel" autocomplete="tel" placeholder="08xxxxxxxxxx" required></label>'
            + '<label class="nws-form__label">Email (opsional)'
            + '<input type="email" name="email" autocomplete="email"></label>'
            + '<button type="submit" class="nws-form__submit">' + esc(cfg.ctaLabel || "Langganan lewat WhatsApp") + "</button>"
            + '<p class="nws-form__status" role="status" hidden></p>';
        if (cfg.note) form += '<p class="nws-form__note">' + esc(cfg.note) + "</p>";

        els.subscribe.innerHTML = '<div class="nws-shell"><div class="nws-subscribe">'
            + "<div>"
            + (cfg.badge ? '<span class="nws-subscribe__badge">' + esc(cfg.badge) + "</span>" : "")
            + '<h2 class="nws-subscribe__title">' + esc(cfg.title || "") + "</h2>"
            + (cfg.body ? '<p class="nws-subscribe__body">' + esc(cfg.body) + "</p>" : "")
            + "</div>"
            + "<div>"
            + blokPush
            + '<form class="nws-form" id="nwsSubscribeForm" novalidate>' + form + "</form>"
            + "</div>"
            + "</div></div>";

        var formEl = document.getElementById("nwsSubscribeForm");
        var btnPush = document.getElementById("nwsPushBtn");
        var statusPush = document.getElementById("nwsPushStatus");

        if (btnPush && statusPush) {
            periksaStatusPush(btnPush, statusPush);
            btnPush.addEventListener("click", function () {
                if (btnPush.getAttribute("data-aksi") === "matikan") matikanPush(btnPush, statusPush);
                else aktifkanPush(btnPush, statusPush, formEl);
            });
        }

        if (!formEl) return;
        formEl.addEventListener("submit", function (event) {
            event.preventDefault();
            var status = formEl.querySelector(".nws-form__status");
            if (!status) return;
            status.hidden = false;

            var payload = {
                name: (formEl.querySelector('input[name="name"]') || {}).value || "",
                phone: (formEl.querySelector('input[name="phone"]') || {}).value || "",
                email: (formEl.querySelector('input[name="email"]') || {}).value || ""
            };

            if (String(payload.name).trim().length < 2) {
                status.textContent = "Isi nama dulu ya (minimal 2 huruf).";
                return;
            }
            if (String(payload.phone).trim().length < 9) {
                status.textContent = "Isi nomor WhatsApp yang benar, contoh 081234567890.";
                return;
            }

            status.textContent = "Mengirim…";
            fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            }).then(function (response) {
                return response.json().then(function (j) { return { ok: response.ok, pesan: j && j.message }; })
                    .catch(function () { return { ok: response.ok, pesan: null }; });
            }).then(function (hasil) {
                status.textContent = hasil.ok
                    ? (hasil.pesan || "Terdaftar. Notifikasi berita baru akan dikirim ke WhatsApp kamu.")
                    : (hasil.pesan || "Gagal mendaftar. Coba lagi sebentar lagi.");
            }).catch(function () {
                status.textContent = "Gagal mendaftar. Periksa koneksi lalu coba lagi.";
            });
        });
    }

    /* Mengisi pilihan kategori pada form langganan TANPA menggambar ulang
       formnya. Menggambar ulang akan menghapus apa yang sudah diketik
       pengunjung, dan itu terjadi setiap kali daftar kategori ditemukan. */
    function fillSubscribeCategories(categories) {
        var select = document.querySelector("#nwsSubscribeForm select[name='category']");
        if (!select || select.options.length > 1) return;
        categories.forEach(function (name) {
            var option = document.createElement("option");
            option.value = name;
            option.textContent = name;
            select.appendChild(option);
        });
    }

    /* ─────────────────────────────────────────────────────────────────────
       Daftar kategori
       ───────────────────────────────────────────────────────────────────── */

    /* Ambil SEMUA kategori yang ada dari server.
       Sebelumnya menu kategori hanya diturunkan dari artikel di halaman yang
       sedang tampil, sehingga menu cuma berisi 1-2 kategori padahal portal
       punya 9. Portal berita sungguhan selalu memperlihatkan semua bagiannya. */
    function ambilKategori() {
        return fetch(API_BASE + "/news/categories", { headers: { Accept: "application/json" } })
            .then(function (r) {
                if (!r.ok) throw new Error("HTTP " + r.status);
                return r.json();
            })
            .then(function (json) {
                return ((json && json.data) || [])
                    .map(function (x) { return x && x.category; })
                    .filter(Boolean);
            });
    }

    /* Cadangan kalau endpoint kategori gagal: turunkan dari artikel yang
       sedang tampil supaya menu tidak kosong sama sekali. */
    function isiKategoriDariArtikel(articles) {
        var seen = [];
        (articles || []).forEach(function (article) {
            if (article.category && seen.indexOf(article.category) === -1) {
                seen.push(article.category);
            }
        });
        if (seen.length) {
            state.categories = seen;
            renderCategoryFilter(seen);
            fillSubscribeCategories(seen);
        }
    }

    /* ─────────────────────────────────────────────────────────────────────
       Ticker
       ───────────────────────────────────────────────────────────────────── */

    function renderTicker(articles) {
        var cfg = SAMPLE.ticker;
        if (!els.ticker) return;
        if (!cfg || !cfg.enabled) {
            els.ticker.hidden = true;
            return;
        }

        /* Kalau judul diisi manual, pakai itu. Kalau tidak, pakai artikel
           terbaru dari database — ticker tetap berisi berita sungguhan. */
        var items = cfg.headline
            ? [{ title: cfg.headline, url: cfg.url || "#" }]
            : articles.slice(0, 5).map(function (article) {
                return { title: article.title, url: articlePath(article.slug) };
            });

        if (!items.length) {
            els.ticker.hidden = true;
            return;
        }

        els.ticker.hidden = false;
        els.tickerTrack.innerHTML = items.map(function (item, index) {
            var link = '<a class="nws-ticker__item" href="' + esc(item.url) + '">' + esc(item.title) + "</a>";
            return index === 0
                ? link
                : '<span class="nws-ticker__sep" aria-hidden="true">&bull;</span>' + link;
        }).join("");
    }

    /* ─────────────────────────────────────────────────────────────────────
       Paket utama
       ───────────────────────────────────────────────────────────────────── */

    /* Memilih berita utama: utamakan yang disematkan, lalu yang ditandai
       unggulan, lalu yang terbaru. Urutan ini sama dengan urutan dari API.
       Mengembalikan daftar artikel yang sudah dipakai paket utama, supaya
       grid di bawahnya tidak menampilkan berita yang sama dua kali. */
    function pickLead(articles) {
        var lead = null;
        for (var i = 0; i < articles.length; i += 1) {
            if (articles[i].is_pinned) { lead = articles[i]; break; }
        }
        if (!lead) {
            for (var j = 0; j < articles.length; j += 1) {
                if (articles[j].is_featured) { lead = articles[j]; break; }
            }
        }
        return lead || articles[0];
    }

    /* Paket utama adalah perlakuan "halaman depan": satu berita besar dengan
       pendamping. Ia hanya masuk akal di tampilan muka.

       Saat pembaca memfilter kategori, mencari, atau membuka halaman 2+, yang
       ia mau adalah DAFTAR hasil — bukan satu berita yang diperbesar. Kalau
       paket utama tetap dipakai di situ, seluruh hasil filter tersedot ke
       paket utama dan kolom daftar jadi kosong: pembaca melihat 3 artikel
       dilaporkan di penghitung tapi tidak ada satu pun kartu di daftar.
       Karena itu paket utama dimatikan begitu ada filter, pencarian, atau
       halaman > 1. */
    function isFrontPage() {
        return state.page === 1 && !state.category && !state.search;
    }

    function renderLead(articles) {
        if (!els.lead) return [];

        if (!isFrontPage()) {
            els.lead.innerHTML = "";
            els.leadSide.innerHTML = "";
            var leadSection = els.lead.closest(".nws-lead");
            if (leadSection) leadSection.hidden = true;
            return [];
        }

        var leadSectionEl = els.lead.closest(".nws-lead");
        if (leadSectionEl) leadSectionEl.hidden = false;

        if (!articles.length) {
            els.lead.innerHTML = emptyBlock(
                "ph-duotone ph-newspaper",
                "Belum ada artikel",
                "Redaksi belum menerbitkan tulisan."
            );
            els.leadSide.innerHTML = "";
            return [];
        }

        var lead = pickLead(articles);
        els.lead.innerHTML = renderHero(lead);

        var rest = articles.filter(function (article) { return article !== lead; }).slice(0, 4);
        els.leadSide.innerHTML = rest.length
            ? '<h2 class="nws-side__head">Terkini lainnya</h2>' + rest.map(renderSideItem).join("")
            : "";

        return [lead].concat(rest);
    }

    function renderPopular(articles) {
        if (!els.popular) return;

        /* Dua urutan seperti portal berita besar (Kompas/Tempo):
           "Populer" = jumlah dibaca, "Terbaru" = waktu terbit.
           Kalau semua view_count masih 0, peringkat populer tidak bermakna,
           jadi memakai urutan terbaru -- lebih jujur. */
        var urutBaru = state.urut === "baru";
        var daftar = urutBaru
            ? articles.slice().sort(function (a, b) {
                return new Date(b.published_at || 0) - new Date(a.published_at || 0);
            })
            : articles.slice().sort(function (a, b) {
                return (Number(b.view_count) || 0) - (Number(a.view_count) || 0);
            });

        var hasViews = daftar.some(function (a) { return (Number(a.view_count) || 0) > 0; });
        if (!urutBaru && !hasViews) daftar = articles.slice();

        daftar = daftar.slice(0, 5);

        if (!daftar.length) {
            els.popular.innerHTML = "";
            return;
        }

        els.popular.innerHTML = daftar.map(function (article, index) {
            var label = urutBaru || !hasViews
                ? relativeDate(article.published_at)
                : (Number(article.view_count) || 0).toLocaleString("id-ID") + " kali dibaca";
            return '<li class="nws-popular__item">'
                + '<span class="nws-popular__rank">' + String(index + 1).padStart(2, "0") + "</span>"
                + "<span>"
                + '<a class="nws-popular__title" href="' + esc(articlePath(article.slug)) + '">'
                + esc(article.title || "") + "</a>"
                + '<span class="nws-popular__meta">' + esc(label) + "</span>"
                + "</span></li>";
        }).join("");
    }

    function emptyBlock(icon, title, message) {
        return '<div class="state-block" role="status">'
            + '<div class="state-icon"><i class="' + esc(icon) + '" aria-hidden="true"></i></div>'
            + "<h4>" + esc(title) + "</h4>"
            + "<p>" + esc(message) + "</p>"
            + "</div>";
    }

    /* ─────────────────────────────────────────────────────────────────────
       Paginasi
       Kontrak produksi: `.page-btn`, `.page-btn.active`,
       `.page-btn[aria-label='Halaman berikutnya']`, tanpa onclick.
       ───────────────────────────────────────────────────────────────────── */

    function renderPagination(meta) {
        if (!els.pagination) return;
        var totalPages = Number(meta.total_pages) || 1;
        if (totalPages <= 1) {
            els.pagination.innerHTML = "";
            return;
        }

        var page = Number(meta.page) || 1;
        var html = '<button class="page-btn" data-news-page="' + (page - 1) + '"'
            + (page <= 1 ? " disabled" : "")
            + ' aria-label="Halaman sebelumnya">'
            + '<i class="ph-duotone ph-caret-left" aria-hidden="true"></i></button>';

        for (var i = 1; i <= totalPages; i += 1) {
            var near = Math.abs(i - page) <= 1;
            if (i === 1 || i === totalPages || near) {
                html += '<button class="page-btn' + (i === page ? " active" : "") + '"'
                    + ' data-news-page="' + i + '" aria-label="Halaman ' + i + '"'
                    + (i === page ? ' aria-current="page"' : "") + ">" + i + "</button>";
            } else if (Math.abs(i - page) === 2) {
                html += '<span class="nws-page-gap" aria-hidden="true">&hellip;</span>';
            }
        }

        html += '<button class="page-btn" data-news-page="' + (page + 1) + '"'
            + (page >= totalPages ? " disabled" : "")
            + ' aria-label="Halaman berikutnya">'
            + '<i class="ph-duotone ph-caret-right" aria-hidden="true"></i></button>';

        els.pagination.innerHTML = html;
    }

    /* ─────────────────────────────────────────────────────────────────────
       PILIHAN EDITOR

       Portal berita besar punya satu jalur "dikurasi redaksi" di samping
       daftar terbaru. Di sini sumbernya bendera `is_featured` yang memang
       diisi redaksi saat menyimpan berita -- bukan pilihan otomatis.
       ───────────────────────────────────────────────────────────────────── */
    function renderPilihanEditor() {
        var wadah = document.getElementById("nwsEditorSection");
        var list = document.getElementById("nwsEditorList");
        if (!wadah || !list) return;

        fetch(API_BASE + "/news/articles?featured=true&limit=3", { headers: { Accept: "application/json" } })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (j) {
                var daftar = (j && j.data) || [];
                if (!daftar.length) { wadah.hidden = true; return; }
                wadah.hidden = false;
                list.innerHTML = daftar.map(function (a) {
                    var fb = fallbackImage(a.category);
                    var img = '<img class="nws-editor__img" src="' + esc(safeUrl(a.image_url) || fb)
                        + '" data-fallback="' + esc(fb) + '" alt="' + esc(a.image_alt || a.title)
                        + '" loading="lazy" decoding="async">';
                    return '<a class="nws-editor__kartu" href="' + esc(articlePath(a.slug)) + '">'
                        + img
                        + '<span class="nws-editor__kategori">' + esc(a.category || "") + "</span>"
                        + '<span class="nws-editor__judul">' + esc(a.title || "") + "</span>"
                        + "</a>";
                }).join("");
            })
            .catch(function () {});
    }

    /* ─────────────────────────────────────────────────────────────────────
       TOPIK HANGAT

       Chip diambil dari kolom `tags` berita yang sedang dimuat, dihitung
       kemunculannya, lalu diurutkan. Tidak ada daftar topik karangan: kalau
       redaksi tidak memberi tag, bagian ini tidak tampil.
       ───────────────────────────────────────────────────────────────────── */
    function renderTopik(articles) {
        var wadah = document.getElementById("nwsTopikSection");
        var list = document.getElementById("nwsTopikList");
        if (!wadah || !list) return;

        var hitung = {};
        (articles || []).forEach(function (a) {
            (Array.isArray(a.tags) ? a.tags : []).concat(Array.isArray(a.keywords) ? a.keywords : []).forEach(function (t) {
                var nama = String(t || "").trim();
                if (!nama || nama.length > 32) return;
                hitung[nama] = (hitung[nama] || 0) + 1;
            });
        });

        var topik = Object.keys(hitung)
            .map(function (nama) { return { nama: nama, jumlah: hitung[nama], jenis: "tag" }; })
            .sort(function (a, b) { return b.jumlah - a.jumlah || a.nama.localeCompare(b.nama); })
            .slice(0, 8);

        /* Tag sering masih kosong di berita hasil impor. Daripada bagian ini
           kosong, lengkapi dari KATEGORI yang benar-benar ada di daftar --
           tetap data nyata, bukan topik karangan. */
        if (topik.length < 5) {
            var kategori = {};
            (articles || []).forEach(function (a) {
                var k = String(a.category || "").trim();
                if (k) kategori[k] = (kategori[k] || 0) + 1;
            });
            Object.keys(kategori).forEach(function (k) {
                if (topik.length >= 8) return;
                if (topik.some(function (t) { return t.nama === k; })) return;
                topik.push({ nama: k, jumlah: kategori[k], jenis: "kategori" });
            });
        }

        if (!topik.length) { wadah.hidden = true; list.innerHTML = ""; return; }

        wadah.hidden = false;
        list.innerHTML = topik.map(function (t) {
            var awalan = t.jenis === "tag" ? "#" : "";
            return '<a class="nws-topik__chip" href="/berita?q=' + encodeURIComponent(t.nama) + '"'
                + ' data-topik="' + esc(t.nama) + '" data-jenis="' + t.jenis + '">' + awalan + esc(t.nama)
                + ' <span class="nws-topik__jumlah">' + t.jumlah + "</span></a>";
        }).join("");
    }

    if (document.getElementById("nwsTopikList")) {
        document.getElementById("nwsTopikList").addEventListener("click", function (event) {
            var chip = event.target.closest("[data-topik]");
            if (!chip) return;
            event.preventDefault();
            var topik = chip.getAttribute("data-topik") || "";
            var jenis = chip.getAttribute("data-jenis") || "tag";

            /* Kategori = saring daftar; tag = cari kata. Dua jalur berbeda,
               jangan dicampur (kalau tidak, "Teknologi" jadi pencarian teks). */
            if (jenis === "kategori") {
                state.category = topik;
                state.search = "";
                if (els.searchInput) els.searchInput.value = "";
            } else {
                state.search = topik;
                state.category = "";
                if (els.searchInput) els.searchInput.value = topik;
            }

            var tombol = els.catFilter ? els.catFilter.querySelectorAll("button[data-cat]") : [];
            for (var i = 0; i < tombol.length; i += 1) {
                var nilai = tombol[i].getAttribute("data-cat") || "";
                var aktif = nilai === state.category;
                tombol[i].classList.toggle("active", aktif);
                tombol[i].setAttribute("aria-pressed", aktif ? "true" : "false");
            }
            load(1);
            window.scrollTo({ top: 0, behavior: "smooth" });
        });
    }

    function renderGrid(articles) {
        if (!els.grid) return;
        if (!articles.length) {
            els.grid.innerHTML = emptyBlock(
                "ph-duotone ph-magnifying-glass",
                state.search ? "Tidak ada hasil" : "Belum ada artikel",
                state.search
                    ? 'Tidak ada artikel yang cocok dengan "' + state.search + '". Coba kata kunci lain.'
                    : "Redaksi belum menerbitkan tulisan di kategori ini."
            );
            return;
        }
        els.grid.innerHTML = articles.map(renderCard).join("");
        renderTopik(articles);
        pantauGambar();
        sisipIklanDalamDaftar();
    }

    /* ─────────────────────────────────────────────────────────────────────
       Iklan di tengah daftar berita ("dalam-daftar")

       Portal berita sungguhan menaruh satu iklan di antara kartu berita,
       bukan hanya di atas dan di bawah halaman. Alasannya: pembaca yang
       menggulir daftar melewati belasan kartu, jadi iklan di tengah daftar
       benar-benar terlihat -- sementara banner yang selalu di posisi sama
       lama-lama tidak dibaca.

       Aturannya:
         - disisipkan setelah kartu ke-3, bukan di baris pertama
         - satu iklan saja per halaman daftar
         - tetap berlabel "Iklan" dan bertaut rel="noopener nofollow sponsored"
         - kalau belum ada pemasang, TIDAK dipaksakan tampil ajakan di sini
           (daftar berita jangan dipenuhi kotak ajakan; ajakan sudah ada di
           slot atas dan samping)
       ───────────────────────────────────────────────────────────────────── */
    var POSISI_IKLAN_DAFTAR = 3;
    var iklanDaftarSudahDimuat = false;

    function sisipIklanDalamDaftar() {
        if (!els.grid || iklanDaftarSudahDimuat) return;
        var kartu = els.grid.children;
        if (kartu.length <= POSISI_IKLAN_DAFTAR) return;

        fetch(API_BASE + "/news/ads?slot=dalam-daftar", { headers: { Accept: "application/json" } })
            .then(function (r) { return r.json(); })
            .then(function (j) {
                var daftar = (j && j.data) || [];
                if (!daftar.length) return;
                var x = daftar[0];
                var isi = x.gambar_url
                    ? '<img class="nws-ad__img" src="' + esc(x.gambar_url) + '" alt="'
                      + esc(x.judul || x.pemasang || "Iklan") + '" loading="lazy">'
                    : '<span class="nws-ad__teks">' + esc(x.judul || x.teks || x.pemasang || "Iklan") + "</span>";
                var blok = document.createElement("div");
                blok.className = "nws-ad nws-ad--dalam-daftar";
                blok.innerHTML = '<span class="nws-ad__label">Iklan</span>'
                    + '<a class="nws-ad__link" href="' + esc(x.link) + '" target="_blank" rel="noopener nofollow sponsored">'
                    + isi + "</a>"
                    + (x.pemasang ? '<span class="nws-ad__by">' + esc(x.pemasang) + "</span>" : "");
                var acuan = els.grid.children[POSISI_IKLAN_DAFTAR - 1];
                if (acuan && acuan.parentNode) {
                    acuan.parentNode.insertBefore(blok, acuan.nextSibling);
                    iklanDaftarSudahDimuat = true;
                }
            })
            .catch(function () { /* iklan gagal dimuat: daftar tetap utuh */ });
    }

    /* Kalau seluruh artikel halaman ini sudah tampil di paket utama, kolom
       grid tidak punya isi. Daripada menyisakan judul bagian dengan ruang
       kosong di bawahnya, judul dan gridnya disembunyikan dan rel
       terpopuler mengambil lebar penuh. */
    function setGridVisibility(hasItems) {
        var head = els.grid ? els.grid.previousElementSibling : null;
        var spotlight = document.querySelector(".nws-spotlight");
        if (head) head.hidden = !hasItems;
        if (els.grid) els.grid.hidden = !hasItems;
        if (spotlight) spotlight.classList.toggle("nws-spotlight--rail-only", !hasItems);
    }

    /* ─────────────────────────────────────────────────────────────────────
       Filter kategori
       #catFilterWrap adalah kontrak produksi (sim16).
       ───────────────────────────────────────────────────────────────────── */

    function renderCategoryFilter(categories) {
        if (!els.catFilter) return;
        var items = [{ label: "Semua", value: "" }].concat(
            categories.map(function (name) { return { label: name, value: name }; })
        );
        els.catFilter.innerHTML = items.map(function (item) {
            var active = state.category === item.value;
            return '<button type="button" class="cat-btn' + (active ? " active" : "") + '"'
                + ' data-cat="' + esc(item.value) + '"'
                + ' aria-pressed="' + (active ? "true" : "false") + '">'
                + esc(item.label) + "</button>";
        }).join("")
            + '<a class="nws-nav__util" href="/berita/indeks">Indeks</a>'
            + '<a class="nws-nav__util" href="/redaksi">Redaksi</a>';
    }

    /* ─────────────────────────────────────────────────────────────────────
       Muat data
       ───────────────────────────────────────────────────────────────────── */

    function hideLoader() {
        if (!els.loader) return;
        els.loader.classList.remove("is-visible");
        els.loader.setAttribute("aria-busy", "false");
    }

    function load(page) {
        if (state.loading) return;
        state.loading = true;
        state.page = page;

        if (els.grid) els.grid.innerHTML = renderSkeleton(6);
        if (els.pagination) els.pagination.innerHTML = "";
        if (els.totalCount) els.totalCount.textContent = "Memuat…";

        var params = new URLSearchParams();
        params.set("page", String(page));
        params.set("limit", String(PAGE_SIZE));
        if (state.category) params.set("category", state.category);
        /* Pencarian dijalankan di SERVER, bukan atas artikel yang sudah
           termuat. Menyaring di browser hanya akan menelusuri satu halaman
           dan artikel lain mustahil ditemukan. */
        if (state.search) params.set("search", state.search);

        fetch(NEWS_API + "?" + params.toString(), { headers: { Accept: "application/json" } })
            .then(function (response) {
                if (!response.ok) throw new Error("HTTP " + response.status);
                return response.json();
            })
            .then(function (json) {
                var articles = (json && json.data) || [];
                var meta = (json && json.meta) || { page: 1, total: 0, total_pages: 1 };

                state.articles = articles;
                state.totalPages = Number(meta.total_pages) || 1;

                /* Daftar kategori diambil dari endpoint khusus (/news/categories)
                   supaya menu menampilkan SEMUA kategori yang ada (9 kategori),
                   bukan hanya kategori yang kebetulan muncul di halaman ini.
                   Cara lama (menurunkan dari artikel halaman ini) membuat menu
                   cuma berisi 1-2 kategori. Kalau endpoint gagal, jatuh ke cara
                   lama supaya menu tetap terisi. */
                if (!state.categories.length) {
                    ambilKategori()
                        .then(function (daftar) {
                            if (daftar && daftar.length) {
                                state.categories = daftar;
                                /* Kategori di URL ditulis huruf kecil ("esports"),
                                   sedangkan nama aslinya "Esports". Setelah daftar
                                   kategori benar-benar diketahui, ejaannya
                                   disesuaikan supaya judul bagian dan tombol yang
                                   menyala tidak salah tulis. */
                                var dariUrl = kategoriDariUrl();
                                if (dariUrl && dariUrl !== state.category) {
                                    state.category = dariUrl;
                                    renderCategoryFilter(daftar);
                                    tulisUrlKategori();
                                    if (state.page === 1) load(1);
                                } else {
                                    renderCategoryFilter(daftar);
                                    /* Kategori dari URL bisa sama persis dengan state
                                       (mis. /berita/kategori/esports saat daftar
                                       kategori baru dimuat), sehingga cabang di atas
                                       tidak jalan. Padahal alamat kanonik dan judul
                                       halaman tetap perlu disesuaikan supaya mesin
                                       pencari mencatat halaman kategori, bukan
                                       halaman berita biasa. */
                                    if (state.category) tulisUrlKategori();
                                }
                                fillSubscribeCategories(daftar);
                            } else {
                                isiKategoriDariArtikel(articles);
                            }
                        })
                        .catch(function () {
                            isiKategoriDariArtikel(articles);
                        });
                }

                renderTicker(articles);
                var usedInLead = renderLead(articles);
                renderPopular(articles);
                /* Grid menampilkan artikel yang BELUM dipakai paket utama.
                   Menampilkan judul yang sama dua kali di satu layar membuat
                   halaman terasa mengulang, bukan menambah. Saat paket utama
                   dimatikan (filter/pencarian/halaman 2+), daftarnya kosong
                   sehingga seluruh artikel masuk ke grid. */
                var gridArticles = articles.filter(function (article) {
                    return usedInLead.indexOf(article) === -1;
                });
                renderGrid(gridArticles);
                /* Sembunyikan kolom grid HANYA kalau artikelnya ada tapi
                   semuanya sudah tampil di paket utama. Kalau memang tidak
                   ada artikel sama sekali, grid harus tetap terlihat supaya
                   pesan "belum ada artikel" / "tidak ada hasil" terbaca. */
                setGridVisibility(!(articles.length > 0 && gridArticles.length === 0));
                renderPagination(meta);

                if (els.totalCount) {
                    var total = Number(meta.total) || 0;
                    if (state.search) {
                        els.totalCount.textContent = total + ' hasil untuk "' + state.search + '"';
                    } else if (state.category) {
                        els.totalCount.textContent = total + " artikel · " + state.category;
                    } else {
                        els.totalCount.textContent = total + " artikel";
                    }
                }

                /* Judul bagian ikut berubah mengikuti apa yang sedang dibaca.
                   Tanpa ini, kotak pencarian terlihat seperti hiasan: pembaca
                   mencari "RRQ", daftar berubah, tapi judulnya tetap
                   "Artikel Terbaru" sehingga tidak jelas daftarnya apa. */
                if (els.articlesTitle) {
                    if (state.search) {
                        els.articlesTitle.textContent = 'Hasil Pencarian "' + state.search + '"';
                    } else if (state.category) {
                        els.articlesTitle.textContent = "Berita " + state.category;
                    } else if (state.page > 1) {
                        els.articlesTitle.textContent = "Artikel Terbaru — Halaman " + state.page;
                    } else {
                        els.articlesTitle.textContent = "Artikel Terbaru";
                    }
                }
            })
            .catch(function () {
                if (els.grid) {
                    els.grid.innerHTML = emptyBlock(
                        "ph-duotone ph-warning",
                        "Gagal memuat berita",
                        "Server berita sedang tidak bisa dihubungi. Coba muat ulang halaman."
                    );
                }
                if (els.totalCount) els.totalCount.textContent = "";
            })
            .then(function () {
                state.loading = false;
                hideLoader();
            });
    }

    function goToPage(page) {
        if (!Number.isInteger(page) || page < 1 || page > state.totalPages || page === state.page) return;
        load(page);
        var target = document.getElementById("articlesGrid");
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    /* ─────────────────────────────────────────────────────────────────────
       Kejadian
       Semua lewat addEventListener. CSP produksi memuat
       `script-src-attr 'none'`, sehingga handler yang ditulis sebagai
       atribut di markup tidak akan pernah berjalan.
       ───────────────────────────────────────────────────────────────────── */

    if (els.pagination) {
        els.pagination.addEventListener("click", function (event) {
            var button = event.target.closest("button[data-news-page]");
            if (!button || button.disabled) return;
            goToPage(Number(button.getAttribute("data-news-page")));
        });
    }

    if (els.catFilter) {
        els.catFilter.addEventListener("click", function (event) {
            var tombol = event.target.closest("button[data-cat]");
            if (!tombol) return;
            var kategoriBaru = tombol.getAttribute("data-cat") || "";
            var adaPencarian = !!state.search;

            /* Klik kategori yang sama saat tidak sedang mencari = tidak ada
               yang berubah, jadi tidak perlu memuat ulang. */
            if (!adaPencarian && kategoriBaru === state.category) return;

            state.category = kategoriBaru;

            /* Pilih kategori = pindah daftar. Pencarian sebelumnya ikut
               dibersihkan supaya pembaca tidak terjebak melihat hasil
               pencarian lama yang tersaring diam-diam — kalau tidak,
               judulnya "Berita Esports" tetapi isinya hanya berita yang
               mengandung kata pencarian lama. */
            if (adaPencarian) {
                state.search = "";
                if (els.searchInput) els.searchInput.value = "";
            }

            var siblings = els.catFilter.querySelectorAll("button[data-cat]");
            for (var i = 0; i < siblings.length; i += 1) {
                var isActive = (siblings[i].getAttribute("data-cat") || "") === kategoriBaru;
                siblings[i].classList.toggle("active", isActive);
                siblings[i].setAttribute("aria-pressed", isActive ? "true" : "false");
            }
            tulisUrlKategori();
            load(1);
        });
    }

    /* Tab Terpopuler / Terbaru di rail kanan (pola Kompas & Tempo). */
    var wadahTab = document.querySelector(".nws-tabs");
    if (wadahTab) {
        wadahTab.addEventListener("click", function (event) {
            var tombol = event.target.closest("[data-urut]");
            if (!tombol) return;
            var urut = tombol.getAttribute("data-urut");
            if (urut === state.urut) return;
            state.urut = urut;
            var semua = wadahTab.querySelectorAll("[data-urut]");
            for (var i = 0; i < semua.length; i += 1) {
                var aktif = semua[i].getAttribute("data-urut") === urut;
                semua[i].classList.toggle("is-active", aktif);
                semua[i].setAttribute("aria-selected", aktif ? "true" : "false");
            }
            renderPopular(state.articles || []);
        });
    }

    /* ─────────────────────────────────────────────────────────────────────
       SARAN PENCARIAN (autocomplete)

       Portal berita besar menyarankan judul saat pembaca mulai mengetik;
       tanpa ini pembaca menebak kata kunci dan sering mendarat di
       "tidak ada hasil". Saran diambil dari API yang sama dengan daftar.
       ───────────────────────────────────────────────────────────────────── */
    var kotakSaran = null;
    function tutupSaran() {
        if (kotakSaran && kotakSaran.parentNode) kotakSaran.parentNode.removeChild(kotakSaran);
        kotakSaran = null;
    }

    function tampilkanSaran(daftar) {
        tutupSaran();
        if (!daftar.length || !els.searchInput || !els.searchInput.parentNode) return;
        var kotak = document.createElement("div");
        kotak.className = "nws-saran";
        kotak.innerHTML = daftar.map(function (a) {
            return '<a class="nws-saran__item" href="' + esc(articlePath(a.slug)) + '">'
                + esc(a.title || "") + "</a>";
        }).join("");
        els.searchInput.parentNode.appendChild(kotak);
        kotakSaran = kotak;
    }

    var jamSaran = null;
    if (els.searchInput) {
        els.searchInput.addEventListener("input", function () {
            var kata = els.searchInput.value.trim();
            if (jamSaran) clearTimeout(jamSaran);
            if (kata.length < 3) { tutupSaran(); return; }
            jamSaran = setTimeout(function () {
                fetch(API_BASE + "/news/articles?search=" + encodeURIComponent(kata) + "&limit=5", { headers: { Accept: "application/json" } })
                    .then(function (r) { return r.ok ? r.json() : null; })
                    .then(function (j) { tampilkanSaran(((j && j.data) || []).slice(0, 5)); })
                    .catch(tutupSaran);
            }, 250);
        });
        els.searchInput.addEventListener("blur", function () { setTimeout(tutupSaran, 200); });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape") tutupSaran(); });
        els.searchInput.addEventListener("keydown", function (e) {
            if (e.key !== "Enter" || !kotakSaran) return;
            var pertama = kotakSaran.querySelector(".nws-saran__item");
            if (pertama) { e.preventDefault(); window.location.href = pertama.getAttribute("href"); }
        });
    }

    if (els.searchForm) {
        els.searchForm.addEventListener("submit", function (event) {
            event.preventDefault();
            var next = els.searchInput ? els.searchInput.value.trim() : "";
            tutupPanelCari();
            if (next === state.search) return;
            state.search = next;
            load(1);
        });
    }

    /* Panel cari di header: tertutup secara bawaan agar bilah atas tetap
       satu baris tipis. Ikon kaca pembesar membuka panel dan memfokuskan
       kolom; Escape, klik di luar, atau submit menutupnya kembali. */
    var panelCari = document.getElementById("nwsSearchPanel");
    var tombolCari = document.getElementById("nwsSearchToggle");

    function tutupPanelCari() {
        if (!panelCari || panelCari.hidden) return;
        panelCari.hidden = true;
        if (tombolCari) tombolCari.setAttribute("aria-expanded", "false");
        tutupSaran();
    }

    if (tombolCari && panelCari) {
        tombolCari.addEventListener("click", function () {
            if (panelCari.hidden) {
                panelCari.hidden = false;
                tombolCari.setAttribute("aria-expanded", "true");
                if (els.searchInput) els.searchInput.focus();
            } else {
                tutupPanelCari();
            }
        });
        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape") tutupPanelCari();
        });
        document.addEventListener("click", function (e) {
            if (panelCari.hidden) return;
            if (panelCari.contains(e.target) || tombolCari.contains(e.target)) return;
            tutupPanelCari();
        });
    }

    /* ─────────────────────────────────────────────────────────────────────
       Pemicu
       ───────────────────────────────────────────────────────────────────── */

    /* Skeleton gambar: setiap gambar kartu diberi kelas setelah benar-benar
       termuat, jadi kilau latar berhenti dan gambar memudar masuk. */
    function pantauGambar() {
        var daftar = document.querySelectorAll(".article-card__media img, .nws-side-item__media img, .hero-media img");
        for (var i = 0; i < daftar.length; i += 1) {
            (function (img) {
                if (img.complete && img.naturalWidth > 0) { img.classList.add("nws-dimuat"); return; }
                img.addEventListener("load", function () { img.classList.add("nws-dimuat"); }, { once: true });
                img.addEventListener("error", function () { img.classList.add("nws-dimuat"); }, { once: true });
            })(daftar[i]);
        }
    }

    renderMarket();
    renderPilihanEditor();
    renderReport();
    renderOpinion();
    renderWebinar();
    renderIklan();
    renderSubscribe();

    /* Tanggal hari ini di bar atas. Ditulis dari perangkat pembaca, jadi
       selalu benar tanpa perlu endpoint. */
    var todayEl = document.getElementById("nwsToday");
    if (todayEl) {
        todayEl.textContent = new Date().toLocaleDateString("id-ID", {
            weekday: "long", day: "numeric", month: "long", year: "numeric"
        });
    }

    /* Kategori dibaca dari URL supaya tautan bisa dibagikan dan ditemukan
       mesin pencari:
         /berita/kategori/esports   -> halaman kategori (URL rapi)
         /berita?cat=Esports        -> bentuk lama, tetap didukung
       Nama kategori di URL memakai huruf kecil dan strip, lalu dicocokkan
       dengan daftar kategori asli (tanpa memandang besar-kecil huruf). */
    function kategoriDariUrl() {
        var cocok = window.location.pathname.match(/^\/berita\/kategori\/([^/?#]+)/i);
        if (!cocok) {
            var qs = new URLSearchParams(window.location.search).get("cat");
            return qs ? decodeURIComponent(qs).replace(/-/g, " ") : "";
        }
        var mentah = decodeURIComponent(cocok[1]).replace(/-/g, " ").trim();
        if (!mentah) return "";
        // Cocokkan dengan kategori yang benar-benar ada (huruf besar-kecil bebas)
        var ketemu = state.categories.find(function (k) {
            return String(k).toLowerCase() === mentah.toLowerCase();
        });
        if (ketemu) return ketemu;
        // Daftar kategori belum dimuat: pakai huruf besar di awal kata
        return mentah.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    }

    /* URL kategori ditulis ulang setiap kali pembaca berpindah kategori,
       supaya alamatnya bisa disalin dan tidak menumpuk di riwayat. */
    function tulisUrlKategori() {
        if (window.history && window.history.replaceState) {
            var alamat = state.category
                ? "/berita/kategori/" + encodeURIComponent(String(state.category).toLowerCase().replace(/\s+/g, "-"))
                : "/berita";
            window.history.replaceState({ kategori: state.category }, "", alamat);
        }
        var kanonik = document.querySelector('link[rel="canonical"]');
        if (kanonik) {
            kanonik.setAttribute("href", "https://nexshop.cloud" + (state.category
                ? "/berita/kategori/" + encodeURIComponent(String(state.category).toLowerCase().replace(/\s+/g, "-"))
                : "/berita"));
        }
        document.title = state.category
            ? "Berita " + state.category + " Terbaru — NexShop News"
            : "NexShop News — Berita Gaming & Esports Terkini";
    }

    var kategoriAwal = kategoriDariUrl();
    if (kategoriAwal) state.category = kategoriAwal;

    /* Pencarian dari URL (?q=...) supaya chip "Topik Hangat" dan tautan
       "Lihat semua" bisa dibagikan/di-bookmark — dulu hanya ?cat= yang
       dibaca, sehingga tautan pencarian jatuh ke daftar tanpa saringan. */
    var cariAwal = new URLSearchParams(window.location.search).get("q");
    if (cariAwal) {
        state.search = decodeURIComponent(cariAwal).trim();
        if (els.searchInput) els.searchInput.value = state.search;
    }

    /* Jaring pengaman: kalau fetch macet, loader tetap hilang supaya tidak
       menutupi seluruh portal. seoThumbnailService menunggu loader ini
       benar-benar tidak terlihat sebelum memotret halaman. */
    window.setTimeout(hideLoader, 5000);

    /* Tombol maju/mundur di peramban harus mengikuti URL kategori, kalau
       tidak pembaca yang menekan "kembali" tetap melihat daftar yang sama. */
    window.addEventListener("popstate", function () {
        var dari = kategoriDariUrl();
        if (dari !== state.category) {
            state.category = dari;
            renderCategoryFilter(state.categories);
            load(1);
        }
    });

    load(1);
    })();
