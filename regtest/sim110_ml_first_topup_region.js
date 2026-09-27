const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { isForeignProduct } = require('../nexshop-backend/utils/topupHelpers');
const source = fs.readFileSync(require('node:path').join(__dirname, '../nexshop-frontend/script.js'), 'utf8');
const groups = source.match(/const TW_PRODUCT_GROUPS = \[[\s\S]*?\n\];/)[0];
const groupFn = source.match(/function groupTwProducts\(products\) \{[\s\S]*?\n\}/)[0];
const availableFn = source.match(/function isTwProductAvailable\(product\) \{[\s\S]*?\n\}/)[0];
const context = { twState: { gameName: 'Mobile Legends' } };
vm.createContext(context);
vm.runInContext(`${groups}\n${availableFn}\n${groupFn}\nthis.groupTwProducts = groupTwProducts;`, context);
const result = context.groupTwProducts([
  { nama: '5 Diamonds' },
  { nama: '100 (50+50) Diamonds - First Top Up', kode_produk: 'MLFT100', harga_jual: 16310 },
  { nama: 'First Top Up 50+Bonus Diamonds', kode_produk: 'MLFTP50', harga_jual: 15150 },
  { nama: 'Weekly Diamond Pass' },
  { nama: 'Monthly Epic Bundle' }
]);
assert.equal(result.first.length, 1);
assert.equal(result.first[0].kode_produk, 'MLFTP50');
const variants = context.groupTwProducts([
  { nama: 'First Top Up 50+Bonus Diamonds', kode_produk: 'MLFTP50', harga_jual: 15150 },
  { nama: '100 (50+50) Diamonds - First Top Up', kode_produk: 'MLFT100', harga_jual: 16310 },
  { nama: '300 (150+150) Diamonds - First Top Up', kode_produk: 'MLFT300', harga_jual: 50089 },
  { nama: 'First Top Up 150+Bonus Diamonds', kode_produk: 'MLFTP150', harga_jual: 46469 }
]);
assert.deepEqual(Array.from(variants.first, p => p.kode_produk), ['MLFTP50', 'MLFTP150']);
assert.equal(result.regular.length, 1);
assert.equal(result.wdp.length, 1);
assert.equal(result.other.length, 1);
assert.ok(isForeignProduct('Gaming', 'MLTH100F', '100 Diamonds'));
assert.ok(isForeignProduct('Gaming', 'MLBR100F', '100 Diamonds'));
assert.ok(isForeignProduct('Gaming', 'MLBBPH100F', '100 Diamonds'));
assert.ok(isForeignProduct('Gaming', 'MLBB5', 'Mobile Legends Malaysia 5 Diamonds'));
assert.equal(isForeignProduct('Gaming', 'MLBB5', '5 Diamonds'), false);
assert.equal(isForeignProduct('Gaming', 'MLFTP50', 'First Top Up 50+Bonus Diamonds'), false);
const controller = fs.readFileSync(require('node:path').join(__dirname, '../nexshop-backend/controllers/topupController.js'), 'utf8');
const classifierSource = controller.slice(controller.indexOf('function extractDiamondAmount('), controller.indexOf('function clusterAmounts('));
const classifier = { };
vm.createContext(classifier);
vm.runInContext(`${classifierSource}\nthis.classifyProduct = classifyProduct;`, classifier);
assert.equal(classifier.classifyProduct('First Top Up 50+Bonus Diamonds').groupType, 'first_topup');
assert.equal(classifier.classifyProduct('First Top Up 50+Bonus Diamonds').groupValue, 50);
assert.equal(classifier.classifyProduct('100 (50+50) Diamonds - First Top Up').groupValue, 100);
assert.equal(classifier.classifyProduct('100 Diamonds').groupType, 'diamond');
console.log('PASS sim110: First Top Up separated/deduped, activation type isolated, region filtered');
