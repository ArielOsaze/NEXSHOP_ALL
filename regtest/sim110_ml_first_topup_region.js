const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { isForeignProduct } = require('../nexshop-backend/utils/topupHelpers');
const source = fs.readFileSync(require('node:path').join(__dirname, '../nexshop-frontend/script.js'), 'utf8');
const groups = source.match(/const TW_PRODUCT_GROUPS = \[[\s\S]*?\n\];/)[0];
const groupFn = source.match(/function groupTwProducts\(products\) \{[\s\S]*?\n\}/)[0];
const context = { twState: { gameName: 'Mobile Legends' } };
vm.createContext(context);
vm.runInContext(`${groups}\n${groupFn}\nthis.groupTwProducts = groupTwProducts;`, context);
const result = context.groupTwProducts([
  { nama: '5 Diamonds' },
  { nama: '100 (50+50) Diamonds - First Top Up' },
  { nama: 'First Top Up 50+Bonus Diamonds' },
  { nama: 'Weekly Diamond Pass' },
  { nama: 'Monthly Epic Bundle' }
]);
assert.equal(result.first.length, 2);
assert.equal(result.regular.length, 1);
assert.equal(result.wdp.length, 1);
assert.equal(result.other.length, 1);
assert.ok(isForeignProduct('Gaming', 'MLTH100F', '100 Diamonds'));
assert.ok(isForeignProduct('Gaming', 'MLBR100F', '100 Diamonds'));
assert.ok(isForeignProduct('Gaming', 'MLBBPH100F', '100 Diamonds'));
assert.ok(isForeignProduct('Gaming', 'MLBB5', 'Mobile Legends Malaysia 5 Diamonds'));
assert.equal(isForeignProduct('Gaming', 'MLBB5', '5 Diamonds'), false);
assert.equal(isForeignProduct('Gaming', 'MLFTP50', 'First Top Up 50+Bonus Diamonds'), false);
console.log('PASS sim110: First Top Up separated, region codes/names excluded');
