# Backup Portal Berita NexShop

Dibuat sebelum reset sesuai permintaan pemilik toko.

## Isi

| Berkas | Isi |
|---|---|
| `news-articles-*.json` | 110 berita lengkap, SEMUA kolom (24 kolom), 306 KB |
| `RINGKASAN-*.txt` | 110 judul + hitungan kategori, mudah dibaca |
| `daftar-gambar-*.txt` | 110 URL gambar unik |
| `gambar/` | 20 berkas .webp dari `/images/news/mlbb-2026-09-28/` |

## Keadaan yang dicadangkan (terukur)

- 110 berita, semua status `published`
- 90 dari 110 isinya di bawah 1.500 karakter (pendek)
- Kategori: Esports 41, Teknologi 21, PC 15, Gaming 12, MPL Indonesia 9,
  Mobile Legends 4, Xbox 3, Mobile 2, PlayStation 1, Update Game 1,
  Asian Games 1
- `source_name` KOSONG di semua 110 baris (tidak ada kredit)
- Gambar: 20 berkas kartu grafis buatan (bukan foto), 26-32 KB,
  metadata 0 byte (sudah dibersihkan saat konversi .webp)
- 84 gambar disimpan di Supabase Storage, 20 di nexshop.cloud, 6 dari
  domain berita (kompas, detik, duniagames, dll)

## Cara memulihkan

Jalankan dari dalam `nexshop-backend` di server:

```js
require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const backup = require("./backup-berita/news-articles-XXXX.json");
// Sisipkan ulang dalam batch 50 (hindari batas ukuran permintaan)
(async () => {
  for (let i = 0; i < backup.data.length; i += 50) {
    const { error } = await sb.from("news_articles").insert(backup.data.slice(i, i + 50));
    if (error) console.log("gagal batch " + i + ": " + error.message);
    else console.log("ok batch " + i);
  }
})();
```

Untuk gambar: salin kembali `gambar/*` ke
`/var/www/NEXSHOP_ALL/nexshop-frontend/images/news/mlbb-2026-09-28/`.
