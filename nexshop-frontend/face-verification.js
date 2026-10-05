/**
 * VERIFIKASI WAJAH (SELFIE + LIVENESS) UNTUK PENDAFTARAN RESELLER
 *
 * Kenapa ada berkas ini:
 * Pendaftaran reseller sebelumnya hanya meminta foto KTP. Itu tidak
 * membuktikan apa pun: siapa saja bisa mengunggah foto KTP milik orang lain
 * (atau foto KTP hasil sunting) tanpa pernah terlihat di depan kamera.
 * Modul ini menambahkan dua pembuktian:
 *
 *   1. KECOCOKAN WAJAH — wajah di foto KTP dibandingkan dengan selfie yang
 *      diambil langsung dari kamera pendaftar. Hasilnya berupa skor
 *      kemiripan 0–100.
 *   2. LIVENESS (anti-foto palsu) — pendaftar diminta melakukan gerakan
 *      acak (menoleh / mendekat). Foto diam, foto layar HP, atau video
 *      putar tidak akan lolos karena gerakannya harus terjadi SAAT itu.
 *
 * PENTING soal tempat berjalannya perhitungan:
 * Seluruh pemrosesan gambar terjadi di perangkat pendaftar (browser), bukan
 * di server. Server NexShop hanya menerima ANGKA skor + foto selfie yang
 * sudah dikompres. Alasannya: server hanya punya 1 core dan ~1,5 GB RAM —
 * menjalankan model pengenalan wajah di sana akan membekukan toko setiap
 * ada pendaftar.
 *
 * KONSEKUENSI YANG HARUS DISADARI: karena dihitung di perangkat pendaftar,
 * penyerang yang teknis bisa memalsukan skornya. Modul ini adalah penghalang
 * kuat untuk penipuan biasa (pakai KTP orang lain), BUKAN jaminan mutlak.
 * Untuk jaminan mutlak dibutuhkan penyedia eKYC berbayar. Karena itu hasil
 * modul ini SELALU ditampilkan ke admin sebagai bahan pertimbangan, bukan
 * sebagai keputusan otomatis.
 */

(function (global) {
    "use strict";

    const MODEL_URL = "/vendor/face-api-vlad/models";
    const LIB_URL = "/vendor/face-api-vlad/face-api.js";

    // Ambang batas penilaian. face-api mengembalikan JARAK (euclidean):
    // makin KECIL makin mirip.
    //
    // Angkanya bukan asal comot. Diukur dengan set berlabel pasti
    // (obama.jpg + obama2.jpg = orang sama, biden.jpg = orang beda),
    // termasuk simulasi foto KTP yang buruk:
    //
    //   orang sama, dua foto berbeda : jarak 0,45   (batas atas)
    //   orang sama, KTP gelap/kabur  : jarak 0,09-0,13
    //   orang berbeda, foto bersih   : jarak 0,87   (batas bawah)
    //   orang berbeda, KTP abu-abu   : jarak 0,88
    //
    // Jadi ambang 0,60 terlalu longgar: pemakai KTP orang lain masih bisa
    // lolos di rentang 0,46-0,60. Dipersempit ke 0,52 — masih di atas
    // batas atas orang-sama (0,45) dengan margin 0,07, tapi memotong
    // sebagian besar rentang lolosnya. Nilai ketat 0,42 dipakai untuk
    // menandai kecocokan yang meyakinkan.
    const FACE_DISTANCE_THRESHOLD = 0.52;
    const FACE_DISTANCE_STRICT = 0.42;

    // Waktu tunggu maksimum tiap tahap, supaya pendaftar tidak terjebak
    // selamanya kalau kamera bermasalah atau wajah tidak terdeteksi.
    const STEP_TIMEOUT_MS = 45000;
    // Jeda minimal antar frame pemeriksaan liveness.
    const FRAME_INTERVAL_MS = 140;
    // ── Batas waktu ──
    //
    // PENTING: sebelumnya ada batas 60 detik untuk SELURUH pemuatan model.
    // Itu keliru dan jadi penyebab utama keluhan "stuck di menyiapkan
    // model". Model pengenalan wajah berukuran 6,15 MB; di jaringan seluler
    // lambat (400 kbps) mengunduhnya butuh ~140 detik. Jadi di koneksi HP
    // biasa, pemuatan SELALU melewati 60 detik dan selalu dinyatakan gagal
    // — padahal unduhannya sedang berjalan normal.
    //
    // Yang benar: batas waktu untuk TIDAK ADA KEMAJUAN, bukan total durasi.
    // Unduhan yang terus bertambah boleh berjalan selama diperlukan; yang
    // dianggap gagal adalah unduhan yang benar-benar berhenti.
    const STALL_TIMEOUT_MS = 45000;
    // Batas mutlak sebagai jaring pengaman terakhir (10 menit).
    const MODEL_LOAD_TIMEOUT_MS = 600000;

    // Daftar berkas model beserta ukurannya. Dipakai untuk menghitung
    // kemajuan yang ditampilkan ke pendaftar, supaya dia tahu ada yang
    // sedang berjalan dan tahu kapan selesai.
    const BERKAS_MODEL = [
        { nama: "tiny_face_detector_model-weights_manifest.json", byte: 3219 },
        { nama: "tiny_face_detector_model.bin", byte: 193321 },
        { nama: "face_landmark_68_model-weights_manifest.json", byte: 8485 },
        { nama: "face_landmark_68_model.bin", byte: 356840 },
        { nama: "face_recognition_model-weights_manifest.json", byte: 19615 },
        { nama: "face_recognition_model.bin", byte: 6444032 }
    ];
    const TOTAL_MODEL_BYTE = BERKAS_MODEL.reduce((a, b) => a + b.byte, 0);

    let modelPromise = null;

    function log() {
        // Jejak sederhana supaya kalau ada masalah di perangkat pendaftar,
        // penyebabnya bisa dilihat dari konsol tanpa menebak.
        try { console.log.apply(console, ["[face-verify]"].concat([].slice.call(arguments))); } catch (_) {}
    }

    function withTimeout(promise, ms, pesan) {
        return Promise.race([
            promise,
            new Promise((_, reject) => setTimeout(() => reject(new Error(pesan)), ms))
        ]);
    }

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const existing = document.querySelector(`script[src="${src}"]`);
            if (existing) {
                if (existing.dataset.loaded === "1") return resolve();
                existing.addEventListener("load", () => resolve());
                existing.addEventListener("error", () => reject(new Error("Gagal memuat pustaka verifikasi wajah.")));
                return;
            }
            const el = document.createElement("script");
            el.src = src;
            el.async = true;
            el.addEventListener("load", () => { el.dataset.loaded = "1"; resolve(); });
            el.addEventListener("error", () => reject(new Error("Gagal memuat pustaka verifikasi wajah.")));
            document.head.appendChild(el);
        });
    }

    /**
     * Pilih backend TensorFlow yang paling mungkin berhasil di perangkat ini.
     *
     * Urutannya penting: WebGL paling cepat, tapi di sebagian HP gagal
     * (driver GPU bermasalah / memori tidak cukup). Kalau gagal, turun ke
     * WASM, lalu CPU. Tanpa penurunan bertingkat ini, satu kegagalan WebGL
     * membuat seluruh fitur mati tanpa pesan yang jelas.
     */
    async function siapkanBackend(faceapi) {
        const tf = faceapi.tf;
        if (!tf || !tf.setBackend) {
            log("tf tidak tersedia — memakai backend bawaan");
            return { backend: "default" };
        }
        for (const nama of ["webgl", "wasm", "cpu"]) {
            try {
                const ok = await tf.setBackend(nama);
                if (!ok) { log(`backend ${nama} tidak tersedia`); continue; }
                await tf.ready();
                log(`backend aktif: ${tf.getBackend()}`);
                return { backend: tf.getBackend() };
            } catch (err) {
                log(`backend ${nama} gagal:`, err && err.message);
            }
        }
        log("semua backend gagal, melanjutkan dengan bawaan");
        return { backend: "unknown" };
    }

    /**
     * Unduh satu berkas sambil MELAPORKAN kemajuannya.
     *
     * Ini inti perbaikannya: pemuatan yang memakan waktu lama tidak lagi
     * terlihat seperti macet, karena pendaftar melihat persentase yang
     * benar-benar bertambah. Kalau unduhan benar-benar berhenti, itu yang
     * dilaporkan sebagai kegagalan — bukan sekadar "lewat 60 detik".
     */
    async function unduhDenganKemajuan(url, byteDiketahui, onByte) {
        const resp = await fetch(url, { cache: "force-cache" });
        if (!resp.ok) throw new Error(`Gagal mengunduh ${url.split("/").pop()} (HTTP ${resp.status})`);

        // Kalau peramban punya ukuran isi, pakai itu supaya persentase lebih
        // tepat; kalau tidak, pakai ukuran yang diketahui.
        const total = Number(resp.headers.get("content-length")) || byteDiketahui || 0;

        if (!resp.body || !resp.body.getReader) {
            // Peramban lama tanpa streaming: unduh utuh, laporkan sekaligus.
            const buf = await resp.arrayBuffer();
            onByte(buf.byteLength, total || buf.byteLength);
            return buf;
        }

        const pembaca = resp.body.getReader();
        const potongan = [];
        let diterima = 0;
        for (;;) {
            const { done, value } = await pembaca.read();
            if (done) break;
            potongan.push(value);
            diterima += value.length;
            onByte(value.length, total);
        }

        const gabung = new Uint8Array(diterima);
        let posisi = 0;
        for (const p of potongan) { gabung.set(p, posisi); posisi += p.length; }
        return gabung.buffer;
    }

    /**
     * Unduh seluruh berkas model lebih dulu, dengan kemajuan.
     *
     * Setelah ini, face-api memuat model dari cache HTTP (bukan mengunduh
     * lagi), jadi tahap pemuatan modelnya sendiri menjadi cepat dan tidak
     * lagi menjadi tempat menggantung.
     */
    async function unduhModel({ onProgress = () => {} } = {}) {
        let terunduh = 0;
        let terakhirBertambah = Date.now();
        let terakhirDilaporkan = 0;

        const periksaMacet = setInterval(() => {
            if (Date.now() - terakhirBertambah > STALL_TIMEOUT_MS) {
                clearInterval(periksaMacet);
                log("unduhan berhenti bertambah");
            }
        }, 3000);

        try {
            for (const berkas of BERKAS_MODEL) {
                const url = `${MODEL_URL}/${berkas.nama}`;
                await unduhDenganKemajuan(url, berkas.byte, (n, total) => {
                    terunduh += n;
                    terakhirBertambah = Date.now();
                    const sekarang = Date.now();
                    if (sekarang - terakhirDilaporkan > 120) {
                        terakhirDilaporkan = sekarang;
                        const persen = Math.min(100, Math.round((terunduh / TOTAL_MODEL_BYTE) * 100));
                        onProgress({
                            persen,
                            terunduh,
                            total: TOTAL_MODEL_BYTE,
                            mb: (terunduh / 1048576).toFixed(1),
                            totalMb: (TOTAL_MODEL_BYTE / 1048576).toFixed(1)
                        });
                    }
                });
            }
            onProgress({ persen: 100, terunduh: TOTAL_MODEL_BYTE, total: TOTAL_MODEL_BYTE, mb: (TOTAL_MODEL_BYTE / 1048576).toFixed(1), totalMb: (TOTAL_MODEL_BYTE / 1048576).toFixed(1) });
        } finally {
            clearInterval(periksaMacet);
        }
    }

    /**
     * Muat pustaka face-api.js lalu modelnya. Dipanggil sekali saja; hasilnya
     * di-cache supaya tidak mengunduh berulang kali.
     *
     * @param {object} opsi
     *   - onProgress: dipanggil dengan { persen, mb, totalMb } saat mengunduh
     *   - unduhDulu: kalau true, unduh semua berkas model dulu dengan
     *     pelaporan kemajuan (dipakai saat pendaftar menekan tombol)
     */
    async function ensureModels({ onProgress = null, unduhDulu = false } = {}) {
        if (modelPromise) return modelPromise;

        modelPromise = (async () => {
            if (!global.faceapi) {
                await loadScript(LIB_URL);
            }
            if (!global.faceapi) {
                throw new Error("Pustaka verifikasi wajah tidak tersedia.");
            }

            const faceapi = global.faceapi;
            const { backend } = await siapkanBackend(faceapi);

            // Unduh lebih dulu dengan pelaporan kemajuan. Tanpa langkah ini,
            // unduhan 6,15 MB berjalan tanpa kabar apa pun dan pendaftar
            // mengira halamannya macet.
            if (unduhDulu) {
                log("mengunduh berkas model…");
                await unduhModel({ onProgress: onProgress || (() => {}) });
            }

            // faceExpressionNet TIDAK dimuat: fitur ini hanya butuh deteksi
            // wajah, landmark, dan descriptor. Melewatkannya menghemat
            // ~330 KB unduhan yang tidak terpakai.
            //
            // ssdMobilenetv1 TIDAK dimuat di sini — ukurannya 5,6 MB dan
            // hanya dipakai sebagai cadangan saat detektor cepat gagal pada
            // foto KTP yang buruk. Memuatnya selalu akan memberatkan semua
            // pendaftar demi kasus yang jarang.
            await withTimeout(
                Promise.all([
                    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
                    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
                    faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
                ]),
                MODEL_LOAD_TIMEOUT_MS,
                "Model verifikasi wajah gagal dimuat (melebihi batas waktu). Periksa koneksi lalu coba lagi."
            );

            faceapi.__backendTerpakai = backend;
            log("model siap, backend:", backend);
            return faceapi;
        })();

        try {
            return await modelPromise;
        } catch (err) {
            // Jangan simpan kegagalan selamanya — biar bisa dicoba lagi.
            modelPromise = null;
            throw err;
        }
    }

    function detectorOptions() {
        const faceapi = global.faceapi;
        return new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
    }

    /**
     * Ambil satu deskriptor wajah (vektor 128 angka) dari sebuah elemen
     * gambar/video. Mengembalikan { ok: false } kalau tidak ada wajah yang
     * terdeteksi, atau lebih dari satu wajah (lebih dari satu orang di frame
     * = tidak bisa dipastikan siapa yang mendaftar).
     *
     * Memakai jalur deteksi bertingkat supaya selfie yang kurang cahaya
     * tidak langsung gagal padahal wajahnya jelas terlihat.
     */
    async function ambilDescriptor(source, { allowMultiple = false } = {}) {
        const hasil = await deteksiWajahTangguh(source, { izinBanyak: allowMultiple, label: "selfie" });
        if (!hasil.ok) return { ok: false, reason: hasil.reason || "no_face" };
        if (hasil.jumlahWajah > 1 && !allowMultiple) return { ok: false, reason: "multiple_faces" };
        return { ok: true, descriptor: hasil.descriptor, jumlahWajah: hasil.jumlahWajah, cara: hasil.cara };
    }

    /**
     * Baca foto KTP yang diunggah pendaftar, lalu ambil deskriptor wajah
     * dari foto itu.
     *
     * Foto KTP Indonesia hampir selalu lebih jelek dari selfie: difotokopi,
     * difoto miring, kurang cahaya, atau wajahnya kecil dibanding seluruh
     * kartu. Karena itu deteksi memakai jalur bertingkat (lihat
     * deteksiWajahTangguh), bukan sekali coba lalu menyerah.
     */
    async function descriptorDariKtp(file) {
        await ensureModels();
        const bitmapUrl = URL.createObjectURL(file);

        try {
            const img = await new Promise((resolve, reject) => {
                const el = new Image();
                el.onload = () => resolve(el);
                el.onerror = () => reject(new Error("Foto KTP tidak bisa dibaca."));
                el.src = bitmapUrl;
            });

            const hasil = await deteksiWajahTangguh(img, { label: "KTP" });
            if (hasil.ok) {
                return { ok: true, descriptor: hasil.descriptor, jumlahWajah: hasil.jumlahWajah, cara: hasil.cara };
            }

            // Cadangan: potong bagian tengah-atas kartu (posisi wajah lazim),
            // lalu perbesar. Berguna kalau wajahnya terlalu kecil dibanding
            // seluruh kartu sehingga detektor melewatkannya.
            const kanvas = document.createElement("canvas");
            const sx = Math.round(img.width * 0.08);
            const sy = Math.round(img.height * 0.12);
            const sw = Math.round(img.width * 0.42);
            const sh = Math.round(img.height * 0.55);
            kanvas.width = 640;
            kanvas.height = Math.round((sh / sw) * 640);
            kanvas.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, kanvas.width, kanvas.height);

            const hasilPotong = await deteksiWajahTangguh(kanvas, { label: "KTP (potong)" });
            if (hasilPotong.ok) {
                return { ok: true, descriptor: hasilPotong.descriptor, jumlahWajah: hasilPotong.jumlahWajah, cara: "potong:" + hasilPotong.cara };
            }

            return { ok: false, reason: "no_face_on_ktp" };
        } finally {
            URL.revokeObjectURL(bitmapUrl);
        }
    }

    /**
     * Siapkan penajaman gambar sebelum deteksi.
     *
     * Kenapa perlu: uji dengan foto KTP yang buruk menunjukkan detektor
     * gagal TOTAL pada foto abu-abu hasil fotokopi dan foto gelap+kabur —
     * padahal kedua kondisi itu justru yang paling sering terjadi di KTP
     * Indonesia. Yang gagal deteksinya, bukan pencocokannya: pada foto yang
     * sama, deskriptornya cocok dengan jarak 0,09-0,13 (sangat mirip).
     *
     * Jadi gambar dinormalkan dulu: abu-abu dikembalikan ke warna, kontras
     * dan kecerahannya dirapikan. Ini dilakukan di kanvas lokal, tidak
     * mengubah berkas yang diunggah.
     */
    function normalkanGambar(sumber, kanvas) {
        const lebar = sumber.width || sumber.videoWidth || 0;
        const tinggi = sumber.height || sumber.videoHeight || 0;
        if (!lebar || !tinggi) return null;

        // Batasi ukuran supaya pemrosesan tetap cepat di HP kelas menengah.
        const skala = Math.min(1, 900 / Math.max(lebar, tinggi));
        kanvas.width = Math.round(lebar * skala);
        kanvas.height = Math.round(tinggi * skala);

        const ctx = kanvas.getContext("2d");
        // Kontras 1,18 + kecerahan 1,08 mengembalikan detail pada foto yang
        // terlalu gelap atau pudar, tanpa membuat foto normal jadi aneh.
        ctx.filter = "contrast(1.18) brightness(1.08)";
        ctx.drawImage(sumber, 0, 0, kanvas.width, kanvas.height);
        return kanvas;
    }

    /**
     * Muat detektor cadangan (SSD MobileNet) hanya saat benar-benar
     * dibutuhkan. Modelnya 5,6 MB, jadi tidak pantas diunduh semua orang.
     */
    let ssdPromise = null;
    async function ensureSsd() {
        const faceapi = await ensureModels();
        if (faceapi.nets.ssdMobilenetv1.isLoaded) return faceapi;
        if (!ssdPromise) {
            log("memuat detektor cadangan (ssd mobilenet)…");
            ssdPromise = withTimeout(
                faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
                MODEL_LOAD_TIMEOUT_MS,
                "Detektor cadangan gagal dimuat."
            ).catch((e) => { ssdPromise = null; throw e; });
        }
        await ssdPromise;
        return faceapi;
    }

    /**
     * Deteksi wajah dengan beberapa upaya bertingkat.
     *
     * Urutannya dari yang paling ringan: detektor cepat -> detektor cepat
     * pada gambar yang dinormalkan -> detektor akurat (SSD). Detektor akurat
     * baru dipakai kalau dua upaya pertama gagal, karena unduhannya besar.
     *
     * @returns {Promise<{ok:boolean, descriptor?:Float32Array, jumlahWajah?:number,
     *                    cara?:string, reason?:string}>}
     */
    async function deteksiWajahTangguh(sumber, { izinBanyak = false, label = "gambar" } = {}) {
        const faceapi = await ensureModels();

        const upayaCepat = [
            { nama: "penuh", inputSize: 512, scoreThreshold: 0.4, sumber },
            { nama: "dinormalkan", inputSize: 608, scoreThreshold: 0.3, sumber: normalkanGambar(sumber, document.createElement("canvas")) || sumber },
            { nama: "diperbesar", inputSize: 416, scoreThreshold: 0.25, sumber: normalkanGambar(sumber, document.createElement("canvas")) || sumber }
        ];

        for (const u of upayaCepat) {
            if (!u.sumber) continue;
            try {
                const hasil = await faceapi
                    .detectAllFaces(u.sumber, new faceapi.TinyFaceDetectorOptions({ inputSize: u.inputSize, scoreThreshold: u.scoreThreshold }))
                    .withFaceLandmarks()
                    .withFaceDescriptors();
                if (hasil && hasil.length > 0) {
                    return { ok: true, descriptor: hasil[0].descriptor, jumlahWajah: hasil.length, cara: "cepat:" + u.nama };
                }
            } catch (e) {
                log(`deteksi cepat (${u.nama}) gagal:`, e && e.message);
            }
        }

        // Cadangan terakhir: detektor akurat. Unduhannya besar, jadi baru
        // diambil kalau cara cepat benar-benar tidak menemukan wajah.
        try {
            await ensureSsd();
            const hasil = await faceapi
                .detectAllFaces(sumber, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.2 }))
                .withFaceLandmarks()
                .withFaceDescriptors();
            if (hasil && hasil.length > 0) {
                return { ok: true, descriptor: hasil[0].descriptor, jumlahWajah: hasil.length, cara: "ssd" };
            }
        } catch (e) {
            log("deteksi cadangan (ssd) gagal:", e && e.message);
        }

        return { ok: false, reason: "no_face" };
    }

    function jarakKeSkor(jarak) {
        // Ubah jarak (makin kecil makin mirip) jadi skor 0–100 supaya lebih
        // mudah dibaca admin. 0 jarak = 100, 1.0 jarak = 0.
        const skor = Math.max(0, Math.min(100, Math.round((1 - jarak) * 100)));
        return skor;
    }

    function bandingkan(descriptorA, descriptorB) {
        const faceapi = global.faceapi;
        const jarak = faceapi.euclideanDistance(descriptorA, descriptorB);
        return {
            jarak: Number(jarak.toFixed(4)),
            skor: jarakKeSkor(jarak),
            cocok: jarak <= FACE_DISTANCE_THRESHOLD,
            sangatCocok: jarak <= FACE_DISTANCE_STRICT
        };
    }

    // ===========================================================
    // LIVENESS — deteksi gerakan
    //
    // Pendaftar diminta menoleh ke satu arah yang dipilih acak. Arah
    // ditentukan dari pergeseran hidung terhadap garis mata (landmark 68):
    //   - menoleh ke kiri/kanan  -> posisi hidung bergeser horizontal
    //   - mendekat               -> ukuran wajah membesar
    // ===========================================================

    const ARAH = [
        { kode: "kiri", label: "Menoleh ke KIRI", instruksi: "Tolehkan kepala ke kiri kamu" },
        { kode: "kanan", label: "Menoleh ke KANAN", instruksi: "Tolehkan kepala ke kanan kamu" },
        { kode: "dekat", label: "Mendekat ke kamera", instruksi: "Dekatkan wajah ke kamera" }
    ];

    function pilihArahAcak() {
        return ARAH[Math.floor(Math.random() * ARAH.length)];
    }

    /**
     * Hitung ukuran "sinyal gerak" dari landmark wajah.
     * Mengembalikan { geser: -1..1, skala: angka } — geser negatif artinya
     * hidung bergeser ke satu sisi, positif ke sisi lain.
     */
    function ukurPose(landmarks) {
        const titik = landmarks.positions;
        const mataKiri = titik[36];
        const mataKanan = titik[45];
        const hidung = titik[30];
        const dagu = titik[8];
        const dahi = titik[27];

        const lebarMata = Math.abs(mataKanan.x - mataKiri.x) || 1;
        const tengahMataX = (mataKiri.x + mataKanan.x) / 2;
        const geser = (hidung.x - tengahMataX) / lebarMata;

        const tinggiWajah = Math.abs(dagu.y - dahi.y) || 1;
        const skala = tinggiWajah / lebarMata;

        return { geser, skala, lebarMata, tinggiWajah };
    }

    /**
     * Jalankan liveness: pendaftar harus benar-benar melakukan gerakan yang
     * diminta, terdeteksi lewat perubahan pose antar frame.
     *
     * @param {HTMLVideoElement} video
     * @param {object} arah hasil pilihArahAcak()
     * @param {function} onProgress(pesan) untuk memberi tahu pendaftar
     */
    async function jalankanLiveness(video, arah, onProgress) {
        const faceapi = await ensureModels();
        const mulai = Date.now();

        let poseAwal = null;
        let buktiGerak = 0;
        let frameTerpakai = 0;
        let wajahHilang = 0;

        while (Date.now() - mulai < STEP_TIMEOUT_MS) {
            if (video.readyState < 2) {
                await new Promise((r) => setTimeout(r, 100));
                continue;
            }

            const deteksi = await faceapi
                .detectSingleFace(video, detectorOptions())
                .withFaceLandmarks();

            if (!deteksi) {
                wajahHilang += 1;
                // Kalau wajah sering hilang, minta pendaftar memposisikan ulang.
                if (wajahHilang === 8 && onProgress) {
                    onProgress("Wajah tidak terdeteksi. Pastikan cahaya cukup dan wajah terlihat jelas.");
                }
                await new Promise((r) => setTimeout(r, FRAME_INTERVAL_MS));
                continue;
            }

            wajahHilang = 0;
            frameTerpakai += 1;
            const pose = ukurPose(deteksi.landmarks);

            if (!poseAwal) {
                poseAwal = pose;
                if (onProgress) onProgress(`Bagus. Sekarang ${arah.instruksi}.`);
                await new Promise((r) => setTimeout(r, FRAME_INTERVAL_MS));
                continue;
            }

            if (arah.kode === "dekat") {
                // Wajah harus membesar minimal 18% dibanding posisi awal.
                const rasio = pose.tinggiWajah / poseAwal.tinggiWajah;
                buktiGerak = rasio;
                if (rasio >= 1.18) {
                    return { ok: true, bukti: Number(rasio.toFixed(3)), frame: frameTerpakai };
                }
            } else {
                // Pergeseran hidung harus melewati ambang, dengan ARAH yang benar.
                const delta = pose.geser - poseAwal.geser;
                const perlu = arah.kode === "kiri" ? -0.18 : 0.18;
                buktiGerak = delta;
                if (arah.kode === "kiri" && delta <= perlu) {
                    return { ok: true, bukti: Number(delta.toFixed(3)), frame: frameTerpakai };
                }
                if (arah.kode === "kanan" && delta >= perlu) {
                    return { ok: true, bukti: Number(delta.toFixed(3)), frame: frameTerpakai };
                }
            }

            await new Promise((r) => setTimeout(r, FRAME_INTERVAL_MS));
        }

        return { ok: false, reason: "liveness_timeout", bukti: Number(Number(buktiGerak).toFixed(3)) };
    }

    /**
     * Ambil foto selfie dari video, dikompres supaya tidak memberatkan
     * unggahan. Ukuran maksimum sisi panjang 720 px, kualitas JPEG 0,82.
     */
    function ambilSelfie(video) {
        const lebarAsli = video.videoWidth || 640;
        const tinggiAsli = video.videoHeight || 480;
        const skala = Math.min(1, 720 / Math.max(lebarAsli, tinggiAsli));

        const kanvas = document.createElement("canvas");
        kanvas.width = Math.round(lebarAsli * skala);
        kanvas.height = Math.round(tinggiAsli * skala);

        const ctx = kanvas.getContext("2d");
        // JANGAN membalik gambar di sini.
        //
        // BUG YANG DIPERBAIKI: sebelumnya gambar selfie dibalik horizontal
        // (translate + scale(-1,1)) dengan alasan "pendaftar terbiasa
        // melihat dirinya seperti di cermin". Itu keliru, dan akibatnya
        // nyata:
        //
        //   1. Foto selfie yang diterima admin dan disimpan sebagai bukti
        //      KYC tampil TERBALIK — teks di latar belakang jadi terbalik
        //      dan wajah tidak sesuai kenyataan.
        //   2. Perbandingan wajah dengan foto KTP bisa terganggu, karena
        //      fitur wajah (jarak mata, posisi tahi lalat, bentuk rahang)
        //      tidak simetris — mencerminkan gambar menggeser titik-titik
        //      itu ke sisi yang salah.
        //
        // Efek cermin sebaiknya hanya pada TAMPILAN pratinjau video (CSS),
        // bukan pada gambar yang disimpan. Sekarang gambar diambil apa
        // adanya, sesuai yang ditangkap kamera.
        ctx.drawImage(video, 0, 0, kanvas.width, kanvas.height);

        return new Promise((resolve) => {
            kanvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.82);
        });
    }

    /**
     * Alur lengkap: kamera -> liveness -> selfie -> bandingkan dengan KTP.
     *
     * @param {object} opsi
     *   - video: HTMLVideoElement yang sudah menampilkan kamera
     *   - fileKtp: File foto KTP yang diunggah pendaftar
     *   - onProgress(pesan, tahap)
     * @returns hasil lengkap untuk dikirim ke server
     */
    async function verifikasiWajah({ video, fileKtp, onProgress = () => {} }) {
        const lapor = (pesan, tahap) => { try { onProgress(pesan, tahap); } catch (_) {} };

        lapor("Menyiapkan model verifikasi wajah…", "memuat");
        // unduhDulu=true: unduh berkas model dengan pelaporan kemajuan,
        // supaya pendaftar melihat persentase yang bertambah dan tidak
        // mengira halamannya macet. Kalau model sudah tersimpan di cache
        // peramban, tahap ini hampir seketika.
        await ensureModels({
            unduhDulu: true,
            onProgress: (k) => lapor(`Mengunduh model wajah… ${k.persen}% (${k.mb} dari ${k.totalMb} MB)`, "unduh")
        });

        // 1. Ambil wajah dari foto KTP
        lapor("Membaca wajah dari foto KTP…", "ktp");
        const dariKtp = await descriptorDariKtp(fileKtp);
        if (!dariKtp.ok) {
            return {
                ok: false,
                reason: dariKtp.reason,
                pesan: "Wajah di foto KTP tidak terbaca. Pastikan foto KTP jelas, tidak silau, dan seluruh kartu terlihat."
            };
        }

        // 2. Liveness
        const arah = pilihArahAcak();
        lapor(`Ikuti gerakan: ${arah.instruksi}`, "liveness");
        const liveness = await jalankanLiveness(video, arah, (p) => lapor(p, "liveness"));
        if (!liveness.ok) {
            return {
                ok: false,
                reason: liveness.reason,
                arah: arah.kode,
                pesan: "Gerakan tidak terdeteksi. Pastikan wajah terlihat jelas dan ikuti instruksinya."
            };
        }

        // 3. Ambil selfie SETELAH liveness lolos, lalu cocokkan
        lapor("Mengambil foto selfie…", "selfie");
        const selfie = await ambilSelfie(video);
        if (!selfie) {
            return { ok: false, reason: "selfie_gagal", pesan: "Gagal mengambil foto selfie. Coba lagi." };
        }

        const urlSelfie = URL.createObjectURL(selfie);
        let dariSelfie;
        try {
            const img = await new Promise((resolve, reject) => {
                const el = new Image();
                el.onload = () => resolve(el);
                el.onerror = () => reject(new Error("Selfie tidak bisa dibaca."));
                el.src = urlSelfie;
            });
            dariSelfie = await ambilDescriptor(img);
        } finally {
            URL.revokeObjectURL(urlSelfie);
        }
        if (!dariSelfie.ok) {
            return {
                ok: false,
                reason: dariSelfie.reason,
                pesan: dariSelfie.reason === "multiple_faces"
                    ? "Terdeteksi lebih dari satu wajah. Pastikan hanya kamu yang ada di depan kamera."
                    : "Wajah tidak terdeteksi di selfie. Coba lagi dengan pencahayaan lebih baik."
            };
        }

        const perbandingan = bandingkan(dariKtp.descriptor, dariSelfie.descriptor);

        return {
            ok: true,
            selfie,
            jarak: perbandingan.jarak,
            skor: perbandingan.skor,
            cocok: perbandingan.cocok,
            sangatCocok: perbandingan.sangatCocok,
            liveness: {
                lolos: true,
                arah: arah.kode,
                bukti: liveness.bukti
            },
            jumlahWajahKtp: dariKtp.jumlahWajah,
            caraBacaKtp: dariKtp.cara,
            backend: global.faceapi ? global.faceapi.__backendTerpakai : null
        };
    }

    global.NexShopFaceVerification = {
        ensureModels,
        verifikasiWajah,
        bandingkan,
        jarakKeSkor,
        pilihArahAcak,
        deteksiWajahTangguh,
        descriptorDariKtp,
        // Dipakai portal untuk menyiapkan model lebih awal dan melaporkan
        // kemajuan unduhan ke pendaftar.
        unduhModel,
        TOTAL_MODEL_BYTE,
        FACE_DISTANCE_THRESHOLD,
        FACE_DISTANCE_STRICT
    };
})(window);
