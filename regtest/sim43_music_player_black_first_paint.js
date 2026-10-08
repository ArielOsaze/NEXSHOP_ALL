"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const index = fs.readFileSync(path.join(root, "nexshop-frontend/index.html"), "utf8");
const script = fs.readFileSync(path.join(root, "nexshop-frontend/script.js"), "utf8");
const style = fs.readFileSync(path.join(root, "nexshop-frontend/style.css"), "utf8");

assert.match(index, /id=["']musicCoverImg["'][^>]*src=["'][""]/);
assert.match(script, /const coverUrl = typeof data\.music\.cover_url === "string"/);
// Kode sekarang memakai URL responsif (getResponsiveImageUrl) untuk `src`,
// bukan `coverUrl` mentah -- supaya gambar yang diunduh berukuran wajar,
// bukan resolusi asli. Regtest ini sebelumnya menuntut pola literal
// `musicCoverImg.src = coverUrl` yang sudah usang, sehingga GAGAL walau
// perilakunya justru lebih baik.
assert.match(script, /musicCoverImg\.src\s*=\s*getResponsiveImageUrl\(coverUrl/);
assert.match(script, /musicCoverImg\.srcset\s*=\s*getResponsiveImageSrcset\(coverUrl/);
assert.doesNotMatch(script, /coverUrl\s*=\s*data\.music\.cover_url\s*\|\|/);
assert.match(index, /class="[^"]*music-cover-image[^"]*"/);
assert.match(style, /\.music-cover-image\s*\{[\s\S]*?opacity:\s*0/);
assert.match(style, /\.music-cover-image\.is-loaded\s*\{[\s\S]*?opacity:\s*1/);
// Cache-buster: yang penting ADA parameter versi (supaya berkas tidak
// tersangkut cache lama), BUKAN nilai tertentu. Menuntut versi spesifik
// membuat regtest ini gagal setiap kali cache di-bump -- padahal bump itu
// justru yang diinginkan.
assert.match(index, /style\.css\?v=[\w.-]+/);
assert.match(index, /script\.js\?v=[\w.-]+/);
assert.match(index, /class="[^"]*music-disc-shell[^"]*"/);
assert.match(style, /\.music-disc-shell\s*\{[\s\S]*?background:/);
assert.match(style, /\.music-disc-shell\s*\{[\s\S]*?border:/);
assert.match(index, /id=["']musicPlayBtn["']/);
assert.match(script, /heroAudioPlayer\.src = audioUrl/);

console.log("sim43_music_player_black_first_paint: passed");
