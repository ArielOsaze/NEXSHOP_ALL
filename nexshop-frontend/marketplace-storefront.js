/* NexShop Marketplace — storefront client (widget beli-cepat).
 *
 * KENAPA FILE TERPISAH
 *   Logika marketplace yang sudah ada ada di <script> inline di marketplace.html
 *   dan memuat seluruh alur (katalog, detail, checkout, pembayaran, modal).
 *   Menambah widget baru di dalam blok itu berarti menyentuh file yang sama
 *   dengan alur pembayaran yang sudah terbukti — risiko tinggi tanpa manfaat.
 *   Modul ini hanya memegang permukaan storefront: memilih produk, lalu
 *   MENYERAHKAN ke checkout yang sudah ada.
 *
 * KENAPA TIDAK MENGHITUNG HARGA SENDIRI
 *   Ringkasan di sini hanya menampilkan harga produk yang benar-benar
 *   dikembalikan server. Biaya admin, kode unik, dan diskon voucher baru sah
 *   setelah server menghitungnya, jadi baris-baris itu sengaja TIDAK ditebak
 *   di sini — angka tebakan di ringkasan harga adalah cara tercepat kehilangan
 *   kepercayaan pembeli.
 *
 * KONTAK
 *   Semua permintaan ke API memakai endpoint yang sudah dipakai halaman ini.
 *   Tidak ada endpoint baru, tidak ada perubahan backend.
 */

(function () {
    "use strict";

    var root = document.querySelector(".marketplace-page");
    if (!root) return;

    var buy = document.getElementById("mktBuy");
    if (!buy) return;

    // Endpoint yang sama dengan yang dipakai katalog halaman ini.
    var API = (function () {
        var host = window.location.hostname;
        if (host === "nexshop.cloud" || host === "www.nexshop.cloud") return "https://nexshop.cloud/api";
        return "http://localhost:3000/api";
    })();

    var els = {
        tabs: document.getElementById("mktBuyTabs"),
        categorySelect: document.getElementById("mktBuyCategory"),
        stepOperator: document.getElementById("mktBuyStepOperator"),
        operators: document.getElementById("mktBuyOperators"),
        operatorsNote: document.getElementById("mktBuyOperatorsNote"),
        stepDenom: document.getElementById("mktBuyStepDenom"),
        denoms: document.getElementById("mktBuyDenoms"),
        denomsNote: document.getElementById("mktBuyDenomsNote"),
        target: document.getElementById("mktBuyTarget"),
        targetLabel: document.getElementById("mktBuyTargetLabel"),
        targetField: document.getElementById("mktBuyTargetField"),
        targetStatus: document.getElementById("mktBuyTargetStatus"),
        targetHint: document.getElementById("mktBuyTargetHint"),
        summary: document.getElementById("mktBuySummary"),
        sumOperator: document.getElementById("mktBuySumOperator"),
        sumProduct: document.getElementById("mktBuySumProduct"),
        sumPrice: document.getElementById("mktBuySumPrice"),
        sumTarget: document.getElementById("mktBuySumTarget"),
        cta: document.getElementById("mktBuyCta"),
        ctaNote: document.getElementById("mktBuyCtaNote"),
        status: document.getElementById("mktBuyStatus")
    };

    // State widget. Semua nilai berasal dari respons server; tidak ada harga
    // yang dihitung atau disimpan di sisi klien.
    var state = {
        categories: [],
        activeCategory: "",
        operators: [],
        activeOperator: null,
        products: [],
        activeProduct: null,
        loading: false,
        requestToken: 0
    };

    // ---------------------------------------------------------------------
    // Bantuan kecil
    // ---------------------------------------------------------------------

    function esc(value) {
        return String(value === null || value === undefined ? "" : value)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    function rupiah(value) {
        var n = Number(value);
        if (!isFinite(n)) return "—";
        return "Rp" + n.toLocaleString("id-ID");
    }

    function safeUrl(url) {
        var raw = String(url || "").trim();
        if (/^https?:\/\//i.test(raw)) return raw;
        return "";
    }

    function targetMeta() {
        var product = state.activeProduct || {};
        var contract = product.checkout_contract && product.checkout_contract.target;
        if (contract && contract.label && contract.placeholder) return contract;
        var category = String(state.activeCategory || "").toLowerCase();
        var bank = /tfbank|transfer bank|transfer dana/i.test([product.kode_produk, product.nama, state.activeOperator && state.activeOperator.name].join(" "));
        if (bank) return { kind: "bank_account", label: "Nomor Rekening", placeholder: "Masukkan Nomor Rekening Tujuan" };
        if (category === "pln") return { kind: "customer_id", label: "ID Pelanggan PLN", placeholder: "Masukkan ID Pelanggan PLN" };
        if (category === "gaming" || category === "topup game") return { kind: "player_id", label: "Player ID / User ID", placeholder: "Masukkan Player ID" };
        if (category === "e-wallet" || category === "e-money") return { kind: "phone", label: "Nomor HP / Akun E-Wallet Tujuan", placeholder: "08xxxxxxxxxx" };
        if (category === "pulsa" || category === "paket data") return { kind: "phone", label: "Nomor HP Tujuan", placeholder: "08xxxxxxxxxx" };
        if (category === "tagihan") return { kind: "customer_id", label: "ID Pelanggan / Nomor Tujuan", placeholder: "Masukkan ID Pelanggan" };
        return { kind: "custom", label: "Data Tujuan Produk", placeholder: "Masukkan data tujuan sesuai instruksi produk" };
    }

    function cleanTarget(value) {
        return String(value || "").trim().replace(/\s+/g, "");
    }

    function targetReady(target) {
        var meta = targetMeta();
        if (meta.visible === false) return true;
        if (meta.kind === "phone" || meta.kind === "recipient_phone") return /^\+?\d{9,15}$/.test(target);
        return target.length >= 6;
    }

    function syncTargetMeta() {
        if (!els.target) return;
        var meta = targetMeta();
        if (els.targetLabel) els.targetLabel.textContent = meta.label;
        els.target.placeholder = meta.placeholder;
        els.target.inputMode = meta.kind === "player_id" || meta.kind === "custom" ? "text" : "numeric";
        els.target.autocomplete = meta.kind === "phone" ? "tel" : "off";
        els.target.closest(".mkt-step").hidden = meta.visible === false;
        syncTargetState();
    }

    // ---------------------------------------------------------------------
    // 1. Tab layanan (kategori) — dari faset katalog nyata
    // ---------------------------------------------------------------------

    // Strip tab yang meluber tanpa petunjuk terbaca sebagai layout rusak.
    // Satu kelas, dihitung sekali per render.
    function syncTabsOverflow() {
        if (!els.tabs) return;
        var overflowing = els.tabs.scrollWidth > els.tabs.clientWidth + 2;
        els.tabs.classList.toggle("is-overflowing", overflowing);
    }

    function syncServicePicker() {
        if (!els.categorySelect) return;
        var picker = document.getElementById("mktServicePicker");
        if (!picker) {
            picker = document.createElement("div");
            picker.id = "mktServicePicker";
            picker.className = "mkt-service-picker";
            picker.innerHTML = '<button type="button" id="mktServiceTrigger" class="mkt-service-picker__trigger" aria-haspopup="true" aria-expanded="false" aria-controls="mktServiceChoices"></button>'
                + '<div id="mktServiceChoices" class="mkt-service-picker__menu" hidden></div>';
            els.categorySelect.after(picker);
            els.categorySelect.classList.add("is-enhanced");
            var trigger = picker.querySelector("#mktServiceTrigger");
            var menu = picker.querySelector("#mktServiceChoices");
            function close() { menu.hidden = true; trigger.setAttribute("aria-expanded", "false"); }
            trigger.addEventListener("click", function () {
                menu.hidden = !menu.hidden;
                trigger.setAttribute("aria-expanded", String(!menu.hidden));
                if (!menu.hidden) menu.querySelector('[aria-current="true"]')?.focus();
            });
            menu.addEventListener("click", function (event) {
                var option = event.target.closest("button[data-cat]");
                if (!option) return;
                els.categorySelect.value = option.dataset.cat;
                els.categorySelect.dispatchEvent(new Event("change", { bubbles: true }));
                close();
                trigger.focus();
            });
            picker.addEventListener("keydown", function (event) {
                if (event.key === "Escape" && !menu.hidden) { event.preventDefault(); close(); trigger.focus(); }
            });
            document.addEventListener("click", function (event) { if (!picker.contains(event.target)) close(); });
        }
        var trigger = picker.querySelector("#mktServiceTrigger");
        trigger.textContent = state.activeCategory || "Pilih layanan";
        var menu = picker.querySelector("#mktServiceChoices");
        menu.replaceChildren(...state.categories.map(function (cat) {
            var option = document.createElement("button");
            option.type = "button";
            option.className = "mkt-service-picker__option";
            option.dataset.cat = cat.name;
            option.textContent = cat.name;
            option.setAttribute("aria-current", String(cat.name === state.activeCategory));
            return option;
        }));
    }

    function renderTabs() {
        if (!els.tabs) return;
        var items = state.categories;
        if (!items.length) {
            els.tabs.innerHTML = "";
            return;
        }
        els.tabs.innerHTML = items.map(function (cat, index) {
            var active = state.activeCategory
                ? cat.name === state.activeCategory
                : index === 0;
            return '<button type="button" class="mkt-buy__tab" role="tab" data-cat="' + esc(cat.name) + '"'
                + ' aria-selected="' + (active ? "true" : "false") + '">'
                + esc(cat.name)
                + '<span class="mkt-buy__tab-count">' + esc(cat.count) + "</span>"
                + "</button>";
        }).join("");

        if (!state.activeCategory && items.length) {
            var route = window.location.pathname.match(/^\/marketplace\/([^/]+)\/?$/);
            var fromRoute = route && items.find(function (cat) {
                return cat.name.toLowerCase().replace(/&/g, "and")
                    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") === route[1];
            });
            state.activeCategory = (fromRoute || items[0]).name;
        }
        if (els.categorySelect) {
            var prompt = document.createElement("option");
            prompt.value = "";
            prompt.textContent = "Pilih layanan";
            els.categorySelect.replaceChildren(prompt, ...items.map(function (cat) {
                var option = document.createElement("option");
                option.value = cat.name;
                option.textContent = cat.name;
                return option;
            }));
            els.categorySelect.value = state.activeCategory;
            syncServicePicker();
        }

        // Tandai kalau strip tab benar-benar meluber, supaya petunjuk geser
        // (mask di CSS) hanya muncul saat memang ada yang bisa digeser.
        syncTabsOverflow();

        els.tabs.querySelectorAll(".mkt-buy__tab").forEach(function (tab) {
            tab.addEventListener("click", function () {
                var name = tab.dataset.cat || "";
                if (name === state.activeCategory && window.location.pathname !== "/marketplace") return;
                state.activeCategory = name;
                if (els.target) els.target.value = "";
                state.activeOperator = null;
                state.activeProduct = null;
                state.products = [];
                renderTabs();
                syncTargetMeta();
                syncSummary();
                loadOperators();
                var slug = name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
                    .replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
                if (slug && window.location.pathname !== "/marketplace/" + slug) {
                    window.location.assign("/marketplace/" + slug);
                }
            });
        });
    }

    // ---------------------------------------------------------------------
    // 2. Operator — dari katalog nyata, lengkap dengan logo dan jumlah produk
    // ---------------------------------------------------------------------

    if (els.categorySelect) els.categorySelect.addEventListener("change", function () {
        var tab = Array.from(els.tabs.querySelectorAll(".mkt-buy__tab"))
            .find(function (item) { return item.dataset.cat === els.categorySelect.value; });
        if (tab) tab.click(); // Handler tab tetap menjadi satu sumber state checkout.
    });

    function renderOperators() {
        if (!els.operators) return;
        if (state.loading) {
            els.operators.innerHTML = '<div class="mkt-buy__loading">'
                + Array(4).fill("<span></span>").join("")
                + "</div>";
            if (els.operatorsNote) els.operatorsNote.textContent = "Memuat operator…";
            return;
        }
        if (!state.operators.length) {
            els.operators.innerHTML = '<div class="mkt-buy__empty">'
                + "<span>Belum ada operator aktif di layanan ini.</span>"
                + "<span>Coba pilih layanan lain.</span></div>";
            if (els.operatorsNote) els.operatorsNote.textContent = "";
            return;
        }

        els.operators.innerHTML = state.operators.map(function (op) {
            var picked = state.activeOperator && String(state.activeOperator.id) === String(op.id);
            var logo = safeUrl(op.logo);
            var count = Number(op.product_count) || 0;
            var meta = count ? count + " produk" : "Lihat produk";
            return '<button type="button" class="mkt-choice" data-op="' + esc(op.id) + '"'
                + ' aria-pressed="' + (picked ? "true" : "false") + '">'
                + '<span class="mkt-choice__logo">'
                + (logo ? '<img src="' + esc(logo) + '" alt="" loading="lazy" width="32" height="32">' : "")
                + "</span>"
                + '<span class="mkt-choice__text">'
                + '<span class="mkt-choice__name">' + esc(op.name) + "</span>"
                + '<span class="mkt-choice__meta">' + esc(meta) + "</span>"
                + "</span></button>";
        }).join("");

        if (els.operatorsNote) {
            els.operatorsNote.textContent = state.operators.length + " operator tersedia di "
                + state.activeCategory + ".";
        }

        els.operators.querySelectorAll(".mkt-choice").forEach(function (button) {
            button.addEventListener("click", function () {
                var id = button.dataset.op;
                var op = state.operators.find(function (item) { return String(item.id) === String(id); });
                if (!op) return;
                if (state.activeOperator && String(state.activeOperator.id) === String(id)) return;
                state.activeOperator = op;
                state.activeProduct = null;
                state.products = [];
                renderOperators();
                syncTargetMeta();
                syncSummary();
                loadProducts();
            });
        });
    }

    // ---------------------------------------------------------------------
    // 3. Nominal — daftar produk operator terpilih
    // ---------------------------------------------------------------------

    function renderDenoms() {
        if (!els.denoms) return;
        if (!state.activeOperator) {
            els.denoms.innerHTML = '<div class="mkt-buy__empty">'
                + "<span>Pilih operator dulu.</span>"
                + "<span>Nominal dan harga muncul setelah itu.</span></div>";
            if (els.denomsNote) els.denomsNote.textContent = "";
            return;
        }
        if (state.loading) {
            els.denoms.innerHTML = '<div class="mkt-buy__loading">'
                + Array(6).fill("<span></span>").join("")
                + "</div>";
            if (els.denomsNote) els.denomsNote.textContent = "Memuat nominal…";
            return;
        }
        if (!state.products.length) {
            els.denoms.innerHTML = '<div class="mkt-buy__empty">'
                + "<span>Operator ini belum punya produk aktif.</span>"
                + "<span>Pilih operator lain.</span></div>";
            if (els.denomsNote) els.denomsNote.textContent = "";
            return;
        }

        // Produk tanpa harga_jual tidak bisa dibeli, jadi tidak ditawarkan.
        var sellable = state.products.filter(function (p) {
            return p.harga_jual !== null && p.harga_jual !== undefined;
        });

        els.denoms.innerHTML = sellable.map(function (p) {
            var picked = state.activeProduct && String(state.activeProduct.id) === String(p.id);
            return '<button type="button" class="mkt-denom" data-product="' + esc(p.id) + '"'
                + ' aria-pressed="' + (picked ? "true" : "false") + '">'
                + '<span class="mkt-denom__name">' + esc(p.nama) + "</span>"
                + '<span class="mkt-denom__price">' + esc(rupiah(p.harga_jual)) + "</span>"
                + "</button>";
        }).join("");

        if (els.denomsNote) {
            els.denomsNote.textContent = sellable.length + " nominal dari " + state.activeOperator.name + ".";
        }

        els.denoms.querySelectorAll(".mkt-denom").forEach(function (button) {
            button.addEventListener("click", function () {
                var id = button.dataset.product;
                var product = sellable.find(function (p) { return String(p.id) === String(id); });
                if (!product) return;
                state.activeProduct = product;
                renderDenoms();
                syncTargetMeta();
                syncSummary();
                if (targetMeta().visible !== false) els.target?.focus();
            });
        });
    }

    // ---------------------------------------------------------------------
    // 4. Ringkasan — hanya menampilkan yang sudah pasti
    // ---------------------------------------------------------------------

    function syncSummary() {
        var op = state.activeOperator;
        var product = state.activeProduct;
        var target = cleanTarget(els.target ? els.target.value : "");

        if (els.sumOperator) els.sumOperator.textContent = op ? op.name : "—";
        if (els.sumProduct) els.sumProduct.textContent = product ? product.nama : "—";
        if (els.sumPrice) els.sumPrice.textContent = product ? rupiah(product.harga_jual) : "—";
        if (els.sumTarget) els.sumTarget.textContent = target || "—";

        var ready = Boolean(op && product && targetReady(target));
        if (els.cta) els.cta.disabled = !ready;

        if (els.ctaNote) {
            if (!op) els.ctaNote.textContent = "Pilih operator dulu.";
            else if (!product) els.ctaNote.textContent = "Pilih nominal dulu.";
            else if (!targetReady(target)) els.ctaNote.textContent = "Isi " + targetMeta().label + " dulu.";
            else els.ctaNote.textContent = "Kamu akan diarahkan ke halaman pembayaran NexShop untuk menyelesaikan transaksi.";
        }
    }

    // ---------------------------------------------------------------------
    // Validasi nomor tujuan
    // ---------------------------------------------------------------------

    function syncTargetState() {
        if (!els.target) return;
        var raw = els.target.value;
        var clean = cleanTarget(raw);
        var field = els.targetField;

        if (!field) return;
        var meta = targetMeta();
        field.classList.remove("is-valid", "is-invalid");
        if (!clean) {
            if (els.targetStatus) els.targetStatus.className = "mkt-field__status fa-solid fa-circle-info";
            if (els.targetHint) els.targetHint.textContent = "Pastikan " + meta.label + " benar sebelum membayar.";
            return;
        }
        // Indikator format ringan saja; backend tetap memvalidasi tujuan.
        var phone = meta.kind === "phone" || meta.kind === "recipient_phone";
        var ok = phone ? /^\+?\d{9,15}$/.test(clean) : targetReady(clean);
        field.classList.add(ok ? "is-valid" : "is-invalid");
        if (els.targetStatus) {
            els.targetStatus.className = "mkt-field__status "
                + (ok ? "fa-solid fa-circle-check" : "fa-solid fa-circle-exclamation");
        }
        if (els.targetHint) {
            els.targetHint.textContent = ok
                ? "Format " + meta.label + " terlihat benar."
                : "Periksa lagi " + meta.label + ".";
        }
    }

    // ---------------------------------------------------------------------
    // Pengambilan data
    // ---------------------------------------------------------------------

    function loadOperators() {
        if (!state.activeCategory) return;
        state.loading = true;
        var token = ++state.requestToken;
        renderOperators();

        var url = API + "/topup/catalog/operators?page=1&limit=24&kategori="
            + encodeURIComponent(state.activeCategory);

        fetch(url, { headers: { Accept: "application/json" } })
            .then(function (res) {
                if (!res.ok) throw new Error("HTTP " + res.status);
                return res.json();
            })
            .then(function (data) {
                if (token !== state.requestToken) return;
                state.operators = Array.isArray(data.items) ? data.items : [];
                state.loading = false;
                renderOperators();
                renderDenoms();
            })
            .catch(function () {
                if (token !== state.requestToken) return;
                state.loading = false;
                state.operators = [];
                renderOperators();
                if (els.operatorsNote) els.operatorsNote.textContent = "Gagal memuat operator. Coba lagi.";
            });
    }

    function loadProducts() {
        if (!state.activeOperator) return;
        state.loading = true;
        var token = ++state.requestToken;
        renderDenoms();

        var url = API + "/topup/catalog/group/operator/"
            + encodeURIComponent(state.activeOperator.id) + "/products";

        fetch(url, { headers: { Accept: "application/json" } })
            .then(function (res) {
                if (!res.ok) throw new Error("HTTP " + res.status);
                return res.json();
            })
            .then(function (data) {
                if (token !== state.requestToken) return;
                state.products = Array.isArray(data.products) ? data.products : [];
                state.loading = false;
                renderDenoms();
            })
            .catch(function () {
                if (token !== state.requestToken) return;
                state.loading = false;
                state.products = [];
                renderDenoms();
                if (els.denomsNote) els.denomsNote.textContent = "Gagal memuat nominal. Coba lagi.";
            });
    }

    function loadCategories() {
        // limit=1 cukup: yang dibutuhkan hanya daftar faset kategori dan
        // totalnya, bukan payload operator.
        fetch(API + "/topup/catalog/operators?page=1&limit=1", { headers: { Accept: "application/json" } })
            .then(function (res) {
                if (!res.ok) throw new Error("HTTP " + res.status);
                return res.json();
            })
            .then(function (data) {
                state.categories = Array.isArray(data.categories) ? data.categories : [];
                if (els.status) {
                    var total = Number(data.total_operators) || 0;
                    els.status.textContent = total
                        ? "Katalog siap · " + total + " operator aktif"
                        : "Katalog siap";
                }
                renderTabs();
                syncTargetMeta();
                loadOperators();
            })
            .catch(function () {
                if (els.status) els.status.textContent = "Katalog sedang tidak bisa dihubungi";
                if (els.tabs) els.tabs.innerHTML = "";
            });
    }

    // ---------------------------------------------------------------------
    // 4. Serahkan ke checkout yang sudah ada
    //
    // Nilai tujuan diisi setelah checkout selesai memuat pengguna dan
    // mengatur ulang formulir, supaya lookup profil async tidak menghapusnya.
    // ---------------------------------------------------------------------

    async function handOffToCheckout() {
        var product = state.activeProduct;
        var op = state.activeOperator;
        var target = cleanTarget(els.target ? els.target.value : "");
        if (!product || !op || !targetReady(target)) return;

        if (typeof window.openMarketplaceCheckout !== "function") {
            if (els.ctaNote) els.ctaNote.textContent = "Halaman pembayaran belum siap. Muat ulang halaman ini.";
            return;
        }

        await window.openMarketplaceCheckout(Object.assign({}, product, {
            kategori: op.category || state.activeCategory,
            operator: op.name
        }));

        var field = document.getElementById("mktCheckoutTarget");
        if (field && !field.value) {
            field.value = target;
            field.dispatchEvent(new Event("input", { bubbles: true }));
        }
    }

    // ---------------------------------------------------------------------
    // Pemicu
    // ---------------------------------------------------------------------

    els.target?.addEventListener("input", function () {
        syncTargetState();
        syncSummary();
    });

    els.cta?.addEventListener("click", handOffToCheckout);

    // Chip saran pencarian: mengisi input pencarian halaman, bukan pencarian
    // kedua. Satu sumber kebenaran untuk kata kunci.
    document.querySelectorAll("[data-mkt-suggest]").forEach(function (chip) {
        chip.addEventListener("click", function () {
            var term = chip.dataset.mktSuggest || "";
            var input = document.getElementById("mktSearchInput");
            if (!input) return;
            input.value = term;
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.focus();
        });
    });

    // Lebar berubah -> jumlah tab yang muat berubah, jadi petunjuknya dihitung ulang.
    var tabsResizeTimer = null;
    window.addEventListener("resize", function () {
        window.clearTimeout(tabsResizeTimer);
        tabsResizeTimer = window.setTimeout(syncTabsOverflow, 150);
    });

    // Mulai hanya kalau wadahnya benar-benar ada di halaman.
    syncTargetState();
    syncSummary();
    loadCategories();
})();
