"use strict";
// Menghasilkan daftar halaman publik untuk sitemap dari file HTML yang ada.
// Dijalankan otomatis oleh scripts/vercel-build.js, jadi halaman baru ikut
// masuk sitemap tanpa mengedit controller.
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "nexshop-frontend");
const OUT = path.join(__dirname, "..", "nexshop-backend", "config", "sitemap-pages.json");

const TIDAK_PUBLIK = new Set([
  "login", "daftar", "akun", "riwayat", "invoice", "checkout", "bayar",
  "keranjang", "portal-reseller", "gobiz", "security", "admin", "404",
  "berita-artikel", "lupa-password", "reset-password", "verifikasi",
  // /wallet hanya redirect client-side ke /login; /game tanpa ?slug= tidak
  // punya konten yang bisa diindeks. Keduanya soft 404 kalau masuk sitemap.
  "wallet", "game"
]);

function prioritas(nama) {
  if (nama === "index") return "1.0";
  if (["topup", "marketplace", "berita"].includes(nama)) return "0.9";
  if (["reseller", "docs-reseller"].includes(nama)) return "0.8";
  if (["syarat", "kebijakan-privasi", "refund", "bantuan"].includes(nama)) return "0.4";
  return "0.6";
}

const halaman = [];
for (const file of fs.readdirSync(ROOT)) {
  if (!file.endsWith(".html")) continue;
  const nama = file.replace(/\.html$/, "");
  if (TIDAK_PUBLIK.has(nama)) continue;
  halaman.push({
    path: nama === "index" ? "/" : "/" + nama,
    changefreq: nama === "index" || nama === "berita" ? "daily" : "weekly",
    priority: prioritas(nama)
  });
}

halaman.sort((a, b) => a.path.localeCompare(b.path));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(halaman, null, 2) + "\n", "utf8");
console.log("sitemap-pages:", halaman.length, "halaman");
