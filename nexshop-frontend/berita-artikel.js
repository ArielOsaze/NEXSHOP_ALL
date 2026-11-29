// ──────────────────────────────────────────────────────────────
// NexShop News — berita-artikel.html client-side logic
// ──────────────────────────────────────────────────────────────

const API_BASE = (() => {
    const hostname = window.location.hostname;
    if (hostname === "nexshop.cloud" || hostname === "www.nexshop.cloud") {
        return "https://nexshop.cloud/api";
    }
    return "/api";
})();

// Baca slug dari URL
const urlParams = new URLSearchParams(window.location.search);
let SLUG = urlParams.get("slug");
if (!SLUG) {
    const match = window.location.pathname.match(/\/berita\/([^/]+)/);
    if (match) SLUG = match[1];
}
SLUG = SLUG || "";

// Legacy URL fallback: Jika user membuka /berita-artikel.html?slug=xyz, ubah URL tanpa reload agar tidak terjadi loop dengan index.html jika Nginx belum di-reload
if (window.location.pathname.endsWith("berita-artikel.html") && SLUG) {
    window.history.replaceState(null, "", `/berita/${SLUG}`);
}

// ── Helpers ─────────────────────────────────────────────
function safeText(str, maxLen) {
    if (!str) return "";
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML.slice(0, maxLen || 99999);
}

function relativeDate(iso) {
    if (!iso) return "";
    const d   = new Date(iso);
    const now = new Date();
    const diff= Math.floor((now - d) / 1000);
    if (diff < 60)    return "baru saja";
    if (diff < 3600)  return `${Math.floor(diff/60)} menit lalu`;
    if (diff < 86400) return `${Math.floor(diff/3600)} jam lalu`;
    if (diff < 604800)return `${Math.floor(diff/86400)} hari lalu`;
    return d.toLocaleDateString("id-ID", { day:"numeric", month:"long", year:"numeric" });
}

function fullDate(iso) {
    if (!iso) return "";
    return new Date(iso).toLocaleDateString("id-ID", { day:"numeric", month:"long", year:"numeric", hour:"2-digit", minute:"2-digit" });
}

function readingTime(content) {
    if (!content) return "1 mnt baca";
    const words = String(content).replace(/<[^>]+>/g,"").split(/\s+/).filter(Boolean).length;
    return `${Math.max(1, Math.ceil(words/200))} mnt baca`;
}

function articlePath(slug) {
    return `/berita/${encodeURIComponent(slug)}`;
}

// Potong judul di batas KATA (bukan di tengah kata) untuk remah roti.
// Dipakai remah roti supaya tidak muncul potongan janggal seperti
// "...medan perang - Wa..." yang terlihat seperti salah ketik.
function judulPendek(judul, batas) {
    const t = String(judul || "").trim();
    if (t.length <= batas) return t;
    const potong = t.slice(0, batas);
    const spasiTerakhir = potong.lastIndexOf(" ");
    return (spasiTerakhir > batas * 0.5 ? potong.slice(0, spasiTerakhir) : potong) + "…";
}

function categoryIcon(cat) {
    const m = { "Esports":"fa-trophy","Gaming":"ph-game-controller","Xbox":"fa-xbox","PlayStation":"fa-playstation","PC":"fa-computer","Mobile":"ph-device-mobile","Teknologi":"fa-microchip","Update Game":"fa-rotate","Industri Game":"fa-building" };
    return m[cat] || "ph-newspaper";
}

// ── SEO updater ─────────────────────────────────────────────
function articleImageUrls(article) {
    const urls = [];
    const publicBase = "https://nexshop.cloud";
    const add = value => {
        const raw = String(value || "").trim();
        const url = /^https:\/\//i.test(raw)
            ? raw
            : (raw.startsWith("/") && !raw.startsWith("//") ? `${publicBase}${raw}` : "");
        if (url && !urls.includes(url)) urls.push(url);
    };
    add(article && article.image_url);
    const holder = document.createElement("div");
    holder.innerHTML = article && article.content || "";
    holder.querySelectorAll(".article-inline-image img, figure img").forEach(img => add(img.getAttribute("src")));
    return urls;
}

function updateSeo(article) {
    const base     = "https://nexshop.cloud";
    const canon    = `${base}/berita/${encodeURIComponent(article.slug)}`;
    const seoTitle = article.seo_title || article.title;
    const seoDesc  = article.seo_description || article.excerpt || "Baca artikel gaming terbaru dari NexShop News.";
    const img      = article.image_url || `${base}/api/seo/thumbnail?page=berita`;

    document.getElementById("docTitle").textContent        = `${seoTitle} — NexShop News`;
    document.getElementById("metaDesc").content           = seoDesc;
    document.getElementById("linkCanonical").href         = canon;
    document.getElementById("ogUrl").content              = canon;
    document.getElementById("ogTitle").content            = seoTitle;
    document.getElementById("ogDesc").content             = seoDesc;
    document.getElementById("ogImage").content            = img;
    document.getElementById("twTitle").content            = seoTitle;
    document.getElementById("twDesc").content             = seoDesc;
    document.getElementById("twImage").content            = img;
    document.getElementById("artPublished").content       = article.published_at || "";
    document.getElementById("artModified").content        = article.updated_at   || "";
    document.getElementById("artAuthor").content          = article.author        || "NexShop Editorial";
    document.getElementById("artSection").content         = article.category      || "Gaming";

    // JSON-LD NewsArticle
    const schema = {
        "@context":       "https://schema.org",
        "@type":          "NewsArticle",
        "headline":       article.title,
        "description":    seoDesc,
        "url":            canon,
        "datePublished":  article.published_at || "",
        "dateModified":   article.updated_at   || article.published_at || "",
        "author":         { "@type": "Organization", "name": article.author || "NexShop Editorial" },
        "publisher":      {
            "@type": "Organization", "name": "NexShop",
            "url": base,
            "logo": { "@type": "ImageObject", "url": `${base}/images/nexshop-route-512.png` }
        },
        "mainEntityOfPage": { "@type": "WebPage", "@id": canon }
    };
    const imageUrls = articleImageUrls(article);
    if (imageUrls.length) {
        schema.image = imageUrls;
    }
    if (article.keywords && article.keywords.length) {
        schema.keywords = article.keywords.join(", ");
    }

    // JSON-LD BreadcrumbList
    const breadcrumbSchema = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {
                "@type": "ListItem",
                "position": 1,
                "name": "Beranda",
                "item": base
            },
            {
                "@type": "ListItem",
                "position": 2,
                "name": "Berita",
                "item": `${base}/berita`
            },
            {
                "@type": "ListItem",
                "position": 3,
                "name": article.category || "Gaming",
                "item": `${base}/berita?cat=${encodeURIComponent(article.category || "Gaming")}`
            },
            {
                "@type": "ListItem",
                "position": 4,
                "name": article.title,
                "item": canon
            }
        ]
    };

    document.getElementById("jsonLdScript").textContent = JSON.stringify([schema, breadcrumbSchema]);
}

// ── Render article ─────────────────────────────────────────────
function renderArticle(article, related) {
    const main = document.getElementById("articleMain");
    const rt   = readingTime(article.content);
    // Build sources HTML
    const sourcesHtml = article.sources && article.sources.length
        ? `<div class="sources-section" aria-label="Sumber referensi">
                <h2><i class="ph-duotone ph-link" aria-hidden="true"></i> Sumber Referensi</h2>
                <ul class="sources-list">
                    ${article.sources.map(s => `
                        <li>
                            <i class="ph-duotone ph-circle" aria-hidden="true"></i>
                            <a href="${safeText(s.source_url, 500)}" target="_blank" rel="noopener noreferrer" title="${safeText(s.source_title||s.source_name,200)}">
                                ${safeText(s.source_name, 80)}${s.source_title ? ` — ${safeText(s.source_title, 100)}` : ""}
                            </a>
                        </li>
                    `).join("")}
                </ul>
           </div>`
        : "";

    // Build tags HTML
    const tagsHtml = article.tags && article.tags.length
        ? `<div class="tags-section">
                <h2>Tags</h2>
                <div class="tags-list">
                    ${article.tags.map(t => `<a href="/berita?cat=${encodeURIComponent(t)}" class="tag-chip">#${safeText(t,50)}</a>`).join("")}
                </div>
           </div>`
        : "";

    // Build related HTML
    const relatedHtml = related && related.length
        ? `<div class="related-section">
                <h2>Artikel Terkait</h2>
                <div class="related-grid">
                    ${related.map(r => `
                        <a href="${articlePath(r.slug)}" class="related-card" aria-label="Baca: ${safeText(r.title,80)}">
                            <div class="related-img">
                                ${r.image_url
                                    ? `<img src="${safeText(r.image_url,500)}" alt="${safeText(r.image_alt||r.title||'',100)}" loading="lazy">`
                                    : `<div class="related-img-placeholder"><i class="ph-duotone ${categoryIcon(r.category)}" aria-hidden="true"></i></div>`
                                }
                            </div>
                            <div class="related-body">
                                <span class="related-cat">${safeText(r.category,40)}</span>
                                <div class="related-title">${safeText(r.title,200)}</div>
                                <div class="related-date">${relativeDate(r.published_at)}</div>
                            </div>
                        </a>
                    `).join("")}
                </div>
           </div>`
        : "";

    // Build updated badge
    const isUpdated = article.updated_at && article.published_at
        && new Date(article.updated_at) > new Date(article.published_at);
    const updatedBadge = isUpdated
        ? `<span class="updated-badge"><i class="ph-duotone ph-pencil-simple" aria-hidden="true"></i> Diperbarui ${relativeDate(article.updated_at)}</span>`
        : "";

    // Image credit
    // Nilai kredit sering sudah dimulai dengan "Foto:" sehingga dulu tampil
    // "Credit: Foto: One Esports ID" (label dobel). Sekarang awalan itu
    // dipotong dulu, jadi hasilnya "Foto: One Esports ID — diolah ...".
    const kreditBersih = String(article.image_credit || "").replace(/^\s*(credit|foto|photo|sumber)\s*[:：]\s*/i, "").trim();
    const imgCredit = kreditBersih
        ? `<p class="img-credit">
               <i class="ph-duotone fa-image" aria-hidden="true"></i>
               Foto: ${safeText(kreditBersih, 120)}
           </p>`
        : "";

    // Page article URL for sharing
    const canon = `https://nexshop.cloud/berita/${encodeURIComponent(article.slug)}`;
    const shareWa  = `https://wa.me/?text=${encodeURIComponent(article.title + " " + canon)}`;
    const shareX   = `https://twitter.com/intent/tweet?text=${encodeURIComponent(article.title)}&url=${encodeURIComponent(canon)}`;

    // ── "Baca Juga" + slot iklan di tengah isi artikel ─────────────────
    // Sisipkan tautan ke berita terkait setelah paragraf ke-3 dan ke-7,
    // seperti portal berita sungguhan. Tujuannya menahan pembaca di situs.
    //
    // Slot IKLAN disisipkan setelah paragraf ke-4 dan ke-9 (dua slot, jaraknya
    // berjauhan). Portal berita sungguhan tidak menumpuk iklan di satu titik:
    // satu di bagian atas isi, satu lagi di bagian bawah, supaya pembaca tidak
    // merasa artikelnya dipotong iklan.
    //
    // PENTING: penyisipan slot iklan TIDAK boleh bergantung pada ada-tidaknya
    // berita terkait. Sebelumnya seluruh blok ini berada di dalam
    // `if (related && related.length)`, sehingga artikel yang tidak punya
    // berita terkait sama sekali tidak mendapat slot iklan -- padahal justru
    // di situ ruang iklan paling terlihat.
    let isiArtikel = article.content || "<p><em>Konten artikel belum tersedia.</em></p>";
    {
        const daftarBacaJuga = (related && related.length) ? related.slice(0, 2) : [];
        let hitungParagraf = 0;
        isiArtikel = isiArtikel.replace(/<\/p>/gi, (tutup) => {
            hitungParagraf++;
            if (hitungParagraf === 4) {
                return `${tutup}
                <div class="nws-ad nws-ad--dalam-artikel" id="nwsAdDalamArtikel" aria-label="Iklan" hidden></div>`;
            }
            if (hitungParagraf === 9) {
                return `${tutup}
                <div class="nws-ad nws-ad--dalam-artikel" id="nwsAdDalamArtikel2" aria-label="Iklan" hidden></div>`;
            }
            const posisiSisip = hitungParagraf === 3 ? 0 : (hitungParagraf === 7 ? 1 : -1);
            if (posisiSisip >= 0 && daftarBacaJuga[posisiSisip]) {
                const r = daftarBacaJuga[posisiSisip];
                return `${tutup}
                <div class="baca-juga">
                    <span class="baca-juga__label">Baca Juga</span>
                    <a href="${articlePath(r.slug)}">${safeText(r.title, 200)}</a>
                </div>`;
            }
            return tutup;
        });
    }

    // ── Kotak penulis ─────────────────────────────────────────────────
    const namaPenulis = safeText(article.author || "NexShop Editorial", 80);
    const inisialPenulis = (article.author || "NexShop Editorial")
        .split(/\s+/).slice(0, 2).map((k) => k.charAt(0).toUpperCase()).join("");
    const authorHtml = `
            <div class="author-box">
                <div class="author-box__avatar" aria-hidden="true">${inisialPenulis}</div>
                <div>
                    <p class="author-box__name">${namaPenulis}</p>
                    <p class="author-box__bio">Tim redaksi NexShop News. Menulis berita gaming, esports, dan teknologi dengan sumber yang dicantumkan di setiap artikel.</p>
                </div>
            </div>`;

    // ── Navigasi artikel sebelum / sesudah ────────────────────────────
    let navHtml = "";
    if (article.prev || article.next) {
        navHtml = `<nav class="article-nav" aria-label="Navigasi artikel">
            ${article.prev
                ? `<a class="article-nav__link" href="${articlePath(article.prev.slug)}">
                       <span class="article-nav__label">Artikel Sebelumnya</span>
                       <span class="article-nav__title">${safeText(article.prev.title, 160)}</span>
                   </a>`
                : `<span></span>`}
            ${article.next
                ? `<a class="article-nav__link article-nav__link--next" href="${articlePath(article.next.slug)}">
                       <span class="article-nav__label">Artikel Berikutnya</span>
                       <span class="article-nav__title">${safeText(article.next.title, 160)}</span>
                   </a>`
                : `<span></span>`}
        </nav>`;
    }

    // ── Sidebar "Terpopuler" ──────────────────────────────────────────
    // Diisi setelah render lewat loadTerpopuler() supaya artikel utama
    // tidak menunggu permintaan kedua.
    const sidebarHtml = `
        <aside class="article-sidebar" aria-label="Berita terpopuler">
            <div class="sidebar-widget">
                <h2 class="sidebar-widget__title"><i class="ph-duotone ph-fire" aria-hidden="true"></i> Terpopuler</h2>
                <ol class="sidebar-popular" id="sidebarPopuler">
                    <li class="sidebar-popular__item"><span class="sidebar-popular__rank">1</span><div class="sidebar-popular__body"><span class="sidebar-popular__title">Memuat berita terpopuler…</span></div></li>
                </ol>
            </div>
        </aside>`;

    main.innerHTML = `
        <article class="article-page" itemscope itemtype="https://schema.org/NewsArticle">
            <div class="article-main">
            <header>
                <!-- Breadcrumb -->
                <nav aria-label="Breadcrumb">
                    <ol class="breadcrumb-nav">
                        <li><a href="/">Beranda</a></li>
                        <li><a href="/berita">Berita</a></li>
                        <li><a href="/berita?cat=${encodeURIComponent(article.category)}">${safeText(article.category,40)}</a></li>
                        <li class="current" aria-current="page">${safeText(judulPendek(article.title, 48), 60)}</li>
                    </ol>
                </nav>

                <!-- Category -->
                <span class="article-cat-badge" itemprop="articleSection">${safeText(article.category,40)}</span>

                <!-- Title -->
                <h1 class="article-h1" itemprop="headline">${safeText(article.title, 255)}</h1>

                <!-- Excerpt -->
                ${article.excerpt ? `<p class="article-excerpt-lead" itemprop="description">${safeText(article.excerpt, 500)}</p>` : ""}

                <!-- Meta -->
                <div class="article-meta" aria-label="Informasi artikel">
                    <span itemprop="author" itemscope itemtype="https://schema.org/Person">
                        <i class="ph-duotone ph-user" aria-hidden="true"></i>
                        <span itemprop="name">${safeText(article.author||"NexShop Editorial",80)}</span>
                    </span>
                    <span class="dot" aria-hidden="true"></span>
                    <time datetime="${article.published_at||""}" itemprop="datePublished">
                        <i class="ph-duotone fa-calendar" aria-hidden="true"></i>
                        ${fullDate(article.published_at)}
                    </time>
                    <span class="dot" aria-hidden="true"></span>
                    <span><i class="ph-duotone ph-clock" aria-hidden="true"></i> ${rt}</span>
                    ${article.view_count > 0 ? `<span><i class="ph-duotone ph-eye" aria-hidden="true"></i> ${article.view_count} dilihat</span>` : ""}
                    ${updatedBadge}
                </div>

                <!-- Alat baca: ukuran huruf + simpan artikel -->
                <div class="article-tools" aria-label="Alat baca">
                    <div class="article-tools__grup" role="group" aria-label="Ukuran huruf">
                        <button type="button" class="article-tools__btn" id="fontKecil" aria-label="Perkecil ukuran huruf">A-</button>
                        <button type="button" class="article-tools__btn is-aktif" id="fontNormal" aria-label="Ukuran huruf normal">A</button>
                        <button type="button" class="article-tools__btn" id="fontBesar" aria-label="Perbesar ukuran huruf">A+</button>
                    </div>
                    <button type="button" class="article-tools__btn article-tools__simpan" id="simpanArtikelBtn"
                            aria-pressed="false" aria-label="Simpan artikel ini untuk dibaca nanti">
                        <i class="ph-duotone ph-bookmark-simple" aria-hidden="true"></i>
                        <span id="simpanArtikelLabel">Simpan</span>
                    </button>
                </div>
            </header>

            <!-- Hero image -->
            <div class="article-hero-img-wrap">
                ${article.image_url
                    ? `<img src="${safeText(article.image_url,500)}" alt="${safeText(article.image_alt||article.title||'',255)}" loading="eager" itemprop="image">`
                    : `<div class="article-hero-img-placeholder"><i class="ph-duotone ${categoryIcon(article.category)}" aria-hidden="true"></i></div>`
                }
            </div>
            ${imgCredit}

            <!-- Article body -->
            <div class="article-body" id="articleBodyContent" itemprop="articleBody">
                ${isiArtikel}
            </div>

            <hr class="section-sep">

            <!-- Tags -->
            ${tagsHtml}

            <!-- Share -->
            <div class="share-section">
                <h2><i class="ph-duotone ph-share-network" aria-hidden="true"></i> Bagikan Artikel</h2>
                <div class="share-buttons">
                    <button class="share-btn" id="copyLinkBtn" aria-label="Salin link artikel">
                        <i class="ph-duotone ph-copy" aria-hidden="true"></i> Salin Link
                    </button>
                    <a class="share-btn" href="${shareX}" target="_blank" rel="noopener noreferrer" aria-label="Bagikan ke X (Twitter)">
                        <i class="fa-brands fa-x-twitter" aria-hidden="true"></i> X / Twitter
                    </a>
                    <a class="share-btn" href="${shareWa}" target="_blank" rel="noopener noreferrer" aria-label="Bagikan ke WhatsApp">
                        <i class="fa-brands fa-whatsapp" aria-hidden="true"></i> WhatsApp
                    </a>
                </div>
            </div>

            <hr class="section-sep">

            <!-- Kotak penulis -->
            ${authorHtml}

            <!-- Artikel sebelum / sesudah -->
            ${navHtml}

            <!-- Sources reference -->
            ${sourcesHtml}

            <!-- Related -->
            ${relatedHtml}

            </div><!-- /.article-main -->

            <!-- Sidebar: berita terpopuler -->
            ${sidebarHtml}

        </article>
    `;

    // Isi sidebar "Terpopuler" tanpa menunggu artikel utama
    loadTerpopuler(article.slug);

    // Handler dipasang lewat JS karena CSP produksi melarang atribut onclick.
    const salin = document.getElementById("copyLinkBtn");
    if (salin) salin.addEventListener("click", () => copyLink(canon));
}

function copyLink(url) {
    navigator.clipboard.writeText(url).then(() => {
        const btn = document.getElementById("copyLinkBtn");
        if (!btn) return;
        btn.classList.add("copied");
        btn.innerHTML = '<i class="ph-duotone ph-check" aria-hidden="true"></i> Disalin!';
        setTimeout(() => {
            btn.classList.remove("copied");
            btn.innerHTML = '<i class="ph-duotone ph-copy" aria-hidden="true"></i> Salin Link';
        }, 2000);
    }).catch(() => {});
}

// ── Error states ─────────────────────────────────────────────
function setErrorSeo(judul, noindex) {
    // Metadata fallback daftar ("NexShop News" + canonical /berita) tidak
    // boleh tertinggal pada halaman artikel yang gagal dimuat.
    document.getElementById("docTitle").textContent = judul + " — NexShop News";
    const canon = SLUG ? `https://nexshop.cloud/berita/${encodeURIComponent(SLUG)}` : "https://nexshop.cloud/berita";
    document.getElementById("linkCanonical").href = canon;
    document.getElementById("ogUrl").content = canon;
    const robots = document.querySelector('meta[name="robots"]') || (() => {
        const m = document.createElement("meta");
        m.setAttribute("name", "robots");
        document.head.appendChild(m);
        return m;
    })();
    robots.setAttribute("content", noindex ? "noindex,follow" : "index,follow");
}

function renderNotFound() {
    document.getElementById("articleMain").innerHTML = `
        <div class="article-page">
            <div class="state-block" role="alert">
                <div class="state-icon"><i class="ph-duotone fa-file-circle-xmark" aria-hidden="true"></i></div>
                <h4>Artikel Tidak Ditemukan</h4>
                <p>Artikel yang kamu cari mungkin sudah dihapus atau belum dipublikasikan.</p>
                <a href="/berita" class="tag-chip" style="margin-top:0.5rem; display:inline-flex; align-items:center; gap:0.4rem;">
                    <i class="ph-duotone ph-arrow-left" aria-hidden="true"></i> Kembali ke Berita
                </a>
            </div>
        </div>`;
    setErrorSeo("Artikel Tidak Ditemukan", true);
}

function renderError(pesanKhusus) {
    document.getElementById("articleMain").innerHTML = `
        <div class="article-page">
            <div class="state-block" role="alert">
                <div class="state-icon"><i class="ph-duotone ph-warning" aria-hidden="true"></i></div>
                <h4>Gagal Memuat Artikel</h4>
                <p>${pesanKhusus || "Terjadi kesalahan jaringan. Coba lagi beberapa saat."}</p>
                <button class="tag-chip" id="retryArtikelBtn" type="button" style="margin-top:0.5rem; cursor:pointer;">Coba Lagi</button>
            </div>
        </div>`;
    const ulang = document.getElementById("retryArtikelBtn");
    if (ulang) ulang.addEventListener("click", loadArticle);
    // Konten tidak tampil: jangan biarkan mesin pencari mengindeks halaman ini
    // dengan metadata daftar.
    setErrorSeo("Gagal Memuat Artikel", true);
}

// ── Sidebar "Terpopuler" ───────────────────────────────────────────
// Mengambil 5 berita dengan jumlah dilihat terbanyak, lalu mengisinya ke
// sidebar. Dibuat terpisah supaya artikel utama tampil lebih dulu.
async function loadTerpopuler(slugSekarang) {
    const wadah = document.getElementById("sidebarPopuler");
    if (!wadah) return;

    try {
        const res = await fetch(`${API_BASE}/news/articles?limit=6&sort=populer`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const daftar = (json.data || []).filter((a) => a.slug !== slugSekarang).slice(0, 5);

        if (!daftar.length) {
            wadah.innerHTML = `<li class="sidebar-popular__item"><span class="sidebar-popular__body"><span class="sidebar-popular__meta">Belum ada data.</span></span></li>`;
            return;
        }

        wadah.innerHTML = daftar.map((a, i) => `
            <li class="sidebar-popular__item">
                <span class="sidebar-popular__rank">${i + 1}</span>
                <div class="sidebar-popular__body">
                    <a class="sidebar-popular__title" href="${articlePath(a.slug)}">${safeText(a.title, 200)}</a>
                    <span class="sidebar-popular__meta">${safeText(a.category, 40)} · ${relativeDate(a.published_at)}</span>
                </div>
            </li>
        `).join("");
    } catch (err) {
        console.error("NexShop News sidebar error:", err);
        wadah.innerHTML = `<li class="sidebar-popular__item"><span class="sidebar-popular__body"><span class="sidebar-popular__meta">Gagal memuat.</span></span></li>`;
    }
}

// ── Alat baca: ukuran huruf + simpan artikel ────────────────────────
// Dua hal kecil yang selalu ada di portal berita sungguhan:
//   1. Tombol A- / A / A+ untuk mengatur besar huruf isi artikel. Pilihan
//      pembaca disimpan di peramban, jadi tidak perlu diatur ulang setiap
//      membuka artikel baru.
//   2. Tombol Simpan: menaruh artikel ke daftar bacaan di peramban pembaca
//      (localStorage). Tanpa akun, tanpa server -- jadi tidak ada data
//      pribadi yang perlu disimpan di server.
const KUNCI_SKALA = "nexshop_berita_skala_huruf";
const KUNCI_SIMPAN = "nexshop_berita_disimpan";

function bacaSkala() {
    const n = Number(localStorage.getItem(KUNCI_SKALA));
    return (n >= 0.9 && n <= 1.6) ? n : 1;
}

function pasangAlatBaca(article) {
    // 1. Ukuran huruf
    const terapkan = (nilai) => {
        document.documentElement.style.setProperty("--art-skala", String(nilai));
        try { localStorage.setItem(KUNCI_SKALA, String(nilai)); } catch (_) {}
        const peta = [[0.9, "fontKecil"], [1, "fontNormal"], [1.15, "fontBesar"]];
        peta.forEach(([v, id]) => {
            const b = document.getElementById(id);
            if (b) b.classList.toggle("is-aktif", Math.abs(v - nilai) < 0.01);
        });
    };

    const bKecil = document.getElementById("fontKecil");
    const bNormal = document.getElementById("fontNormal");
    const bBesar = document.getElementById("fontBesar");
    if (bKecil) bKecil.addEventListener("click", () => terapkan(0.9));
    if (bNormal) bNormal.addEventListener("click", () => terapkan(1));
    if (bBesar) bBesar.addEventListener("click", () => terapkan(1.15));
    terapkan(bacaSkala());

    // 2. Simpan artikel
    const tombol = document.getElementById("simpanArtikelBtn");
    const label = document.getElementById("simpanArtikelLabel");
    if (!tombol || !article || !article.slug) return;

    const daftarBaca = () => {
        try {
            const d = JSON.parse(localStorage.getItem(KUNCI_SIMPAN) || "[]");
            return Array.isArray(d) ? d : [];
        } catch (_) { return []; }
    };

    const sudahDisimpan = () => daftarBaca().some((x) => x && x.slug === article.slug);

    const gambarTombol = () => {
        const ada = sudahDisimpan();
        tombol.classList.toggle("is-aktif", ada);
        tombol.setAttribute("aria-pressed", ada ? "true" : "false");
        tombol.querySelector("i").className = ada ? "ph-duotone ph-bookmark-simple" : "ph-duotone ph-bookmark-simple";
        if (label) label.textContent = ada ? "Tersimpan" : "Simpan";
    };

    tombol.addEventListener("click", () => {
        let d = daftarBaca();
        if (sudahDisimpan()) {
            d = d.filter((x) => x && x.slug !== article.slug);
        } else {
            d.unshift({
                slug: article.slug,
                judul: article.title || "",
                kategori: article.category || "",
                gambar: article.image_url || "",
                disimpan: new Date().toISOString()
            });
            d = d.slice(0, 100);   // batas wajar supaya penyimpanan peramban tidak penuh
        }
        try { localStorage.setItem(KUNCI_SIMPAN, JSON.stringify(d)); } catch (_) {}
        gambarTombol();
    });

    gambarTombol();
}

// ── Slot iklan di dalam artikel ────────────────────────────────────
// ARAHAN PEMILIK TOKO (verbatim):
//   "tambahkan siapa tau ada pihak yg mau isi iklan"
//
// Wadahnya disisipkan renderArticle() setelah paragraf ke-4 dan ke-9. Kalau
// belum ada pemasang, slot pertama menampilkan ajakan ke /pasang-iklan dan
// slot kedua disembunyikan -- dua kotak ajakan di satu artikel berlebihan.
//
// Kalau pemasangnya ada DUA atau lebih, slot kedua memakai iklan yang
// berbeda supaya pembaca tidak melihat iklan yang sama dua kali.
function muatIklanDalamArtikel() {
    const wadah1 = document.getElementById("nwsAdDalamArtikel");
    const wadah2 = document.getElementById("nwsAdDalamArtikel2");
    if (!wadah1 && !wadah2) return;

    const ajakan = '<span class="nws-ad__label">Iklan</span>'
        + '<a class="nws-ad__rumah" href="/pasang-iklan">'
        + '<span class="nws-ad__rumah-judul">Pasang iklan di sini</span>'
        + '<span class="nws-ad__rumah-teks">Dibaca pembaca yang sedang menyimak artikel.</span>'
        + "</a>";

    const gambar = (x) => x.gambar_url
        ? `<img class="nws-ad__img" src="${safeText(x.gambar_url, 500)}" alt="${safeText(x.judul || x.pemasang || "Iklan", 120)}" loading="lazy">`
        : `<span class="nws-ad__teks">${safeText(x.judul || x.teks || x.pemasang || "Iklan", 160)}</span>`;

    const blokIklan = (x) => '<span class="nws-ad__label">Iklan</span>'
        + `<a class="nws-ad__link" href="${safeText(x.link, 300)}" target="_blank" rel="noopener nofollow sponsored">${gambar(x)}</a>`
        + (x.pemasang ? `<span class="nws-ad__by">${safeText(x.pemasang, 80)}</span>` : "");

    fetch(`${API_BASE}/news/ads?slot=dalam-artikel`, { headers: { Accept: "application/json" } })
        .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then((j) => {
            const daftar = (j && j.data) || [];

            if (wadah1) {
                wadah1.hidden = false;
                wadah1.innerHTML = daftar.length ? blokIklan(daftar[0]) : ajakan;
            }

            if (wadah2) {
                if (daftar.length > 1) {
                    wadah2.hidden = false;
                    wadah2.innerHTML = blokIklan(daftar[1]);
                } else {
                    // Hanya satu pemasang: cukup satu slot, sisanya dibiarkan
                    // kosong (tidak disembunyikan diam-diam oleh CSS, tapi
                    // benar-benar tidak ditampilkan).
                    wadah2.hidden = true;
                    wadah2.innerHTML = "";
                }
            }
        })
        .catch(() => {
            if (wadah1) { wadah1.hidden = false; wadah1.innerHTML = ajakan; }
            if (wadah2) { wadah2.hidden = true; wadah2.innerHTML = ""; }
        });
}

// ── Bilah kemajuan baca ────────────────────────────────────────────
// Menghitung seberapa jauh pembaca sudah menuruni halaman, lalu mengisi
// bilah di paling atas. Dipasang sekali; aman dipanggil berulang.
let _pemantauProgres = null;
function pasangProgresBaca() {
    if (_pemantauProgres) window.removeEventListener("scroll", _pemantauProgres);

    const isi = document.getElementById("readProgressFill");
    if (!isi) return;

    _pemantauProgres = () => {
        const tinggiTotal = document.documentElement.scrollHeight - window.innerHeight;
        const posisi = window.scrollY || document.documentElement.scrollTop || 0;
        const persen = tinggiTotal > 0 ? Math.min(100, Math.max(0, (posisi / tinggiTotal) * 100)) : 0;
        isi.style.width = persen + "%";
    };

    window.addEventListener("scroll", _pemantauProgres, { passive: true });
    window.addEventListener("resize", _pemantauProgres, { passive: true });
    _pemantauProgres();
}

// ── Main fetch ─────────────────────────────────────────────
// Rate limit / gangguan sesaat bukan "artikel rusak". Satu percobaan ulang
// setelah jeda pendek menghilangkan error state palsu yang muncul di audit.
async function fetchArtikel(slug, percobaan) {
    const res = await fetch(`${API_BASE}/news/articles/${encodeURIComponent(slug)}`, { headers: { Accept: "application/json" } });
    if ((res.status === 429 || res.status >= 500) && percobaan < 2) {
        await new Promise((r) => setTimeout(r, 900 * percobaan));
        return fetchArtikel(slug, percobaan + 1);
    }
    return res;
}

async function loadArticle() {
    if (!SLUG) { renderNotFound(); return; }

    try {
        const res = await fetchArtikel(SLUG, 1);

        if (res.status === 404) { renderNotFound(); return; }
        if (res.status === 429) {
            renderError("Server sedang membatasi permintaan. Tunggu satu menit lalu coba lagi.");
            return;
        }
        if (!res.ok) {
            let errMsg = `HTTP ${res.status}`;
            try { const errJson = await res.json(); errMsg += ` - ${errJson.message}`; } catch(e) {}
            throw new Error(errMsg);
        }

        const json    = await res.json();
        const article = json.data;
        const related = article.related || [];

        if (!article || !article.slug) { renderNotFound(); return; }

        updateSeo(article);
        renderArticle(article, related);
        pasangProgresBaca();
        pasangAlatBaca(article);
        muatIklanDalamArtikel();

    } catch (err) {
        console.error("NexShop News article fetch error:", err);
        renderError("Koneksi ke server berita gagal. Periksa jaringan, lalu coba lagi.");
    }
}

// Validasi slug dasar di client (server tetap validasi)
if (!SLUG || !/^[a-z0-9][a-z0-9\-]*[a-z0-9]$/.test(SLUG)) {
    renderNotFound();
} else {
    loadArticle();
}
