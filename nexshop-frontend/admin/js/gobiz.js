/* Panel GoBiz di dashboard admin.
 *
 * Status koneksi bisa dibaca tanpa PIN. Setiap PERUBAHAN (kirim OTP,
 * verifikasi, putus sesi, cocokkan pembayaran) meminta Security PIN admin
 * lewat withAdminPin() — PIN tidak lagi diminta saat panel dibuka.
 */
(function () {
    "use strict";

    var otpToken = "";
    var deviceId = "";
    var phone = "";
    var sudahMuat = false;

    function el(id) { return document.getElementById(id); }
    function teks(id, nilai) { var e = el(id); if (e) e.textContent = nilai; }

    function pesanConnect(t, jenis) {
        var e = el("gobizConnectMsg");
        if (!e) return;
        e.textContent = t || "";
        e.className = "small mt-2 " + (jenis === "ok" ? "text-success" : jenis === "err" ? "text-danger" : "text-muted");
    }

    function toast(t, galat) {
        if (typeof showToast === "function") showToast(t, !!galat);
    }

    async function baca(res) {
        var data = await res.json().catch(function () { return {}; });
        if (!res.ok) throw new Error(data.message || "Permintaan gagal (" + res.status + ")");
        return data;
    }

    function tanggal(iso) {
        if (!iso) return "—";
        var d = new Date(iso);
        if (isNaN(d.getTime())) return String(iso);
        return d.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
    }

    function render(d) {
        var on = !!d.connected;
        var badge = el("gobizBadge");
        if (badge) {
            badge.textContent = on ? "Terhubung" : "Belum terhubung";
            badge.className = "badge " + (on ? "bg-success" : "bg-secondary");
        }
        teks("gobizPhone", d.phone || "—");
        teks("gobizOutlet", d.outlet || "—");
        teks("gobizMerchant", d.merchant_id || "—");
        teks("gobizExpiry", on ? tanggal(d.expires_at) : "—");

        if (el("gobizDisconnect")) el("gobizDisconnect").disabled = !on;
        if (el("gobizConnect")) el("gobizConnect").textContent = on ? "Hubungkan ulang" : "Hubungkan";
    }

    async function muat() {
        try {
            var res = await apiFetch("/gobiz/status", { background: true });
            render(await baca(res));
            sudahMuat = true;
        } catch (e) {
            if (e && e.message === "unauthorized") return;
            var badge = el("gobizBadge");
            if (badge) { badge.textContent = "Gagal memuat"; badge.className = "badge bg-danger"; }
            teks("gobizPollResult", e.message || "Gagal memuat status GoBiz.");
        }
    }

    async function kirimOtp() {
        var nomor = (el("gobizPhoneInput")?.value || "").trim();
        if (!/^0?8\d{7,13}$/.test(nomor.replace(/[\s-]/g, ""))) {
            pesanConnect("Nomor HP tidak valid. Contoh: 08xxxxxxxxxx", "err");
            return;
        }
        var tombol = el("gobizSendOtp");
        if (tombol) tombol.disabled = true;
        pesanConnect("Meminta OTP…");
        try {
            var d = await withAdminPin(function (pin) {
                return apiFetch("/gobiz/request-otp", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ phone: nomor, security_pin: pin })
                }).then(baca);
            }, "menghubungkan GoBiz");
            otpToken = d.otpToken || d.otp_token || "";
            deviceId = d.deviceId || d.device_id || "";
            phone = nomor;
            el("gobizOtpRow")?.classList.remove("d-none");
            pesanConnect("Kode OTP dikirim. Masukkan 6 digit dari GoBiz.", "ok");
            el("gobizOtpInput")?.focus();
        } catch (e) {
            pesanConnect(e.message || "Gagal meminta OTP.", "err");
        } finally {
            if (tombol) tombol.disabled = false;
        }
    }

    async function verifikasiOtp() {
        var otp = (el("gobizOtpInput")?.value || "").trim();
        if (!/^\d{4,6}$/.test(otp)) {
            pesanConnect("Masukkan kode OTP yang valid.", "err");
            return;
        }
        var tombol = el("gobizVerifyOtp");
        if (tombol) tombol.disabled = true;
        pesanConnect("Memverifikasi…");
        try {
            await withAdminPin(function (pin) {
                return apiFetch("/gobiz/verify-otp", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ phone: phone, otp: otp, otpToken: otpToken, deviceId: deviceId, security_pin: pin })
                }).then(baca);
            }, "menghubungkan GoBiz");
            pesanConnect("GoBiz terhubung.", "ok");
            toast("GoBiz terhubung");
            el("gobizConnectCard")?.classList.add("d-none");
            if (el("gobizOtpInput")) el("gobizOtpInput").value = "";
            if (el("gobizPhoneInput")) el("gobizPhoneInput").value = "";
            await muat();
        } catch (e) {
            pesanConnect(e.message || "Verifikasi OTP gagal.", "err");
        } finally {
            if (tombol) tombol.disabled = false;
        }
    }

    async function putuskan() {
        if (!confirm("Putuskan sesi GoBiz? Pencocokan pembayaran otomatis akan berhenti sampai dihubungkan lagi.")) return;
        var tombol = el("gobizDisconnect");
        if (tombol) tombol.disabled = true;
        try {
            await withAdminPin(function (pin) {
                return apiFetch("/gobiz/session", {
                    method: "DELETE",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ security_pin: pin })
                }).then(baca);
            }, "memutus sesi GoBiz");
            toast("Sesi GoBiz diputus");
            await muat();
        } catch (e) {
            toast(e.message || "Gagal memutus sesi", true);
        } finally {
            if (tombol) tombol.disabled = false;
        }
    }

    async function cocokkan() {
        var tombol = el("gobizPoll");
        if (tombol) tombol.disabled = true;
        var hasil = el("gobizPollResult");
        if (hasil) hasil.textContent = "Mencocokkan…";
        try {
            var d = await withAdminPin(function (pin) {
                return apiFetch("/gobiz/poll", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ menit: 120, security_pin: pin })
                }).then(baca);
            }, "mencocokkan pembayaran GoBiz");
            if (hasil) {
                hasil.className = "small mt-3 text-success";
                hasil.textContent = "Selesai. " + (d.dicocokkan ?? d.matched ?? 0) + " pembayaran dicocokkan" +
                    (d.diperiksa != null ? " dari " + d.diperiksa + " transaksi" : "") + ".";
            }
            toast("Pencocokan selesai");
        } catch (e) {
            if (hasil) { hasil.className = "small mt-3 text-danger"; hasil.textContent = e.message || "Gagal mencocokkan."; }
        } finally {
            if (tombol) tombol.disabled = false;
        }
    }

    function pasang() {
        el("gobizRefresh")?.addEventListener("click", muat);
        el("gobizConnect")?.addEventListener("click", function () {
            el("gobizConnectCard")?.classList.remove("d-none");
            el("gobizPhoneInput")?.focus();
        });
        el("gobizSendOtp")?.addEventListener("click", kirimOtp);
        el("gobizVerifyOtp")?.addEventListener("click", verifikasiOtp);
        el("gobizDisconnect")?.addEventListener("click", putuskan);
        el("gobizPoll")?.addEventListener("click", cocokkan);
        el("gobizOtpInput")?.addEventListener("keydown", function (e) {
            if (e.key === "Enter") verifikasiOtp();
        });
    }

    // Dipanggil dari switchView() saat menu GoBiz dibuka.
    window.muatGobiz = function () {
        if (!sudahMuat) muat();
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", pasang);
    } else {
        pasang();
    }
})();
