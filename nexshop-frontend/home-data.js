(() => {
  "use strict";

  const API = "/api";
  const state = {
    category: "game",
    query: "",
    controller: null,
    requestId: 0,
    filterSignature: ""
  };
  let toastTimer;
  let searchTimer;

  const byId = (id) => document.getElementById(id);
  const grid = byId("populer");
  const filters = byId("catalogFilters");
  const empty = byId("catalogEmpty");
  const search = byId("catalogSearch");

  function nxImg(url, width = 96) {
    if (!url) return "";
    if (String(url).charAt(0) === "/") return String(url);
    return `/api/img?w=${width}&u=${encodeURIComponent(String(url))}`;
  }

  function rupiah(value) {
    return `Rp${Number(value || 0).toLocaleString("id-ID")}`;
  }

  function slugify(value) {
    return String(value || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function safeHref(value, fallback = "/marketplace") {
    if (!value) return fallback;
    try {
      const url = new URL(String(value), window.location.origin);
      if (url.protocol === "http:" || url.protocol === "https:") return url.href;
    } catch (_) {}
    return fallback;
  }

  async function fetchJson(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      headers: { Accept: "application/json" },
      ...options
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || "Permintaan gagal diproses.");
    return payload;
  }

  function itemsFrom(payload) {
    if (Array.isArray(payload)) return payload;
    return payload.items || payload.data || [];
  }

  function activeItems(items) {
    return items.filter((item) => item && (item.product_count === undefined || Number(item.product_count) > 0));
  }

  function showToast(message) {
    const toast = byId("homeToast");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
      window.setTimeout(() => { toast.hidden = true; }, 180);
    }, 2800);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      const field = document.createElement("textarea");
      field.value = text;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      const copied = document.execCommand("copy");
      field.remove();
      return copied;
    }
  }

  function initials(name) {
    return String(name || "NX")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "NX";
  }

  function productFallback(item) {
    const fallback = document.createElement("span");
    fallback.className = "nx-product-fallback";
    fallback.setAttribute("aria-hidden", "true");
    fallback.textContent = initials(item.name || item.id);
    return fallback;
  }

  function createProductCard(item) {
    const name = item.name || item.nama || "Layanan";
    const link = document.createElement("a");
    link.className = "nx-product-card";
    link.href = `/game?slug=${encodeURIComponent(slugify(item.slug || name || item.id))}`;

    const logoUrl = item.logo || item.gambar || item.image || item.icon;
    if (logoUrl) {
      const image = document.createElement("img");
      image.className = "nx-product-logo";
      /**
       * Pasang handler SEBELUM `src`.
       *
       * Bila gambar gagal dari cache, event `error` bisa terjadi sebelum baris berikutnya sempat
       * menempelkan listener — akibatnya fallback tidak pernah muncul dan yang terlihat hanya
       * ikon gambar rusak.
       */
      image.addEventListener("error", () => image.replaceWith(productFallback(item)), { once: true });
      image.src = nxImg(logoUrl, 640);
      image.alt = "";
      image.width = 48;
      image.height = 48;
      image.loading = "lazy";
      image.decoding = "async";
      link.appendChild(image);
    } else {
      link.appendChild(productFallback(item));
    }

    const title = document.createElement("strong");
    title.textContent = name;
    const category = document.createElement("small");
    category.textContent = item.category || item.kategori || "Layanan";
    const price = document.createElement("span");
    price.className = "nx-product-price";
    const priceText = document.createElement("span");
    priceText.textContent = Number(item.min_price) > 0 ? `Mulai ${rupiah(item.min_price)}` : "Lihat nominal";
    const arrow = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    arrow.setAttribute("class", "nx-icon");
    arrow.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#i-arrow-right");
    arrow.appendChild(use);
    price.append(priceText, arrow);
    link.append(title, category, price);
    return link;
  }

  function updateFilterState() {
    filters.querySelectorAll("[data-category]").forEach((button) => {
      const active = button.dataset.category === state.category;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function renderFilters(categories) {
    const list = [
      { value: "all", label: "Semua" },
      { value: "game", label: "Game" },
      ...categories.map((category) => ({
        value: category.name,
        label: category.count ? `${category.name} (${category.count})` : category.name
      }))
    ];
    const signature = JSON.stringify(list);
    if (signature === state.filterSignature) {
      updateFilterState();
      return;
    }
    state.filterSignature = signature;
    const valid = list.some((category) => category.value === state.category);
    if (!valid) state.category = "all";
    const fragment = document.createDocumentFragment();
    list.forEach((category) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "nx-filter-tab";
      button.dataset.category = category.value;
      button.textContent = category.label;
      button.setAttribute("aria-pressed", String(category.value === state.category));
      if (category.value === state.category) button.classList.add("is-active");
      fragment.appendChild(button);
    });
    filters.replaceChildren(fragment);
  }

  function showCatalogError() {
    grid.replaceChildren();
    grid.hidden = true;
    grid.setAttribute("aria-busy", "false");
    grid.classList.remove("is-loading");
    empty.hidden = false;
    byId("catalogEmptyTitle").textContent = "Katalog belum bisa dimuat";
    byId("catalogEmptyText").textContent = "Periksa koneksi, lalu coba lagi. Layanan lain tetap bisa dibuka dari menu.";
    byId("catalogResult").textContent = "Katalog tidak tersedia";
  }

  function renderCatalog(items, total) {
    grid.replaceChildren(...items.map(createProductCard));
    grid.hidden = items.length === 0;
    grid.setAttribute("aria-busy", "false");
    grid.classList.remove("is-loading");
    empty.hidden = items.length !== 0;
    byId("catalogResult").textContent = `${Number(total || items.length).toLocaleString("id-ID")} layanan${state.query ? " dalam hasil pencarian" : " tersedia"}`;
    byId("catalogAll").href = state.category === "game" ? "/topup" : "/marketplace";
    if (!items.length) {
      byId("catalogEmptyTitle").textContent = "Layanan tidak ditemukan";
      byId("catalogEmptyText").textContent = "Coba kata lain, pilih kategori berbeda, atau buka seluruh katalog.";
    }
  }

  async function loadCatalog() {
    state.controller?.abort();
    const controller = new AbortController();
    state.controller = controller;
    const requestId = ++state.requestId;
    const query = state.query.trim();
    const category = state.category;
    const options = { signal: controller.signal };

    grid.setAttribute("aria-busy", "true");
    grid.classList.add("is-loading");
    empty.hidden = true;
    byId("catalogResult").textContent = "Memuat katalog…";

    const gameParams = new URLSearchParams({ page: "1", limit: category === "game" ? "18" : query ? "12" : "10" });
    if (query) gameParams.set("q", query);
    const operatorParams = new URLSearchParams({ page: "1", limit: query || (category !== "all" && category !== "game") ? "18" : "8" });
    if (query) operatorParams.set("q", query);
    if (category !== "all" && category !== "game") operatorParams.set("kategori", category);

    const requests = [];
    if (true) {
      requests.push(fetchJson(`/topup/catalog/games?${gameParams}`, options));
    } else {
      requests.push(Promise.resolve({ items: [], total: 0 }));
    }
    if (false) {
      requests.push(fetchJson(`/topup/catalog/operators?${operatorParams}`, options));
    } else {
      requests.push(Promise.resolve({ items: [], total: 0, categories: [] }));
    }

    const results = await Promise.allSettled(requests);
    if (requestId !== state.requestId) return;

    const games = results[0].status === "fulfilled" ? results[0].value : { items: [], total: 0 };
    const operators = results[1].status === "fulfilled" ? results[1].value : { items: [], total: 0, categories: [] };
    const categories = Array.isArray(operators.categories) ? operators.categories : [];
    filters.hidden = true;
    updateFilterState();

    if (results.every((result) => result.status === "rejected")) {
      showCatalogError();
      return;
    }

    const items = [
      ...activeItems(itemsFrom(games)).map((item) => ({ ...item, jenis: "game" })),
      ...activeItems(itemsFrom(operators))
    ];
    const total = Number(games.total || 0) + Number(operators.total || 0);
    renderCatalog(items, total);
  }

  async function loadPromo() {
    const section = byId("nxPromo");
    try {
      const payload = await fetchJson("/marketplace-promos");
      const promos = payload.promos || payload.items || payload.data || [];
      if (!Array.isArray(promos) || !promos.length) {
        section.hidden = true;
        return;
      }
      const promo = promos[0];
      byId("nxPromoBadge").textContent = promo.badge_text || "Promo aktif";
      byId("nxPromoTitle").textContent = promo.title || "Promo untuk transaksi berikutnya";
      byId("nxPromoDescription").textContent = promo.description || promo.terms || "";
      byId("nxPromoCode").textContent = promo.promo_code || "";
      byId("nxPromoCodeWrap").hidden = !promo.promo_code;
      byId("nxPromoCta").href = safeHref(promo.cta_link);
      section.hidden = false;
    } catch (_) {
      section.hidden = true;
    }
  }

  async function loadStats() {
    try {
      /**
       * `total_game` di /stats/public hanya menghitung game yang punya transaksi (15), bukan game
       * yang bisa dipesan. Label di halaman ini "game tersedia", jadi angkanya harus datang dari
       * total katalog — kalau tidak, pengunjung melihat 15 padahal katalog berisi 129.
       */
      const [payload, katalog, operator] = await Promise.all([
        fetchJson("/stats/public"),
        fetchJson("/topup/catalog/games?limit=1").catch(() => null),
        fetchJson("/topup/catalog/operators?limit=1").catch(() => null),
      ]);

      byId("proofTransactions").textContent = Number(payload.total_transaksi_sukses || 0).toLocaleString("id-ID");

      const totalKatalog = Number(katalog && katalog.total);
      byId("proofGames").textContent = Number.isFinite(totalKatalog) && totalKatalog > 0
        ? totalKatalog.toLocaleString("id-ID")
        : Number(payload.total_game || 0).toLocaleString("id-ID");

      const totalOperator = Number(operator && operator.total);
      const proofServices = byId("proofServices");
      if (proofServices && Number.isFinite(totalOperator) && totalOperator > 0) {
        proofServices.textContent = totalOperator.toLocaleString("id-ID");
      }
    } catch (_) {
      byId("proofTransactions").textContent = "—";
      byId("proofGames").textContent = "—";
    }
  }

  function formatDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  }

  function storyPlaceholder() {
    const visual = document.createElement("span");
    visual.className = "nx-story-visual nx-story-placeholder";
    const mark = document.createElement("img");
    mark.src = "/images/nexshop-route-mark.svg";
    mark.alt = "";
    mark.width = 92;
    mark.height = 92;
    visual.appendChild(mark);
    return visual;
  }

  const KATEGORI_GAMBAR = ["teknologi", "esports", "gaming", "olahraga", "internasional", "ekonomi", "kesehatan", "nasional", "hiburan"];

  function fallbackKategori(kategori) {
    const kunci = String(kategori || "").toLowerCase().trim();
    return `/images/news-fallback/${KATEGORI_GAMBAR.includes(kunci) ? kunci : "umum"}.jpg`;
  }

  function createStory(article, featured) {
    const slug = article.slug || article.id;
    const link = document.createElement("a");
    link.className = `nx-story-card${featured ? " featured" : ""}`;
    if (!slug) return null;
    link.href = `/berita/${encodeURIComponent(slug)}`;

    let visual = storyPlaceholder();
    /**
     * Semua kartu memakai gambar artikel bila tersedia, bukan hanya kartu unggulan.
     *
     * Sebelumnya hanya `featured` yang memuat gambar; dua kartu lain selalu menampilkan
     * placeholder logo, sehingga baris berita terlihat setengah jadi.
     */
    if (article.image_url) {
      const imageVisual = document.createElement("span");
      imageVisual.className = "nx-story-visual";
      const image = document.createElement("img");
      // Berlapis: foto artikel -> sampul kategori yang relevan -> logo sebagai upaya terakhir.
      const cadangan = fallbackKategori(article.category);
      image.addEventListener("error", () => {
        if (image.getAttribute("src") !== cadangan) {
          image.src = cadangan;
          return;
        }
        imageVisual.replaceWith(storyPlaceholder());
      });
      image.src = nxImg(article.image_url, 720);
      image.alt = article.image_alt || "";
      image.width = 640;
      image.height = 400;
      image.loading = featured ? "eager" : "lazy";
      image.decoding = "async";
      imageVisual.appendChild(image);
      visual = imageVisual;
    }

    const meta = document.createElement("span");
    meta.className = "nx-story-meta";
    const category = document.createElement("span");
    category.textContent = article.category || "NexShop News";
    const date = document.createElement("span");
    date.textContent = formatDate(article.published_at || article.created_at);
    if (date.textContent) meta.append(category, date);
    else meta.appendChild(category);

    const title = document.createElement("strong");
    title.textContent = article.title || "Artikel NexShop";
    link.append(visual, meta, title);
    return link;
  }

  async function loadNews() {
    const container = byId("homeNews");
    try {
      const payload = await fetchJson("/news/articles?page=1&limit=3");
      const articles = itemsFrom(payload).slice(0, 3);
      const stories = articles.map((article, index) => createStory(article, index === 0)).filter(Boolean);
      if (!stories.length) throw new Error("Belum ada artikel.");
      container.replaceChildren(...stories);
    } catch (_) {
      const message = document.createElement("p");
      message.className = "nx-news-empty";
      message.textContent = "Artikel terbaru belum bisa dimuat. Buka portal berita untuk melihat arsip.";
      container.replaceChildren(message);
    } finally {
      container.setAttribute("aria-busy", "false");
    }
  }

  filters.addEventListener("click", (event) => {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    state.category = button.dataset.category || "all";
    updateFilterState();
    loadCatalog();
  });

  search.addEventListener("input", () => {
    state.query = search.value;
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(loadCatalog, search.value ? 450 : 120);
  });

  byId("catalogRetry").addEventListener("click", loadCatalog);

  byId("nxCopyPromo").addEventListener("click", async () => {
    const code = byId("nxPromoCode").textContent.trim();
    if (!code) return;
    const copied = await copyText(code);
    showToast(copied ? `Kode ${code} disalin.` : `Salin manual kode ${code}.`);
  });

  byId("currentYear").textContent = String(new Date().getFullYear());
  loadCatalog();
  loadPromo();
  loadStats();
  loadNews();
})();
