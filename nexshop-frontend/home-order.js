/**
 * Order Cepat — kartu pesanan di beranda.
 *
 * ── DATA NYATA, BUKAN CONTOH ────────────────────────────────────────────────────────────────────
 *
 * Daftar game diambil dari `/api/topup/catalog/games`, dan nominal diambil dari
 * `/api/topup/catalog/group/game/slug/<slug>` untuk game yang dipilih. Tidak ada harga yang
 * ditulis di HTML: kalau katalog berubah, kartu ini ikut berubah.
 *
 * Harga yang ditampilkan adalah `harga_jual` dari server — sama dengan yang dipakai halaman
 * /game. Menghitung ulang di klien akan membuat dua tempat bisa berbeda.
 */
(() => {
  "use strict";

  const API = "/api";
  const state = {
    games: [],
    products: [],
    selectedProduct: null,
    slug: "",
    requestId: 0,
  };

  const byId = (id) => document.getElementById(id);
  const select = byId("orderGame");
  const nominals = byId("orderNominals");
  const total = byId("orderTotal");
  const pay = byId("orderPay");
  const userId = byId("orderUserId");
  const serverId = byId("orderServerId");
  const serverWrap = byId("orderServerWrap");

  if (!select || !nominals || !total || !pay) return;

  const rupiah = (value) => `Rp${Number(value || 0).toLocaleString("id-ID")}`;

  /**
   * Slug harus sama persis dengan yang dipakai halaman /game dan /topup.
   *
   * Salinan aturan yang sama ada di home-data.js. Kalau aturan ini berbeda, kartu beranda akan
   * menautkan ke slug yang tidak ditemukan halaman detail — gejalanya "Layanan tidak ditemukan"
   * padahal game-nya ada.
   */
  function slugify(value) {
    return String(value || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function nxImg(url, width = 96) {
    if (!url) return "";
    if (String(url).charAt(0) === "/") return String(url);
    return `/api/img?w=${width}&u=${encodeURIComponent(String(url))}`;
  }

  async function fetchJson(path) {
    const response = await fetch(`${API}${path}`, { headers: { Accept: "application/json" } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || "Permintaan gagal diproses.");
    return payload;
  }

  function itemsFrom(payload) {
    if (Array.isArray(payload)) return payload;
    return payload.items || payload.data || [];
  }

  /**
   * Memilih nominal yang paling masuk akal untuk ditampilkan sebagai "populer".
   *
   * Panel Top Up Kilat hanya memuat sebagian katalog; enam pilihan terasa
   * terlalu sedikit (paket favorit seperti 86/172 diamond sering tidak
   * muncul). Delapan pilihan mengisi empat baris grid dua kolom tanpa
   * membuat panel menggulung terlalu panjang.
   */
  const JUMLAH_NOMINAL_POPULER = 8;

  function pickPopular(products) {
    const active = products
      .filter((p) => p && Number(p.harga_jual) > 0)
      .filter((p) => !/nonaktif|tidak aktif/i.test(String(p.nama || "")));

    if (active.length <= JUMLAH_NOMINAL_POPULER) return active;

    /**
     * Ambil nominal yang tersebar di bagian tengah katalog, bukan dari ujung ke ujung.
     *
     * Menyebar dari indeks 0 selalu memasukkan nominal terkecil (5 diamond) yang tidak mewakili
     * pilihan yang dicari orang. Mulai dari 15% dan berhenti di 92% memberi rentang harga yang
     * masuk akal tanpa menyentuh paket pemula dan paket paling mahal.
     */
    const lo = Math.floor(active.length * 0.15);
    const hi = Math.max(lo, Math.floor(active.length * 0.92));
    const span = hi - lo;

    const picked = [];
    for (let i = 0; i < JUMLAH_NOMINAL_POPULER; i++) {
      const item = active[lo + Math.round((span * i) / (JUMLAH_NOMINAL_POPULER - 1))];
      if (item && !picked.includes(item)) picked.push(item);
    }
    return picked;
  }

  function renderNominals() {
    nominals.replaceChildren();
    nominals.setAttribute("aria-busy", "false");

    const picked = pickPopular(state.products);
    if (!picked.length) {
      const empty = document.createElement("div");
      empty.className = "nx26-nominal";
      empty.innerHTML = "<strong>Belum ada nominal</strong><span>—</span>";
      nominals.appendChild(empty);
      state.selectedProduct = null;
      updateTotal();
      return;
    }

    picked.forEach((product) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "nx26-nominal";
      button.setAttribute("aria-pressed", "false");
      button.dataset.code = product.kode_produk;

      const name = document.createElement("strong");

      /**
       * Rapikan label nominal tanpa mengubah artinya.
       *
       * Nama dari katalog berbentuk "[First Top Up] - 300 (150+15) Diamonds". Tanda kurung dan
       * penanda promo membuat teks terpotong di tengah, jadi keduanya dibuang lebih dulu, lalu
       * dipotong di batas kata — bukan di tengah kata seperti `slice(0, 28)`.
       */
      const label = String(product.nama || "Nominal")
        .replace(/\[[^\]]*\]/g, " ")
        .replace(/\([^)]*\)/g, " ")
        // Katalog pemasok menulis "Diadmons" pada beberapa SKU; tampilkan ejaan yang benar.
        .replace(/\bdiadmons\b/gi, "Diamonds")
        .replace(/\s+/g, " ")
        .replace(/^[-–—\s]+/, "")
        .trim();
      name.textContent = label.length > 24 ? `${label.slice(0, 23).trimEnd()}…` : label;

      const price = document.createElement("span");
      price.textContent = rupiah(product.harga_jual);

      button.append(name, price);
      button.addEventListener("click", () => {
        state.selectedProduct = product;
        nominals.querySelectorAll(".nx26-nominal").forEach((el) => el.setAttribute("aria-pressed", "false"));
        button.setAttribute("aria-pressed", "true");
        updateTotal();
      });

      nominals.appendChild(button);
    });

    state.selectedProduct = picked[0];
    nominals.querySelector(".nx26-nominal")?.setAttribute("aria-pressed", "true");
    updateTotal();
  }

  function updateTotal() {
    const price = state.selectedProduct ? Number(state.selectedProduct.harga_jual) : 0;
    total.textContent = rupiah(price);

    /**
     * Tautan pembayaran membawa semua yang sudah diisi, supaya pengguna tidak diminta
     * mengulanginya di halaman berikutnya.
     */
    const params = new URLSearchParams();
    if (state.slug) params.set("slug", state.slug);
    if (state.selectedProduct?.kode_produk) params.set("produk", state.selectedProduct.kode_produk);
    const uid = String(userId?.value || "").trim();
    const sid = String(serverId?.value || "").trim();
    if (uid) params.set("tujuan", uid);
    if (sid) params.set("server", sid);

    pay.href = state.slug ? `/game?${params.toString()}` : "/topup";
  }

  async function loadProducts(slug) {
    const requestId = ++state.requestId;
    state.slug = slug;
    // Saat game berganti, nominal lama tidak boleh tetap tampil di ringkasan
    // atau ikut terbawa ke tautan pembayaran.
    state.selectedProduct = null;
    state.products = [];
    updateTotal();
    nominals.setAttribute("aria-busy", "true");
    nominals.replaceChildren();

    const loading = document.createElement("div");
    loading.className = "nx26-nominal";
    loading.innerHTML = "<strong>Memuat…</strong><span>—</span>";
    nominals.appendChild(loading);

    try {
      const payload = await fetchJson(`/topup/catalog/group/game/slug/${encodeURIComponent(slug)}`);
      // Permintaan lama yang selesai belakangan tidak boleh menimpa pilihan terbaru.
      if (requestId !== state.requestId) return;
      const group = payload.data || payload.group || payload;
      state.products = group.products || group.items || [];

      const needsServer = Boolean(group.butuh_server_id);
      if (serverWrap) serverWrap.hidden = !needsServer;

      renderNominals();
    } catch (_) {
      if (requestId !== state.requestId) return;
      state.products = [];
      nominals.setAttribute("aria-busy", "false");
      nominals.replaceChildren();
      const failed = document.createElement("div");
      failed.className = "nx26-nominal";
      failed.innerHTML = "<strong>Gagal memuat</strong><span>Coba lagi</span>";
      nominals.appendChild(failed);
      updateTotal();
    }
  }

  async function loadAllGames() {
    const first = await fetchJson("/topup/catalog/games?limit=60");
    let items = itemsFrom(first);
    // Picker harus memuat SELURUH katalog; 60 kartu pertama bukan katalog.
    // Ikuti total_pages supaya Zepeto dan game lain di luar 60 teratas tetap
    // bisa dipilih.
    const totalPages = Math.max(1, Math.min(20, Number(first.total_pages) || 1));
    if (first.has_more && totalPages > 1) {
      const pages = [];
      for (let p = 2; p <= totalPages; p++) pages.push(p);
      const rest = await Promise.all(
        pages.map((p) =>
          fetchJson(`/topup/catalog/games?page=${p}&limit=60`)
            .then((payload) => itemsFrom(payload))
            .catch(() => [])
        )
      );
      rest.forEach((chunk) => { items = items.concat(chunk); });
    }
    return items;
  }

  async function init() {
    try {
      const items = await loadAllGames();
      state.games = items.filter((g) => g && (g.product_count === undefined || Number(g.product_count) > 0));

      select.replaceChildren();
      state.games.forEach((game) => {
        const option = document.createElement("option");
        const name = game.name || game.nama || "Game";
        option.value = slugify(game.slug || name);
        option.textContent = name;
        select.appendChild(option);
      });

      if (!state.games.length) {
        select.innerHTML = "<option value=\"\">Belum ada game aktif</option>";
        return;
      }

      select.addEventListener("change", () => loadProducts(select.value));
      [userId, serverId].forEach((field) => field?.addEventListener("input", updateTotal));

      /**
       * Pakai art game pertama sebagai latar banner hero.
       *
       * Banner di acuan memakai key art di balik overlay biru. Kalau katalog tidak punya logo,
       * CSS jatuh ke gradien biru — tidak ada gambar rusak.
       */
      const banner = document.querySelector(".nx26-hero2-banner");
      const first = state.games[0];
      if (banner) {
        /**
         * Latar promo memakai splash art asli, bukan logo katalog: logo Mobile Legends
         * hanya wordmark emas di latar hitam sehingga saat di-blur terlihat seperti
         * kotak gelap kosong. Splash art memberi tekstur dan warna game yang nyata.
         */
        banner.style.setProperty("--hero-art", 'url("/images/hero-promo-hd.webp")');
      }

      const miniPrice = byId("miniGamePrice");
      if (miniPrice && first) {
        miniPrice.textContent = Number(first.min_price) > 0
          ? `Mulai ${rupiah(first.min_price)}`
          : "Lihat nominal";
      }

      /**
       * Petunjuk format ID.
       *
       * Ini hanya pemeriksaan bentuk di klien — bukan verifikasi akun. Tujuannya mencegah salah
       * ketik yang tidak bisa direfund setelah pesanan diproses.
       */
      const hint = byId("orderHint");
      if (userId && hint) {
        userId.addEventListener("input", () => {
          const value = userId.value.trim();
          if (!value) {
            hint.textContent = "Format tujuan diperiksa sebelum pembayaran.";
            hint.style.color = "";
            return;
          }
          const looksValid = /^\d{4,20}$/.test(value);
          hint.textContent = looksValid
            ? "Format ID terlihat benar."
            : "ID umumnya berupa angka 4–20 digit.";
          hint.style.color = looksValid ? "#047857" : "#B45309";
        });
      }

      await loadProducts(select.value);
    } catch (_) {
      select.innerHTML = "<option value=\"\">Katalog belum bisa dimuat</option>";
      nominals.setAttribute("aria-busy", "false");
      nominals.replaceChildren();
      const failed = document.createElement("div");
      failed.className = "nx26-nominal";
      failed.innerHTML = "<strong>Tidak tersedia</strong><span>—</span>";
      nominals.appendChild(failed);
    }
  }

  /**
   * Tab Game / Pulsa / Token PLN.
   *
   * Hanya tab Game yang punya katalog inline di beranda. Dua tab lain mengarahkan ke Marketplace
   * dengan kategori yang sudah dipilih — lebih baik daripada menampilkan form kosong yang tidak
   * bisa dipakai.
   */
  document.querySelectorAll("[data-order-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      const tab = button.dataset.orderTab;
      document.querySelectorAll("[data-order-tab]").forEach((el) => el.setAttribute("aria-selected", String(el === button)));

      if (tab === "pulsa") {
        window.location.href = "/marketplace?kategori=Pulsa";
      } else if (tab === "pln") {
        window.location.href = "/marketplace?kategori=PLN";
      }
    });
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
