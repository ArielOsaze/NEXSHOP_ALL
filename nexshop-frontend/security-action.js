/* Halaman /security/<id> — memvalidasi tautan keamanan dari notifikasi login.
 *
 * Aturan yang dijaga:
 * - ID pendek dibaca dari pathname, TIDAK pernah dari query string yang bisa
 *   ikut ke-log/terkirim ke pihak lain.
 * - Halaman hanya MENAMPILKAN konteks; token baru dipakai setelah user klik
 *   tombol (POST /api/auth/security-action/<id>/consume).
 * - Token kedaluwarsa/sudah dipakai/invalid ditangani terpisah dengan pesan
 *   yang jelas, tanpa membocorkan apakah ID itu pernah ada.
 */
(function () {
    "use strict";

    const API_BASE = (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
        ? (window.location.port === "3000" ? "/api" : "http://localhost:3000/api")
        : "/api";

    const introEl = document.getElementById("securityIntro");
    const contextEl = document.getElementById("securityContext");
    const statusEl = document.getElementById("securityStatus");
    const actionsEl = document.getElementById("securityActions");
    const secureBtn = document.getElementById("secureAccountBtn");
    const dismissBtn = document.getElementById("dismissBtn");

    function setStatus(message, isError = false) {
        if (!statusEl) return;
        statusEl.textContent = message || "";
        statusEl.classList.toggle("is-error", Boolean(isError));
    }

    function readActionId() {
        const path = window.location.pathname.replace(/\/+$/, "");
        const match = path.match(/\/security\/([A-Za-z0-9_-]{8,64})$/);
        return match ? match[1] : "";
    }

    function formatWib(iso) {
        if (!iso) return "tidak tersedia";
        try {
            return new Intl.DateTimeFormat("id-ID", {
                timeZone: "Asia/Jakarta",
                day: "2-digit", month: "long", year: "numeric",
                hour: "2-digit", minute: "2-digit", hour12: false
            }).format(new Date(iso)) + " WIB";
        } catch (_) {
            return "tidak tersedia";
        }
    }

    function renderContext(context) {
        if (!contextEl) return;
        if (!context || (!context.device && !context.location && !context.time)) {
            contextEl.classList.add("hidden");
            return;
        }
        const rows = [
            ["Waktu", formatWib(context.time)],
            ["Perangkat", context.device || "tidak terdeteksi"],
            ["Lokasi", context.location || "tidak terdeteksi"]
        ];
        contextEl.innerHTML = `<h2 class="security-context-title">Detail login yang terdeteksi</h2>` +
            `<dl class="security-context-list">` +
            rows.map(([label, value]) =>
                `<div><dt>${label}</dt><dd>${String(value).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]))}</dd></div>`
            ).join("") +
            `</dl>`;
        contextEl.classList.remove("hidden");
    }

    async function inspect(actionId) {
        const response = await fetch(`${API_BASE}/auth/security-action/${encodeURIComponent(actionId)}`, {
            headers: { Accept: "application/json" }
        });
        const data = await response.json().catch(() => ({}));
        return { ok: response.ok, status: response.status, data };
    }

    async function consume(actionId) {
        const response = await fetch(`${API_BASE}/auth/security-action/${encodeURIComponent(actionId)}/consume`, {
            method: "POST",
            headers: { "Content-Type": "application/json" }
        });
        const data = await response.json().catch(() => ({}));
        return { ok: response.ok, status: response.status, data };
    }

    async function init() {
        const actionId = readActionId();
        if (!actionId) {
            introEl.textContent = "Tautan keamanan tidak lengkap.";
            setStatus("Buka tautan persis seperti yang ada di pesan WhatsApp NexShop.", true);
            return;
        }

        let result;
        try {
            result = await inspect(actionId);
        } catch (_) {
            introEl.textContent = "Tidak dapat terhubung ke server.";
            setStatus("Periksa koneksi internet kamu lalu muat ulang halaman ini.", true);
            return;
        }

        if (!result.ok) {
            introEl.textContent = "Tautan keamanan tidak dapat digunakan.";
            setStatus(result.data.message || "Tautan keamanan tidak valid.", true);
            return;
        }

        introEl.textContent = "Kami menemukan aktivitas login berikut pada akun kamu. Kalau ini bukan kamu, ganti password sekarang.";
        renderContext(result.data.context);

        if (result.data.user?.isStaffAccount) {
            setStatus("Akun ini terdaftar sebagai akun staff/admin NexShop.", false);
        }

        actionsEl.classList.remove("hidden");

        secureBtn.addEventListener("click", async () => {
            secureBtn.disabled = true;
            dismissBtn.disabled = true;
            setStatus("Menyiapkan penggantian password…");
            try {
                const consumed = await consume(actionId);
                if (!consumed.ok) {
                    setStatus(consumed.data.message || "Tautan keamanan tidak dapat dipakai.", true);
                    secureBtn.disabled = false;
                    dismissBtn.disabled = false;
                    return;
                }
                setStatus("Akun diamankan. Mengalihkan ke halaman ganti password…");
                window.location.assign(consumed.data.resetUrl);
            } catch (_) {
                setStatus("Gagal terhubung ke server. Coba lagi.", true);
                secureBtn.disabled = false;
                dismissBtn.disabled = false;
            }
        });

        dismissBtn.addEventListener("click", () => {
            setStatus("Baik. Kalau bukan kamu yang login, segera kembali ke tautan ini dan ganti password.");
            actionsEl.classList.add("hidden");
        });
    }

    init();
})();
