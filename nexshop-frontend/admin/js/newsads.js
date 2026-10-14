/**
 * newsads.js
 * Panel "Iklan Berita" di dashboard admin NexShop.
 *
 * ARAHAN PEMILIK TOKO (verbatim):
 *   "bagunin lagi tambahkan fitur fitur berita lagi biar proper trs
 *    tambahkan siapa tau ada pihak yg mau isi iklan"
 *
 * TUGAS
 *   - Menampilkan daftar iklan + statistik tayangan/klik.
 *   - Menambah, mengubah, menghapus iklan (termasuk unggah gambar).
 *   - Menampilkan permintaan pemasangan yang masuk dari /pasang-iklan
 *     dan menandai tindak lanjutnya.
 *
 * Tergantung pada global dari dashboard.js: API_BASE, token, showToast.
 * Semua aksi dipasang lewat addEventListener (bukan atribut onclick)
 * supaya aman terhadap Content Security Policy.
 */

(function () {
    "use strict";

    var _data = { iklan: [], permintaan: [], ringkasan: {} };
    var _modal = null;

    function apiBase() {
        if (typeof API_BASE !== "undefined") return API_BASE + "/news/admin/ads";
        var h = window.location.hostname;
        var base = (h === "localhost" || h === "127.0.0.1") ? "http://localhost:3000/api" : "/api";
        return base + "/news/admin/ads";
    }

    function adminToken() {
        if (typeof token !== "undefined") return token;
        return sessionStorage.getItem("nexshop-admin-token") || localStorage.getItem("nexshop-admin-token");
    }

    function toast(msg, isError) {
        if (typeof showToast === "function") showToast(msg, !!isError);
        else alert(msg);
    }

    function el(id) { return document.getElementById(id); }

    function esc(s) {
        return String(s == null ? "" : s)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    function panggilApi(url, opsi) {
        return fetch(url, {
            method: (opsi && opsi.method) || "GET",
            headers: Object.assign({
                "Content-Type": "application/json",
                Authorization: "Bearer " + adminToken()
            }, (opsi && opsi.headers) || {}),
            body: opsi && opsi.body
        }).then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (j) {
                return { ok: r.ok, status: r.status, json: j };
            });
        });
    }

    var NAMA_SLOT = {
        header: "Banner Atas",
        sidebar: "Kotak Samping",
        "dalam-artikel": "Sisipan Artikel",
        "dalam-daftar": "Sisipan Daftar Berita",
        footer: "Banner Bawah"
    };

    function tanggalRingkas(iso) {
        if (!iso) return "—";
        try {
            return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
        } catch (_) { return "—"; }
    }

    function periode(x) {
        var mulai = tanggalRingkas(x.mulai);
        var selesai = x.selesai ? tanggalRingkas(x.selesai) : "tanpa batas";
        return mulai + " → " + selesai;
    }

    function statusIklan(x) {
        if (!x.aktif) return '<span class="badge bg-secondary">Nonaktif</span>';
        var kini = Date.now();
        if (x.mulai && new Date(x.mulai).getTime() > kini) return '<span class="badge bg-info text-dark">Terjadwal</span>';
        if (x.selesai && new Date(x.selesai).getTime() < kini) return '<span class="badge bg-dark">Berakhir</span>';
        return '<span class="badge bg-success">Tayang</span>';
    }

    /* ── Render ── */

    function renderRingkasan() {
        var r = _data.ringkasan || {};
        if (el("adsStatTotal")) el("adsStatTotal").textContent = r.total != null ? r.total : "—";
        if (el("adsStatTayang")) el("adsStatTayang").textContent = r.tayang != null ? r.tayang : "—";
        if (el("adsStatTayangan")) el("adsStatTayangan").textContent = r.tayangHitung != null ? r.tayangHitung : "—";
        if (el("adsStatKlik")) el("adsStatKlik").textContent = r.klikHitung != null ? r.klikHitung : "—";

        var badge = el("adsReqBadge");
        if (badge) {
            var baru = r.permintaanBaru || 0;
            badge.textContent = baru;
            badge.hidden = baru === 0;
        }
    }

    function renderTabel() {
        var tbody = el("adsTabelBody");
        if (!tbody) return;

        if (!_data.iklan.length) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">Belum ada iklan. Klik "Tambah Iklan" untuk mengisi slot pertama.</td></tr>';
            return;
        }

        tbody.innerHTML = _data.iklan.map(function (x) {
            return '<tr>'
                + "<td>" + esc(NAMA_SLOT[x.slot] || x.slot) + "</td>"
                + "<td><div class=\"fw-semibold\">" + esc(x.pemasang) + "</div>"
                    + (x.judul ? '<div class="small text-muted">' + esc(x.judul.slice(0, 60)) + "</div>" : "")
                    + (x.gambar_url ? '<div class="small text-muted"><i class="bi bi-image me-1"></i>bergambar</div>' : '<div class="small text-muted"><i class="bi bi-fonts me-1"></i>teks saja</div>')
                + "</td>"
                + "<td class=\"small\">" + esc(periode(x)) + "</td>"
                + '<td class="text-end">' + Number(x.tayang || 0).toLocaleString("id-ID") + "</td>"
                + '<td class="text-end">' + Number(x.klik || 0).toLocaleString("id-ID") + "</td>"
                + "<td>" + statusIklan(x) + "</td>"
                + '<td class="text-end text-nowrap">'
                    + '<button class="btn btn-sm btn-outline-light me-1" data-ads-ubah="' + esc(x.id) + '"><i class="bi bi-pencil"></i></button>'
                    + '<button class="btn btn-sm btn-outline-danger" data-ads-hapus="' + esc(x.id) + '"><i class="bi bi-trash"></i></button>'
                + "</td>"
                + "</tr>";
        }).join("");

        tbody.querySelectorAll("[data-ads-ubah]").forEach(function (b) {
            b.addEventListener("click", function () { bukaModal(b.getAttribute("data-ads-ubah")); });
        });
        tbody.querySelectorAll("[data-ads-hapus]").forEach(function (b) {
            b.addEventListener("click", function () { hapusIklan(b.getAttribute("data-ads-hapus")); });
        });
    }

    function renderPermintaan() {
        var tbody = el("adsReqBody");
        if (!tbody) return;

        if (!_data.permintaan.length) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">Belum ada permintaan pemasangan. Halaman /pasang-iklan siap menerima.</td></tr>';
            return;
        }

        var urut = _data.permintaan.slice().reverse();
        tbody.innerHTML = urut.map(function (p) {
            return "<tr>"
                + '<td class="small">' + esc(tanggalRingkas(p.dibuat)) + "</td>"
                + "<td>" + esc(p.nama) + "</td>"
                + '<td class="small">' + esc(p.kontak) + "</td>"
                + '<td class="small">' + esc(p.usaha || "—") + "</td>"
                + '<td class="small">' + esc(NAMA_SLOT[p.slot] || "—") + "</td>"
                + '<td class="small">' + esc((p.pesan || "").slice(0, 90)) + "</td>"
                + "<td>"
                    + '<select class="form-select form-select-sm" data-req-status="' + esc(p.id) + '">'
                        + ["baru", "dihubungi", "selesai", "ditolak"].map(function (s) {
                            return '<option value="' + s + '"' + (p.status === s ? " selected" : "") + ">" + s + "</option>";
                        }).join("")
                    + "</select>"
                + "</td>"
                + "</tr>";
        }).join("");

        tbody.querySelectorAll("[data-req-status]").forEach(function (sel) {
            sel.addEventListener("change", function () {
                ubahStatusPermintaan(sel.getAttribute("data-req-status"), sel.value);
            });
        });
    }

    /* ── Muat data ── */

    function muatData() {
        return panggilApi(apiBase()).then(function (h) {
            if (!h.ok) {
                toast((h.json && h.json.message) || "Gagal memuat data iklan.", true);
                return;
            }
            _data.iklan = h.json.data || [];
            _data.permintaan = h.json.permintaan || [];
            _data.ringkasan = h.json.ringkasan || {};
            renderRingkasan();
            renderTabel();
            renderPermintaan();
        }).catch(function () {
            toast("Gagal memuat data iklan. Periksa koneksi.", true);
        });
    }

    /* ── Modal tambah / ubah ── */

    function bukaModal(id) {
        var x = id ? _data.iklan.find(function (i) { return i.id === id; }) : null;

        if (el("adsId")) el("adsId").value = x ? x.id : "";
        if (el("adsModalTitleText")) el("adsModalTitleText").textContent = x ? "Ubah Iklan" : "Tambah Iklan";
        if (el("adsSlot")) el("adsSlot").value = x ? x.slot : "header";
        if (el("adsPemasang")) el("adsPemasang").value = x ? (x.pemasang || "") : "";
        if (el("adsJudul")) el("adsJudul").value = x ? (x.judul || "") : "";
        if (el("adsLink")) el("adsLink").value = x ? (x.link_url || "") : "";
        if (el("adsGambar")) el("adsGambar").value = x ? (x.gambar_url || "") : "";
        if (el("adsMulai")) el("adsMulai").value = x && x.mulai ? String(x.mulai).slice(0, 10) : new Date().toISOString().slice(0, 10);
        if (el("adsSelesai")) el("adsSelesai").value = x && x.selesai ? String(x.selesai).slice(0, 10) : "";
        if (el("adsAktif")) el("adsAktif").checked = x ? !!x.aktif : true;

        if (!_modal && window.bootstrap) _modal = new bootstrap.Modal(el("adsModal"));
        if (_modal) _modal.show();
    }

    function simpanIklan() {
        var id = el("adsId") ? el("adsId").value : "";
        var pemasang = el("adsPemasang") ? el("adsPemasang").value.trim() : "";
        if (pemasang.length < 2) { toast("Nama pemasang wajib diisi.", true); return; }

        var muatan = {
            slot: el("adsSlot") ? el("adsSlot").value : "header",
            pemasang: pemasang,
            judul: el("adsJudul") ? el("adsJudul").value.trim() : "",
            link_url: el("adsLink") ? el("adsLink").value.trim() : "",
            gambar_url: el("adsGambar") ? el("adsGambar").value.trim() : "",
            mulai: el("adsMulai") && el("adsMulai").value ? new Date(el("adsMulai").value + "T00:00:00").toISOString() : null,
            selesai: el("adsSelesai") && el("adsSelesai").value ? new Date(el("adsSelesai").value + "T23:59:59").toISOString() : null,
            aktif: el("adsAktif") ? el("adsAktif").checked : true
        };

        var btn = el("adsSimpanBtn");
        if (btn) btn.disabled = true;

        var urls = id ? apiBase() + "/" + encodeURIComponent(id) : apiBase();
        panggilApi(urls, { method: id ? "PUT" : "POST", body: JSON.stringify(muatan) })
            .then(function (h) {
                if (btn) btn.disabled = false;
                if (!h.ok) { toast((h.json && h.json.message) || "Gagal menyimpan iklan.", true); return; }
                if (_modal) _modal.hide();
                toast((h.json && h.json.message) || "Iklan disimpan.");
                muatData();
            })
            .catch(function () {
                if (btn) btn.disabled = false;
                toast("Gagal menyimpan iklan. Periksa koneksi.", true);
            });
    }

    function hapusIklan(id) {
        var x = _data.iklan.find(function (i) { return i.id === id; });
        var nama = x ? x.pemasang : "iklan ini";

        var lanjut = window.Swal
            ? Swal.fire({
                title: "Hapus iklan?",
                text: "Iklan \"" + nama + "\" akan dihapus dari portal.",
                icon: "warning",
                showCancelButton: true,
                confirmButtonText: "Hapus",
                cancelButtonText: "Batal",
                confirmButtonColor: "#dc3545"
            }).then(function (r) { return r.isConfirmed; })
            : Promise.resolve(confirm("Hapus iklan \"" + nama + "\"?"));

        lanjut.then(function (ya) {
            if (!ya) return;
            panggilApi(apiBase() + "/" + encodeURIComponent(id), { method: "DELETE" })
                .then(function (h) {
                    if (!h.ok) { toast((h.json && h.json.message) || "Gagal menghapus.", true); return; }
                    toast("Iklan dihapus.");
                    muatData();
                })
                .catch(function () { toast("Gagal menghapus. Periksa koneksi.", true); });
        });
    }

    function ubahStatusPermintaan(id, status) {
        panggilApi(apiBase() + "/permintaan/" + encodeURIComponent(id), {
            method: "PATCH",
            body: JSON.stringify({ status: status })
        }).then(function (h) {
            if (!h.ok) { toast((h.json && h.json.message) || "Gagal memperbarui status.", true); return; }
            toast("Status permintaan diperbarui.");
            muatData();
        }).catch(function () { toast("Gagal memperbarui status.", true); });
    }

    /* ── Unggah gambar ── */

    function unggahGambar(file) {
        var fd = new FormData();
        fd.append("image", file);
        var base = (typeof API_BASE !== "undefined") ? API_BASE : "/api";

        fetch(base + "/upload/image?type=product", {
            method: "POST",
            headers: { Authorization: "Bearer " + adminToken() },
            body: fd
        }).then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, json: j }; });
        }).then(function (h) {
            if (!h.ok || !h.json.url) { toast("Gagal mengunggah gambar.", true); return; }
            if (el("adsGambar")) el("adsGambar").value = h.json.url;
            toast("Gambar terunggah.");
        }).catch(function () { toast("Gagal mengunggah gambar.", true); });
    }

    /* ── Pasang aksi ── */

    function pasangAksi() {
        if (el("adsTambahBtn")) el("adsTambahBtn").addEventListener("click", function () { bukaModal(null); });
        if (el("adsSimpanBtn")) el("adsSimpanBtn").addEventListener("click", simpanIklan);

        if (el("adsGambarUploadBtn")) {
            el("adsGambarUploadBtn").addEventListener("click", function () {
                if (el("adsGambarFile")) el("adsGambarFile").click();
            });
        }
        if (el("adsGambarFile")) {
            el("adsGambarFile").addEventListener("change", function () {
                var f = el("adsGambarFile").files && el("adsGambarFile").files[0];
                if (f) unggahGambar(f);
            });
        }
    }

    document.addEventListener("DOMContentLoaded", function () {
        pasangAksi();

        // Ikut menempel pada switchView supaya data dimuat saat panel dibuka.
        if (typeof window.switchView === "function") {
            var asli = window.switchView;
            window.switchView = function (nama) {
                asli.call(this, nama);
                if (nama === "newsads") muatData();
            };
        }
        document.querySelectorAll("[data-view='newsads']").forEach(function (tautan) {
            tautan.addEventListener("click", function () { setTimeout(muatData, 80); });
        });
    });
})();
