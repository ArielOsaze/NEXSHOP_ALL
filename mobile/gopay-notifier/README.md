# NexShop Notifier (APK)

Aplikasi Android native untuk membaca notifikasi pembayaran merchant (GoPay
Merchant, DANA Bisnis, bank) lalu mengirimkannya ke NexShop. Backend
mencocokkan nominal dengan order QRIS yang masih `pending`, menandainya lunas,
dan meneruskannya ke supplier.

## Kenapa APK, bukan web

Android tidak mengizinkan halaman web membaca notifikasi aplikasi lain.
`NotificationListenerService` hanya tersedia untuk aplikasi native, jadi
bagian ini memang harus APK.

## Isi

| Bagian | Fungsi |
|---|---|
| `QrisNotificationService.kt` | Membaca notifikasi masuk, menyaring package merchant + teks berisi `Rp`/`IDR` |
| `QrisApiClient.kt` | Menandatangani payload (HMAC-SHA256) dan mengirim POST |
| `MainActivity.kt` | Layar konfigurasi + tombol uji + log |
| `AppPrefs.kt` | Menyimpan URL, source id, secret, dan daftar package |

APK hanya memakai Android SDK + Kotlin stdlib (tanpa framework pihak ketiga).

## Kontrak ke server

```
POST /api/pay/mutation/<sourceId>
X-Qris-Timestamp: <unix detik>
X-Qris-Event-Id:  <id unik>
X-Qris-Signature: v1=<hex>

kanonik = timestamp + "\n" + event_id + "\n" + sha256(raw body)
```

Body:

```json
{
  "package": "com.gojek.gopaymerchant",
  "app_name": "com.gojek.gopaymerchant",
  "title": "Pembayaran diterima",
  "text": "Pembayaran diterima Rp 1.629 dari ...",
  "posted_at": "2026-11-23T16:39:36Z"
}
```

Server menolak bila source id salah, timestamp lebih dari 5 menit, atau HMAC
tidak cocok. Nominal harus cocok **persis** dengan satu order `pending`
ber-metode `qris_statis` dalam 90 menit terakhir.

## Cara pakai di HP

1. Pasang `NexShop-Notifier-1.0.0.apk`.
2. Isi **URL server** (mis. `https://nexshop.cloud`).
3. Isi **Source ID** = `gopay`.
4. Isi **Source secret** = nilai `MUTATION_SECRET` di `nexshop-backend/.env`.
5. Daftar package merchant sudah terisi default:
   `com.gojek.gopaymerchant, com.gojek.merchant, id.dana.merchant, com.bca.merchant`
   — sesuaikan dengan aplikasi merchant yang benar-benar terpasang. **Jangan
   masukkan aplikasi GoPay konsumen**: notifikasi "uang masuk" milik pembeli
   bisa memicu pencocokan yang salah.
6. Tekan **Simpan**, lalu **Buka akses notifikasi** dan aktifkan NexShop Notifier.
7. Tekan **Kirim notifikasi uji** untuk memastikan server menjawab HTTP 200.

## Build ulang

```bash
cd mobile/gopay-notifier
./gradlew.bat assembleRelease
# hasil: app/build/outputs/apk/release/app-release.apk
```

Keystore dan `keystore.properties` tidak ikut repo (lihat `.gitignore`).

## Batasan yang perlu diketahui

- Notifikasi bisa tertunda/dirapikan OEM (Samsung/Xiaomi). Matikan optimasi
  baterai untuk aplikasi ini.
- Nominal harus unik per order. QRIS dinamis sudah mengunci nominal, jadi dua
  order dengan nominal sama dalam 90 menit bisa tertukar — jaga jarak waktu
  atau tambahkan kode unik pada nominal.
- Aplikasi ini hanya membaca notifikasi; ia tidak bisa membuktikan dana masuk
  selain dari teks notifikasi merchant. Untuk nilai besar, tetap sediakan
  rekonsiliasi manual.
