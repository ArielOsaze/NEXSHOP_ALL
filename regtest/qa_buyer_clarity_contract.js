// Buyer hierarchy and checkout copy: no changes to catalog/payment contracts.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'nexshop-frontend');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
assert(html.indexOf('id="topup"') < html.indexOf('id="leaderboardSection"'), 'Buyers reach catalog before leaderboard');
assert(html.indexOf('id="games"') < html.indexOf('id="leaderboardSection"'), 'Product catalog precedes leaderboard');
assert(html.includes('class="buyer-shortcuts" aria-label="Pilih layanan"'), 'Explicit service navigation');
assert(/id="topupSearchInput"[^>]*aria-label="Cari game atau produk topup"/.test(html), 'Search has persistent accessible name');
assert(/id="topupSearchClearBtn"[^>]*aria-label="Hapus pencarian game"/.test(html), 'Clear control has accessible name');
assert(script.includes('1: "Pilih Pembayaran", 2: "Periksa Pesanan", 3: "Bayar Sekarang"'), 'Next step is explicit; final payment action unchanged');
assert(html.includes('Periksa ID akun, nominal, dan metode pembayaran sebelum melanjutkan.'), 'Review guidance precedes confirmation');
console.log('RESULT: 7 buyer clarity assertions PASS');
