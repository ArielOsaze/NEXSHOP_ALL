/**
 * PEMOTRETAN KTP LANGSUNG DARI KAMERA
 * ====================================
 *
 * Kenapa tidak boleh unggah dari file
 * -----------------------------------
 * Kalau pendaftar boleh memilih berkas dari galeri, dia bisa mengunggah
 * foto KTP orang lain, hasil suntingan, atau gambar dari internet — dan
 * tidak ada cara memastikan kartu itu benar-benar ada di tangannya.
 * Dengan memaksa pemotretan langsung, kartu fisiknya harus benar-benar
 * ada di depan kamera saat mendaftar.
 *
 * Kotak panduan
 * -------------
 * KTP Indonesia berukuran 85,60 × 53,98 mm — rasio 1,586 : 1 (mendatar).
 * Kotak panduan di layar memakai rasio yang sama supaya pendaftar bisa
 * memposisikan kartunya dengan pas. Panduan ini juga memakai sudut-sudut
 * sebagai penanda, bukan garis penuh, supaya wajah dan NIK di kartu tidak
 * tertutup garis.
 *
 * Pemeriksaan kualitas
 * --------------------
 * Sebelum dipakai, foto diperiksa: apakah kartunya terdeteksi, apakah
 * cukup terang, dan apakah tidak buram. Ketiga hal ini yang paling sering
 * membuat verifikasi wajah gagal di tahap berikutnya, jadi lebih baik
 * ditolak di sini dengan pesan yang jelas daripada dibiarkan lolos lalu
 * membingungkan pendaftar.
 */

(function (global) {
    "use strict";

    // Rasio KTP Indonesia (85,60 / 53,98 mm)
    const RASIO_KTP = 85.6 / 53.98; // ≈ 1,586

    const DETEKSI_INTERVAL_MS = 220;
    const AMBANG_TERANG = 55;      // rata-rata kecerahan 0–255
    const AMBANG_BUUR = 42;        // variansi Laplacian (makin kecil makin buram)

    let stream = null;
    let timerDeteksi = null;
    let videoEl = null;
    let kanvasEl = null;
    let onHasil = null;
    let onStatus = null;
    let berjalan = false;

    function log() {
        try { console.log.apply(console, ["[ktp-cam]"].concat([].slice.call(arguments))); } catch (_) {}
    }

    /** Hitung rata-rata kecerahan dan ketajaman (variansi Laplacian). */
    function nilaiKualitas(kanvas) {
        const ctx = kanvas.getContext("2d");
        const { width: w, height: h } = kanvas;
        const data = ctx.getImageData(0, 0, w, h).data;

        let jumlah = 0;
        let total = 0;
        for (let i = 0; i < data.length; i += 4) {
            total += (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
            jumlah += 1;
        }
        const terang = total / Math.max(1, jumlah);

        // Laplacian sederhana: selisih tiap piksel dengan tetangga.
        // Foto tajam punya variasi besar; foto buram hampir rata.
        let jmlLap = 0;
        let jmlLap2 = 0;
        let n = 0;
        for (let y = 1; y < h - 1; y += 2) {
            for (let x = 1; x < w - 1; x += 2) {
                const i = (y * w + x) * 4;
                const kiri = (y * w + x - 1) * 4;
                const kanan = (y * w + x + 1) * 4;
                const atas = ((y - 1) * w + x) * 4;
                const bawah = ((y + 1) * w + x) * 4;
                const c = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
                const l = data[kiri] * 0.299 + data[kiri + 1] * 0.587 + data[kiri + 2] * 0.114;
                const r = data[kanan] * 0.299 + data[kanan + 1] * 0.587 + data[kanan + 2] * 0.114;
                const a = data[atas] * 0.299 + data[atas + 1] * 0.587 + data[atas + 2] * 0.114;
                const b = data[bawah] * 0.299 + data[bawah + 1] * 0.587 + data[bawah + 2] * 0.114;
                const lap = (4 * c) - l - r - a - b;
                jmlLap += lap;
                jmlLap2 += lap * lap;
                n += 1;
            }
        }
        const rata = jmlLap / Math.max(1, n);
        const variansi = (jmlLap2 / Math.max(1, n)) - (rata * rata);

        return { terang, ketajaman: variansi };
    }

    /** Perkirakan tepi kartu dari perubahan kecerahan, untuk memastikan
     *  ada "sesuatu" berbentuk kartu di dalam kotak panduan. */
    function adaKartu(kanvas) {
        const ctx = kanvas.getContext("2d");
        const { width: w, height: h } = kanvas;
        const data = ctx.getImageData(0, 0, w, h).data;

        // Bandingkan kecerahan pinggir (di luar dugaan kartu) dengan tengah.
        const ambil = (x, y) => {
            const i = (Math.floor(y) * w + Math.floor(x)) * 4;
            return data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        };

        let pinggir = 0, pinggirN = 0;
        for (let x = 0; x < w; x += 6) { pinggir += ambil(x, 3); pinggirN++; pinggir += ambil(x, h - 4); pinggirN++; }
        for (let y = 0; y < h; y += 6) { pinggir += ambil(3, y); pinggirN++; pinggir += ambil(w - 4, y); pinggirN++; }

        let tengah = 0, tengahN = 0;
        for (let y = Math.floor(h * 0.3); y < h * 0.7; y += 6) {
            for (let x = Math.floor(w * 0.3); x < w * 0.7; x += 6) { tengah += ambil(x, y); tengahN++; }
        }

        const selisih = Math.abs((tengah / Math.max(1, tengahN)) - (pinggir / Math.max(1, pinggirN)));
        // Kartu biasanya lebih terang daripada latar sekitarnya.
        return selisih > 12;
    }

    function hentikan() {
        berjalan = false;
        if (timerDeteksi) { clearTimeout(timerDeteksi); timerDeteksi = null; }
        if (stream) {
            stream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
            stream = null;
        }
        if (videoEl) videoEl.srcObject = null;
    }

    function lapor(pesan, jenis) {
        if (typeof onStatus === "function") { try { onStatus(pesan, jenis); } catch (_) {} }
    }

    /** Ambil bingkai video yang sudah dipotong sesuai kotak panduan. */
    function potret() {
        const vw = videoEl.videoWidth;
        const vh = videoEl.videoHeight;
        if (!vw || !vh) return null;

        // Hitung kotak panduan terbesar yang muat di dalam bingkai dengan
        // rasio KTP, menyisakan margin supaya kartunya tidak mepet tepi.
        const margin = 0.92;
        let kw = vw * margin;
        let kh = kw / RASIO_KTP;
        if (kh > vh * margin) {
            kh = vh * margin;
            kw = kh * RASIO_KTP;
        }
        const kx = (vw - kw) / 2;
        const ky = (vh - kh) / 2;

        kanvasEl.width = Math.round(kw);
        kanvasEl.height = Math.round(kh);
        kanvasEl.getContext("2d").drawImage(videoEl, kx, ky, kw, kh, 0, 0, kanvasEl.width, kanvasEl.height);
        return kanvasEl;
    }

    async function putaranDeteksi() {
        if (!berjalan) return;

        try {
            const kanvas = potret();
            if (kanvas) {
                const q = nilaiKualitas(kanvas);
                if (q.terang < AMBANG_TERANG) {
                    lapor("Terlalu gelap. Cari tempat yang lebih terang.", "peringatan");
                } else if (q.ketajaman < AMBANG_BUUR) {
                    lapor("Foto kurang tajam. Tahan ponsel dengan mantap.", "peringatan");
                } else if (!adaKartu(kanvas)) {
                    lapor("Kartu belum terlihat. Posisikan KTP memenuhi kotak.", "peringatan");
                } else {
                    lapor("Bagus — tahan sebentar…", "siap");
                }
            }
        } catch (err) {
            log("pemeriksaan gagal:", err && err.message);
        }

        timerDeteksi = setTimeout(putaranDeteksi, DETEKSI_INTERVAL_MS);
    }

    /**
     * Mulai kamera untuk memotret KTP.
     *
     * @param {object} opsi
     *   - video: HTMLVideoElement
     *   - onStatus(pesan, jenis) untuk memberi arahan ke pendaftar
     *   - onHasil(blob) dipanggil setelah foto diambil & lolos pemeriksaan
     */
    async function mulai({ video, onStatus: statusCb, onHasil: hasilCb }) {
        videoEl = video;
        onStatus = statusCb;
        onHasil = hasilCb;
        if (!kanvasEl) kanvasEl = document.createElement("canvas");

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error("Peramban ini tidak mendukung akses kamera.");
        }

        lapor("Meminta izin kamera…", "memuat");
        stream = await navigator.mediaDevices.getUserMedia({
            // Kartu KTP paling jelas dibaca kamera belakang.
            video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false
        });

        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});
        // Tunggu dimensi video benar-benar terbaca sebelum memeriksa.
        for (let i = 0; i < 40 && !videoEl.videoWidth; i++) {
            await new Promise((r) => setTimeout(r, 100));
        }

        berjalan = true;
        lapor("Posisikan KTP memenuhi kotak.", "siap");
        putaranDeteksi();
    }

    /** Ambil foto sekarang (dipanggil tombol). */
    async function ambil() {
        if (!berjalan || !videoEl) return null;
        const kanvas = potret();
        if (!kanvas) return null;

        const q = nilaiKualitas(kanvas);
        if (q.terang < AMBANG_TERANG) {
            return { ok: false, pesan: "Foto terlalu gelap. Cari tempat yang lebih terang lalu coba lagi." };
        }
        if (q.ketajaman < AMBANG_BUUR) {
            return { ok: false, pesan: "Foto kurang tajam. Tahan ponsel dengan mantap lalu coba lagi." };
        }

        const blob = await new Promise((resolve) => kanvas.toBlob((b) => resolve(b), "image/jpeg", 0.9));
        if (!blob) return { ok: false, pesan: "Gagal mengambil foto. Coba lagi." };

        // Dibungkus jadi File supaya bisa dipakai jalur unggahan yang sama.
        const file = new File([blob], `ktp-${Date.now()}.jpg`, { type: "image/jpeg" });
        if (typeof onHasil === "function") { try { onHasil(file, kanvas.toDataURL("image/jpeg", 0.6)); } catch (_) {} }
        return { ok: true, file, blob };
    }

    global.NexShopKtpCamera = { mulai, ambil, hentikan, RASIO_KTP };
})(window);
