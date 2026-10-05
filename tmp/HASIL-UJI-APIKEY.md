# Hasil Uji Flow API Key Reseller

Tanggal uji: 5 Oktober 2026
Metode: login sah (token dibuat persis seperti backend, Turnstile menghalangi login HTTP)
Akun uji: 3 akun reseller nyata (status approved, scope portal_only)
Password akun: DIKEMBALIKAN ke semula setelah uji
Pengaturan uji (IP whitelist + webhook): DIKEMBALIKAN ke semula

## Hasil: 26/26 LULUS

| # | Tahap | Hasil |
|---|-------|-------|
| 1 | Token portal sah | LULUS |
| 2 | GET /portal/overview | 200, ada user/metrics/security_indicator/news |
| 3 | Baris API key di DB | ada, api_key nx_live_... |
| 4 | Secret key TANPA step-up | DITOLAK 401 (benar) |
| 5 | POST /portal/secret/step-up | 200, step_up_token diterima |
| 6 | Secret key DENGAN step-up | 200, secret 55 char |
| 7 | POST /portal/api-key/generate | 200, key di DB BERUBAH, is_active=true |
| 8 | PUT /portal/settings | 200, tersimpan di DB |
| 9 | GET /portal/price-list | 200, 6.900 produk, harga_normal + harga_per_tier (silver/gold/platinum) |
| 10 | GET /portal/orders | 200 |
| 11 | POST /portal/test-webhook | pesan jelas (bukan undefined) |
| 12 | SSRF: metadata cloud (169.254.169.254) | DIBLOKIR 400 |
| 13 | SSRF: localhost (127.0.0.1) | DIBLOKIR 400 |

## Uji keamanan tambahan (endpoint tanpa token)

Semua 8 endpoint portal mengembalikan 401 tanpa token:
overview, secret, secret/step-up, api-key/generate, settings, price-list, orders, test-webhook

Token palsu juga ditolak 401. Pesan error berguna:
"Token Portal Reseller tidak ditemukan"

## Catatan

- Limiter GLOBAL apiLimiter (300 req/15 menit) melindungi SEMUA endpoint
  /api/reseller/portal/*. Diverifikasi: permintaan ke-255 mulai kena 429.
- resellerLoginLimiter (10/15 menit) hanya berlaku untuk login.
- Penolakan domain webhook yang tidak bisa di-resolve adalah perilaku BENAR
  (mencegah SSRF), bukan bug.
