// ===========================================================
// RESELLER DASHBOARD (ADMIN)
//
// Mengelola tingkatan, pengajuan (lengkap dengan tinjauan foto KTP KYC),
// dan reseller terdaftar beserta status API Key mereka.
// ===========================================================

let resellerTiers = [];
let resellerLoaded = false;

function rsGetAdminToken() {
    return sessionStorage.getItem("nexshop-admin-token") ||
           localStorage.getItem("nexshop-admin-token") ||
           localStorage.getItem("adminToken") ||
           localStorage.getItem("token") || "";
}

function rsPersen(nilai) {
    const n = Number(nilai) || 0;
    return `${String(n).replace(".", ",")}%`;
}

function rsTanggal(iso) {
    if (!iso) return "-";
    try {
        const d = new Date(iso);
        return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    } catch {
        return "-";
    }
}

function rsTampilkanSetupWarning(pesan) {
    const box = document.getElementById("resellerSetupWarning");
    const teks = document.getElementById("resellerSetupWarningText");
    if (!box || !teks) return;
    teks.textContent = pesan || "Fitur reseller belum di-setup di database. Jalankan migration 008 & 010 di Supabase.";
    box.classList.remove("d-none");
}

function rsSembunyikanSetupWarning() {
    document.getElementById("resellerSetupWarning")?.classList.add("d-none");
}

async function rsFetch(endpoint, options = {}) {
    const token = rsGetAdminToken();
    const headers = { Authorization: `Bearer ${token}`, ...(options.headers || {}) };
    const res = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
    if (res.status === 401) {
        console.warn("rsFetch 401 unauthorized for", endpoint);
        throw new Error("Sesi admin telah berakhir atau token tidak valid. Silakan login ulang.");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        if (data.code === "RESELLER_NOT_SETUP" || res.status === 503) {
            rsTampilkanSetupWarning(data.message);
            const err = new Error(data.message || "Fitur reseller belum di-setup");
            err.notSetup = true;
            throw err;
        }
        throw new Error(data.message || `Request gagal (${res.status})`);
    }
    return data;
}

// ── Tingkatan ────────────────────────────────────────────────────────
async function loadResellerTiers() {
    const body = document.getElementById("resellerTiersBody");
    if (!body) return;

    try {
        resellerTiers = await rsFetch("/reseller/admin/tiers");
        rsSembunyikanSetupWarning();

        if (!Array.isArray(resellerTiers) || resellerTiers.length === 0) {
            body.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-3">Belum ada data tingkatan reseller.</td></tr>`;
            return;
        }

        body.innerHTML = resellerTiers.map((t) => `
            <tr>
                <td class="fw-semibold">${escapeHtml(t.name)}</td>
                <td>
                    <div class="input-group input-group-sm">
                        <input type="number" class="form-control" id="rsTierPct-${t.code}"
                            value="${t.discount_percent}" min="0" max="30" step="0.1">
                        <span class="input-group-text">%</span>
                    </div>
                </td>
                <td class="small text-muted">${escapeHtml(t.description || "-")}<div class="mt-1 fw-semibold text-body-secondary">Syarat: ${escapeHtml(t.eligibility?.requirement || "-")}</div></td>
                <td><span class="badge bg-secondary">${t.jumlah_reseller || 0}</span></td>
                <td>
                    <div class="form-check form-switch m-0">
                        <input class="form-check-input" type="checkbox" id="rsTierActive-${t.code}"
                            ${t.is_active ? "checked" : ""}>
                    </div>
                </td>
                <td>
                    <button class="btn btn-sm btn-primary" data-csp-onclick="simpanTier('${t.code}')">Simpan</button>
                </td>
            </tr>
        `).join("");

        const tertinggi = resellerTiers.filter((t) => t.is_active).reduce((max, t) => Math.max(max, Number(t.discount_percent) || 0), 0);
        document.getElementById("rsStatDiskon").textContent = tertinggi > 0 ? rsPersen(tertinggi) : "-";
    } catch (err) {
        console.error("loadResellerTiers error:", err);
        body.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-3"><i class="bi bi-exclamation-triangle me-1"></i> ${escapeHtml(err.message)}</td></tr>`;
    }
}

async function simpanTier(code) {
    const persenEl = document.getElementById(`rsTierPct-${code}`);
    const activeEl = document.getElementById(`rsTierActive-${code}`);
    const persen = parseFloat(persenEl?.value);
    const is_active = !!activeEl?.checked;

    if (isNaN(persen) || persen < 0 || persen > 30) {
        return showToast("Diskon harus angka 0 sampai 30%", true);
    }

    try {
        const data = await rsFetch(`/reseller/admin/tiers/${encodeURIComponent(code)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ discount_percent: persen, is_active })
        });
        showToast(data.message || "Tingkatan diperbarui");
        loadResellerTiers();
    } catch (err) {
        showToast(err.message, true);
    }
}

// ── Pengajuan (dengan Foto KTP KYC) ──────────────────────────────────
async function loadResellerApplications() {
    const body = document.getElementById("resellerAppBody");
    if (!body) return;
    const filter = document.getElementById("resellerAppFilter")?.value ?? "pending";

    body.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-3"><span class="spinner-border spinner-border-sm me-2"></span>Memuat pengajuan...</td></tr>`;

    try {
        const rows = await rsFetch(`/reseller/admin/applications${filter ? `?status=${encodeURIComponent(filter)}` : ""}`);
        rsSembunyikanSetupWarning();

        document.getElementById("rsStatPending").textContent =
            filter === "pending" ? rows.length : (document.getElementById("rsStatPending")?.textContent || "0");

        if (!Array.isArray(rows) || !rows.length) {
            body.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">Belum ada pengajuan di kategori ini.</td></tr>`;
            return;
        }

        const opsiTier = resellerTiers
            .filter((t) => t.is_active)
            .map((t) => `<option value="${escapeHtml(t.code)}">${escapeHtml(t.name)} (${rsPersen(t.discount_percent)})</option>`)
            .join("");

        body.innerHTML = rows.map((a) => {
            const waHref = `https://wa.me/${String(a.whatsapp || "").replace(/\D/g, "")}`;
            // Data KTP disimpan di cache lalu tombolnya hanya membawa KUNCI,
            // bukan isi datanya. Kalau nama/NIK ditempel langsung ke atribut
            // onclick, nama yang mengandung apostrof (mis. "O'Brien") akan
            // memutus string-nya dan tombolnya berhenti bekerja.
            const ktpKey = `app:${a.id}`;
            simpanKtpKeCache(ktpKey, a.ktp_url, a.fullname, a.nik);
            const ktpBtn = a.ktp_url
                ? `<button class="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1 mt-1" data-csp-onclick="showKtpCached('${escapeHtml(ktpKey)}')">
                       <i class="bi bi-person-badge"></i> Lihat KTP
                   </button>`
                : `<span class="text-muted small d-block mt-1"><i class="bi bi-x-circle me-1"></i>Tanpa KTP</span>`;

            const aksi = a.status === "pending"
                ? `
                    <div class="d-flex flex-column gap-1">
                        <select class="form-select form-select-sm" id="rsAppTier-${a.id}">
                            ${opsiTier || `<option value="silver">Silver</option><option value="gold">Gold</option><option value="platinum">Platinum</option>`}
                        </select>
                        <div class="d-flex gap-1">
                            <button class="btn btn-sm btn-success flex-grow-1" data-csp-onclick="putusanReseller('${a.id}', 'approve')">
                                <i class="bi bi-check-lg"></i> Setujui
                            </button>
                            <button class="btn btn-sm btn-outline-danger" data-csp-onclick="putusanReseller('${a.id}', 'reject')">Tolak</button>
                        </div>
                    </div>`
                : `<span class="badge ${a.status === "approved" ? "bg-success" : "bg-secondary"}">${a.status === "approved" ? "Disetujui" : "Ditolak"}</span>
                   ${a.reviewed_by ? `<div class="text-muted small mt-1">oleh ${escapeHtml(a.reviewed_by)}</div>` : ""}
                   ${a.admin_note ? `<div class="text-muted small">"${escapeHtml(a.admin_note)}"</div>` : ""}`;

            return `
                <tr>
                    <td>
                        <div class="fw-semibold">${escapeHtml(a.fullname)}</div>
                        <div class="text-muted small">${escapeHtml(a.email || "-")}</div>
                        ${a.nik ? `<div class="small text-muted font-monospace"><i class="bi bi-card-heading me-1"></i>NIK: ${escapeHtml(a.nik)}</div>` : ""}
                        ${a.store_name ? `<div class="text-muted small"><i class="bi bi-shop me-1"></i>${escapeHtml(a.store_name)}</div>` : ""}
                        ${ktpBtn}
                    </td>
                    <td><a href="${waHref}" target="_blank" rel="noopener" class="text-decoration-none">
                        <i class="bi bi-whatsapp text-success me-1"></i>${escapeHtml(a.whatsapp)}</a></td>
                    <td class="small">${badgeWajah(a)}</td>
                    <td>
                        <div>${escapeHtml(a.channel || "-")}</div>
                        <div class="text-muted small">${escapeHtml(a.monthly_estimate || "-")}</div>
                    </td>
                    <td class="small" data-csp-style="sf89ca3e588c11b">${escapeHtml(a.note || "-")}</td>
                    <td class="small text-muted">${rsTanggal(a.created_at)}</td>
                    <td>${aksi}</td>
                </tr>
            `;
        }).join("");
    } catch (err) {
        console.error("loadResellerApplications error:", err);
        body.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-3"><i class="bi bi-exclamation-triangle me-1"></i> ${escapeHtml(err.message)}</td></tr>`;
    }
}

// Object URL blob yang sedang ditampilkan. Dilepas tiap modal dibuka ulang
// / ditutup supaya foto KTP tidak menggantung di memori tab admin.
let ktpObjectUrlAktif = null;

// Peta kunci -> data dokumen. Dipakai supaya tombol "Lihat KTP" cukup
// membawa kunci pendek, bukan path berkas + nama + NIK. Selain lebih rapi,
// ini menghindari bug nama bernuansa apostrof (mis. "O'Brien") yang dulu
// memutus string pada atribut onclick sehingga tombolnya mati.
const ktpCache = new Map();

function simpanKtpKeCache(key, ref, nama, nik) {
    if (!key || !ref) return;
    ktpCache.set(String(key), { ref, nama, nik });
}

function showKtpCached(key) {
    const data = ktpCache.get(String(key));
    if (!data) {
        if (typeof showToast === "function") showToast("Data dokumen tidak ditemukan. Muat ulang panel.", "error");
        return;
    }
    return showKtpModal(data.ref, data.nama, data.nik);
}

function lepasKtpObjectUrl() {
    if (ktpObjectUrlAktif) {
        URL.revokeObjectURL(ktpObjectUrlAktif);
        ktpObjectUrlAktif = null;
    }
}

/**
 * Menampilkan foto KTP pendaftar.
 *
 * Dulu fungsi ini cukup menyetel img.src = url, karena berkasnya memang
 * tersimpan di bucket PUBLIK -- siapa pun yang punya URL itu bisa membukanya
 * tanpa login. Sekarang dokumen tersimpan terenkripsi di bucket privat dan
 * hanya bisa diambil lewat GET /api/reseller/admin/kyc-document yang butuh
 * token admin, jadi berkasnya diambil via fetch lalu ditampilkan sebagai
 * blob sementara. Konsekuensinya: tidak ada lagi URL foto KTP yang bisa
 * disalin, dibagikan, atau tertinggal di riwayat browser.
 */
async function showKtpModal(ref, nama, nik) {
    document.getElementById("modalKtpNama").textContent = nama || "-";
    document.getElementById("modalKtpNik").textContent = nik || "-";

    const img = document.getElementById("modalKtpImg");
    const dLink = document.getElementById("modalKtpDownload");

    lepasKtpObjectUrl();
    img.removeAttribute("src");
    img.alt = "Memuat dokumen…";
    if (dLink) {
        dLink.removeAttribute("href");
        dLink.classList.add("disabled");
    }

    const modalEl = document.getElementById("modalKtpPreview");
    if (modalEl) {
        new bootstrap.Modal(modalEl).show();
        // Bebaskan blob begitu modal ditutup.
        modalEl.addEventListener("hidden.bs.modal", lepasKtpObjectUrl, { once: true });
    }

    // Dokumen lama (sebelum enkripsi diaktifkan) masih berupa URL http(s)
    // biasa. Tetap didukung supaya pengajuan lama masih bisa ditinjau.
    if (!String(ref || "").startsWith("kyc:")) {
        img.src = ref;
        img.alt = "Foto KTP " + (nama || "");
        if (dLink) {
            dLink.href = ref;
            dLink.classList.remove("disabled");
        }
        return;
    }

    try {
        const res = await fetch(
            `${API_BASE}/reseller/admin/kyc-document?ref=${encodeURIComponent(ref)}`,
            { headers: { Authorization: `Bearer ${rsGetAdminToken()}` } }
        );

        if (!res.ok) {
            let pesan = "Gagal memuat dokumen (HTTP " + res.status + ")";
            try {
                const err = await res.json();
                if (err && err.message) pesan = err.message;
            } catch (_) {}
            img.alt = pesan;
            if (typeof showToast === "function") showToast(pesan, "error");
            return;
        }

        const blob = await res.blob();
        ktpObjectUrlAktif = URL.createObjectURL(blob);
        img.src = ktpObjectUrlAktif;
        img.alt = "Foto KTP " + (nama || "");
        if (dLink) {
            dLink.href = ktpObjectUrlAktif;
            dLink.download = "KTP-" + String(nama || "pendaftar").replace(/[^A-Za-z0-9]+/g, "-") + ".webp";
            dLink.classList.remove("disabled");
        }
    } catch (err) {
        console.error("showKtpModal:", err);
        img.alt = "Gagal memuat dokumen identitas";
        if (typeof showToast === "function") showToast("Gagal memuat dokumen identitas", "error");
    }
}

/**
 * Badge hasil verifikasi wajah untuk tabel pengajuan.
 *
 * Menampilkan skor kemiripan KTP↔selfie, status liveness, dan tombol untuk
 * melihat foto selfie-nya. Skor ini dihitung di perangkat pendaftar, jadi
 * ditampilkan sebagai BAHAN PERTIMBANGAN admin — bukan bukti yang tidak
 * bisa dipalsukan. Admin tetap yang memutuskan ACC/tolak.
 */
function badgeWajah(a) {
    // Pengajuan lama (sebelum fitur ini ada) tidak punya data wajah.
    if (a.face_match_score === null || a.face_match_score === undefined) {
        return `<span class="text-muted"><i class="bi bi-dash-circle me-1"></i>Belum ada verifikasi wajah</span>`;
    }

    const skor = Number(a.face_match_score);
    const livenessOk = a.face_liveness_passed === true;
    const warna = !livenessOk ? "bg-danger" : skor >= 70 ? "bg-success" : skor >= 50 ? "bg-warning text-dark" : "bg-danger";
    const label = !livenessOk ? "Liveness gagal" : skor >= 70 ? "Cocok" : skor >= 50 ? "Meragukan" : "Tidak cocok";

    let html = `<span class="badge ${warna}">${label}</span>
        <div class="text-muted small mt-1">Skor: <strong>${skor}%</strong></div>`;

    if (livenessOk) {
        html += `<div class="text-success small"><i class="bi bi-check-circle me-1"></i>Gerakan terverifikasi</div>`;
    } else {
        html += `<div class="text-danger small"><i class="bi bi-x-circle me-1"></i>Gerakan tidak lolos</div>`;
    }

    if (a.selfie_url) {
        const kunci = `selfie:${a.id}`;
        simpanKtpKeCache(kunci, a.selfie_url, `Selfie ${a.fullname || ""}`, a.nik);
        html += `<button class="btn btn-sm btn-outline-secondary mt-1" data-csp-onclick="showKtpCached('${escapeHtml(kunci)}')">
                    <i class="bi bi-person-bounding-box"></i> Lihat Selfie
                 </button>`;
    }

    if (a.face_verified_at) {
        html += `<div class="text-muted small mt-1">${rsTanggal(a.face_verified_at)}</div>`;
    }

    return html;
}

async function putusanReseller(id, action) {
    let tierCode = "";
    let adminNote = "";

    if (action === "approve") {
        tierCode = document.getElementById(`rsAppTier-${id}`)?.value || "silver";
        const tier = resellerTiers.find((t) => t.code === tierCode);
        const tierName = tier ? tier.name : tierCode;
        if (!confirm(`Setujui pemohon ini sebagai reseller ${tierName}? Akun API dan diskon akan langsung aktif.`)) return;
    } else {
        const alasan = prompt("Alasan penolakan (opsional, akan terlihat oleh pemohon):", "");
        if (alasan === null) return;
        adminNote = alasan.trim();
    }

    try {
        const data = await rsFetch(`/reseller/admin/applications/${encodeURIComponent(id)}/decision`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action, tier_code: tierCode, admin_note: adminNote })
        });
        showToast(data.message || "Pengajuan diproses");
        loadResellerAll();
    } catch (err) {
        showToast(err.message, true);
    }
}

// ── Reseller terdaftar ───────────────────────────────────────────────
async function loadResellerList() {
    const body = document.getElementById("resellerListBody");
    if (!body) return;

    body.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-3"><span class="spinner-border spinner-border-sm me-2"></span>Memuat daftar reseller...</td></tr>`;

    try {
        const rows = await rsFetch("/reseller/admin/resellers");
        rsSembunyikanSetupWarning();

        document.getElementById("rsStatAktif").textContent = rows.filter((r) => r.reseller_status === "approved").length;
        document.getElementById("rsStatBeku").textContent = rows.filter((r) => r.reseller_status === "suspended").length;

        if (!Array.isArray(rows) || !rows.length) {
            body.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">Belum ada reseller terdaftar.</td></tr>`;
            return;
        }

        body.innerHTML = rows.map((r) => {
            const opsi = resellerTiers
                .map((t) => `<option value="${escapeHtml(t.code)}" ${r.reseller_tier === t.code ? "selected" : ""}>${escapeHtml(t.name)} (${rsPersen(t.discount_percent)})</option>`)
                .join("");
            const dibekukan = r.reseller_status === "suspended";
            const apiBadge = r.api_info
                ? `<div class="small text-success mt-1"><i class="bi bi-key-fill me-1"></i>API Key Aktif (${r.api_info.total_requests || 0} req)</div>`
                : `<div class="small text-muted mt-1"><i class="bi bi-key me-1"></i>Belum dibuat</div>`;

            return `
                <tr>
                    <td class="fw-semibold">${escapeHtml(r.fullname || "-")}</td>
                    <td class="small">
                        <div>${escapeHtml(r.email || "-")}</div>
                        ${apiBadge}
                    </td>
                    <td class="small">${kolomKontakKyc(r)}</td>
                    <td><select class="form-select form-select-sm" id="rsUserTier-${r.id}">${opsi || `<option value="silver">Silver</option>`}</select></td>
                    <td class="small text-muted">${rsTanggal(r.reseller_since)}</td>
                    <td><span class="badge ${dibekukan ? "bg-warning text-dark" : "bg-success"}">${dibekukan ? "Dibekukan" : "Aktif"}</span></td>
                    <td>
                        <div class="d-flex gap-1 flex-wrap">
                            <button class="btn btn-sm btn-primary" data-csp-onclick="simpanTierReseller('${r.id}')">Simpan tier</button>
                            <button class="btn btn-sm btn-outline-${dibekukan ? "success" : "warning"}"
                                data-csp-onclick="ubahStatusReseller('${r.id}', '${dibekukan ? "approved" : "suspended"}')">
                                ${dibekukan ? "Aktifkan" : "Bekukan"}
                            </button>
                            <button class="btn btn-sm btn-outline-danger" data-csp-onclick="ubahStatusReseller('${r.id}', 'none')">Cabut</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join("");
    } catch (err) {
        console.error("loadResellerList error:", err);
        body.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-3"><i class="bi bi-exclamation-triangle me-1"></i> ${escapeHtml(err.message)}</td></tr>`;
    }
}

/**
 * Kolom "Kontak & KYC" pada daftar reseller terdaftar.
 *
 * Nomor WhatsApp, NIK, dan tombol foto KTP diambil dari pengajuan KYC
 * pendaftar (lihat listResellers di backend). Sebelumnya data ini hanya
 * ada di panel Pengajuan, dan panel itu defaultnya menyaring status
 * "pending" — begitu pengajuan disetujui, barisnya hilang dan admin tidak
 * punya cara cepat untuk melihat lagi identitas reseller yang sudah aktif.
 */
function kolomKontakKyc(r) {
    const kyc = r.kyc;
    if (!kyc || (!kyc.whatsapp && !kyc.nik && !kyc.ktp_url)) {
        return `<span class="text-muted"><i class="bi bi-dash-circle me-1"></i>Data KYC tidak tersedia</span>`;
    }

    const waDigits = String(kyc.whatsapp || "").replace(/\D/g, "");
    const wa = waDigits
        ? `<a href="https://wa.me/${waDigits}" target="_blank" rel="noopener" class="text-decoration-none d-block">
               <i class="bi bi-whatsapp text-success me-1"></i>${escapeHtml(kyc.whatsapp)}
           </a>`
        : `<span class="text-muted d-block"><i class="bi bi-whatsapp me-1"></i>WA tidak ada</span>`;

    const nik = kyc.nik
        ? `<div class="text-muted font-monospace small"><i class="bi bi-card-heading me-1"></i>${escapeHtml(kyc.nik)}</div>`
        : "";

    const ktpKey = `res:${r.id}`;
    simpanKtpKeCache(ktpKey, kyc.ktp_url, kyc.fullname || r.fullname, kyc.nik);
    const ktp = kyc.ktp_url
        ? `<button class="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1 mt-1"
                data-csp-onclick="showKtpCached('${escapeHtml(ktpKey)}')">
               <i class="bi bi-person-badge"></i> Lihat KTP
           </button>`
        : `<div class="text-muted small mt-1"><i class="bi bi-x-circle me-1"></i>Tanpa KTP</div>`;

    return wa + nik + ktp;
}

async function simpanTierReseller(id) {
    const tierCode = document.getElementById(`rsUserTier-${id}`)?.value;
    if (!tierCode) return;
    try {
        const data = await rsFetch(`/reseller/admin/resellers/${encodeURIComponent(id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tier_code: tierCode })
        });
        showToast(data.message || "Tingkatan reseller diperbarui");
        loadResellerList();
    } catch (err) {
        showToast(err.message, true);
    }
}

async function ubahStatusReseller(id, status) {
    const pesan = {
        approved: "Aktifkan kembali reseller ini?",
        suspended: "Bekukan reseller ini? Harga khususnya langsung berhenti berlaku.",
        none: "Cabut status reseller ini sepenuhnya? Dia balik jadi pembeli biasa."
    };
    if (!confirm(pesan[status] || "Ubah status reseller ini?")) return;

    try {
        const data = await rsFetch(`/reseller/admin/resellers/${encodeURIComponent(id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status })
        });
        showToast(data.message || "Status reseller diperbarui");
        loadResellerList();
    } catch (err) {
        showToast(err.message, true);
    }
}

async function loadResellerAll() {
    try {
        await loadResellerTiers();
    } catch (e) {
        console.error("loadResellerTiers failed in loadResellerAll:", e);
    }
    try {
        await Promise.all([loadResellerApplications(), loadResellerList()]);
    } catch (e) {
        console.error("loadResellerApplications / loadResellerList failed:", e);
    }
    resellerLoaded = true;
}

window.loadResellerAll = loadResellerAll;
window.loadResellerApplications = loadResellerApplications;
window.loadResellerList = loadResellerList;
window.showKtpModal = showKtpModal;
window.showKtpCached = showKtpCached;
window.simpanTier = simpanTier;
window.putusanReseller = putusanReseller;
window.simpanTierReseller = simpanTierReseller;
window.ubahStatusReseller = ubahStatusReseller;
