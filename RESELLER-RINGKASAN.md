# Pekerjaan Reseller — Ringkasan & Langkah yang Perlu Kamu Jalankan

Terakhir diperbarui: setelah commit `0fcfac5`

---

## 1. FACE SCAN STUCK — SUDAH DIPERBAIKI (akar masalah ditemukan)

### Kenapa stuck sebelumnya

Bukan CSP. **Pustaka `face-api.js` 0.22.2 itu rilis Maret 2020 dan sudah
tidak dirawat** — penulisnya sendiri menyatakan versi itu tidak kompatibel
dengan TensorFlow/JS 2.0+. Di banyak peramban modern, terutama HP, pemuatan
modelnya menggantung **tanpa pesan error apa pun**. Itu sebabnya perbaikan
CSP sebelumnya cuma menolong sebagian perangkat.

### Yang diganti

| Sebelum | Sesudah |
|---|---|
| `face-api.js` 0.22.2 (2020, mati) | `@vladmandic/face-api` 1.7.x (dirawat, TFJS 4.16) |
| Backend TensorFlow cuma WebGL | WebGL → WASM → CPU (turun bertingkat) |
| Gagal = menggantung selamanya | Batas waktu 60 detik + pesan yang jelas |
| Deteksi sekali coba | Deteksi bertingkat + detektor cadangan SSD |

### Bukti pengukuran (bukan klaim)

- Model termuat **172–474 ms** dengan backend WebGL, 3 net terisi
- Diuji di viewport HP (Pixel 5 & iPhone SE): model termuat, kamera terbuka
  **1280×720**, tidak ada elemen meluber

---

## 2. PENGENALAN WAJAH — DIUKUR, BUKAN DITEBAK

Aku awalnya salah: menganggap "wajah dari berkas berbeda = orang berbeda".
Ternyata foto ujinya dari satu sesi pesta yang sama, jadi orang yang sama
muncul di beberapa foto — kesimpulanku keliru. **Uji ulang memakai set yang
identitasnya pasti**: `obama.jpg` + `obama2.jpg` (orang sama) vs `biden.jpg`
(orang beda).

### Hasil pengukuran

| Kondisi | Jarak |
|---|---|
| Orang sama, dua foto berbeda | **0,09 – 0,45** |
| Orang berbeda, foto bersih | **0,87** |
| Orang berbeda, KTP abu-abu | **0,88** |

### Dua cacat nyata yang ditemukan

**a. Ambang 0,60 terlalu longgar.** Rentang 0,46–0,60 masih lolos untuk orang
berbeda. Diperketat ke **0,52** (ketat 0,42) — masih di atas batas atas
orang-sama (0,45) dengan margin 0,07.

**b. Deteksi gagal total di foto KTP yang buruk.** Detektor cepat tidak
menemukan wajah sama sekali pada foto **abu-abu hasil fotokopi** dan
**gelap+kabur** — padahal dua kondisi itu paling sering terjadi di KTP
Indonesia. Yang bermasalah deteksinya, bukan pencocokannya.

Ditambah jalur deteksi bertingkat:
`detektor cepat → detektor cepat pada gambar dinormalkan → SSD MobileNet`

Detektor SSD (5,6 MB) **hanya diunduh kalau dua cara pertama gagal**, supaya
pendaftar dengan KTP jelas tidak ikut menanggung unduhannya.

### Hasil sesudah perbaikan

| Kondisi foto KTP | Sebelum | Sesudah |
|---|---|---|
| Abu-abu (fotokopi) | ❌ tak terdeteksi | ✅ 0,174 diterima |
| Kecil + gelap + kabur | ❌ tak terdeteksi | ✅ 0,192 diterima |
| Kecil + abu-abu | ❌ tak terdeteksi | ✅ 0,220 diterima |
| Orang berbeda | ditolak | tetap **ditolak** (0,86) |

**11/11 keputusan benar** (sebelumnya 8/11).

---

## 3. KTP WAJIB KAMERA LANGSUNG

Input file **dihapus sama sekali** — kalau berkas boleh dipilih dari galeri,
pendaftar bisa memakai foto KTP orang lain atau hasil suntingan.

Modul baru `ktp-camera.js`:
- Bingkai panduan dengan **rasio KTP asli** (85,60 × 53,98 mm = 1,586:1) —
  terverifikasi terukur 1,586 di HP
- Memakai **kamera belakang** (kartu paling jelas)
- Memeriksa **kecerahan, ketajaman, dan keberadaan kartu** sebelum foto
  diterima — tiga hal yang paling sering membuat verifikasi wajah gagal di
  tahap berikutnya
- Tombol "Ambil Foto" baru aktif setelah kartunya benar-benar terlihat

---

## 4. FORM JADI DUA LANGKAH

```
Langkah 1 — Data Diri        Langkah 2 — Verifikasi Berkas
──────────────────────       ──────────────────────────────
email, password              Foto KTP (kamera langsung)
nama sesuai KTP              Verifikasi Wajah (selfie + liveness)
WhatsApp                     Catatan untuk verifikator
NIK                          [Kembali] [Kirim Pengajuan]
gambaran usaha
[Lanjut ke Verifikasi]
```

Perpindahan ditahan bila isian belum valid — kesalahannya ditunjukkan di
field yang bersangkutan, bukan pesan umum di atas form.

---

## 5. VERIFIKASI YANG SUDAH DIJALANKAN

| Uji | Hasil |
|---|---|
| `sim39_reseller_face_verification.js` | **46/46** |
| `sim38_reseller_kyc_after_approval.js` | 16/16 |
| `sim36_order_test_mode.js` | 33/33 |
| `sim37_topup_failure_policy.js` | 14/14 |
| Uji browser lengkap (desktop) | 10/10 |
| Uji browser (Pixel 5 + iPhone SE) | 10/10 |
| Uji pesan gagal | 4/4 |
| Uji ambang wajah (ground truth) | 11/11 |

CSP tetap menolak `unsafe-inline` & `unsafe-eval`. Blok `/wa-gateway/` di
nginx utuh (`nginx -t` valid, gateway health 200).

---

## 6. ✅ MIGRATION 037 — SUDAH DIJALANKAN & TERVERIFIKASI

Dijalankan oleh user. Hasil verifikasi:

| Yang diuji | Hasil |
|---|---|
| 4 kolom terbaca (skor, liveness, waktu, selfie) | ✅ |
| Tulis-baca data wajah | ✅ skor 87, liveness true |
| Skor 150 ditolak constraint | ✅ DITOLAK |
| Skor -5 ditolak constraint | ✅ DITOLAK |
| Skor NULL diterima (pendaftar lama) | ✅ DITERIMA |
| Query admin (yang tadinya error) | ✅ BERHASIL |
| Baca ulang seperti admin | ✅ data lengkap |

**Pendaftar lama tidak terpengaruh** — skor wajah mereka `NULL` dan tetap
dianggap "belum ada verifikasi wajah", bukan "gagal".

---

## 7. ✅ MIGRATION 036 (MODE TEST TOPUP) — SUDAH DIJALANKAN

| Yang diuji | Hasil |
|---|---|
| Tulis `order_mode = 'test'` | ✅ BERHASIL |
| Nilai ngawur (`'ngawur'`) | ✅ DITOLAK constraint |
| Tanpa mode (bawaan) | ✅ jadi `'live'` |

---

## 8. AKAR MASALAH & CARA KAMU MELIHATNYA

Kalau ada pendaftar yang masih bermasalah, minta dia buka konsol peramban
(F12) dan cari baris `[face-verify]`. Baris itu menunjukkan:

- `backend aktif: webgl|wasm|cpu` — backend mana yang berhasil dipakai
- `model siap, backend: …` — pemuatan selesai (beserta waktunya)
- `deteksi cepat (…) gagal: …` — jalur mana yang dicoba dan kenapa gagal
- `memuat detektor cadangan (ssd mobilenet)…` — kapan detektor cadangan dipakai

Jejak ini dibuat supaya penyebab di perangkat pendaftar bisa **dilihat
langsung**, tidak perlu ditebak.
