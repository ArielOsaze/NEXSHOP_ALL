const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const controller = fs.readFileSync(path.join(__dirname, '../nexshop-backend/controllers/topupController.js'), 'utf8');
const index = fs.readFileSync(path.join(__dirname, '../nexshop-backend/services/catalogIndexService.js'), 'utf8');
const handler = (name) => controller.split(`exports.${name} = async (req, res) => {`)[1]?.split(/\n};/)[0] || '';
const evidence = /supplier_sku, supplier_description/;

test('checkout, direct checkout and inquiry read exact-SKU evidence and active supplier', () => {
  for (const name of ['create', 'createDirectTokoVoucher', 'inquiryPascabayarHandler']) {
    const code = handler(name);
    assert.match(code, evidence, name);
    assert.match(code, /product\.source_status !== "active"/, name);
    assert.match(code, /!isIndonesiaEligibleProduct\(product\)/, name);
  }
});

test('public feeds and index require active exact-SKU eligibility', () => {
  for (const name of ['getProducts', 'getPublicCatalog']) {
    const code = handler(name);
    assert.match(code, evidence, name);
    assert.match(code, /isIndonesiaEligibleProduct\(p\)/, name);
    assert.match(code, /source_status !== ['"]active['"]|p\.source_status === "active"/, name);
    assert.doesNotMatch(code, /\.from\("topup_products"\)\s*\.select\("\*"\)/, name);
  }
  assert.match(index, /"supplier_sku", "supplier_description"/);
  assert.match(index, /isIndonesiaEligibleProduct\(p\)/);
  assert.match(index, /p\.source_status !== "active"/);
  assert.match(handler('getPublicCatalog'), /delete p\.supplier_description/);
  assert.match(handler('getPublicCatalog'), /delete p\.supplier_sku/);
});

test('manual activation reads source evidence, not display description', () => {
  const guard = controller.split('async function assertEligibleActivation(ids) {')[1]?.split('\n}')[0] || '';
  assert.match(guard, evidence);
  assert.doesNotMatch(guard, /\bdeskripsi\b/);
  for (const name of ['updateProduct', 'setKategoriActive', 'bulkUpdateStatus', 'toggleOperator', 'applyToFilter']) {
    const code = handler(name);
    assert.match(code, /isIndonesiaEligibleProduct|assertEligibleActivation/, name);
    if (['toggleOperator', 'applyToFilter'].includes(name)) assert.match(code, evidence, name);
  }
  assert.match(controller, /async function applyRowSnapshot[\s\S]*?assertEligibleActivation/);
});

test('smart dry run calculates exact before/after without writing', () => {
  const smart = handler('smartActivateProducts');
  assert.match(controller, /const SMART_ACTIVATE_COLUMNS =[\s\S]*?supplier_sku, supplier_description/);
  assert.match(smart, /isIndonesiaEligibleProduct\(p\)/);
  assert.match(smart, /p\.source_status !== "active"/);
  assert.match(smart, /scope\.filter\(\(p\) => p\.is_active && \(p\.source_status !== "active" \|\| !isIndonesiaEligibleProduct\(p\)\)\)/);
  assert.match(smart, /if \(dryRun\)[\s\S]*?proposed: afterRows\.map\([\s\S]*?beforeRows\[i\]/);
  assert.match(smart, /if \(dryRun\)[\s\S]*?return res\.json/);
});

test('legacy sync preserves exact-SKU evidence and never retains activation without it', () => {
  const code = handler('syncProducts');
  assert.match(code, /supplier_sku: p\.code/);
  assert.match(code, /supplier_description: typeof p\.deskripsi/);
  assert.match(code, /source_status:/);
  assert.match(code, /is_active: prev && isIndonesiaEligibleProduct/);
  assert.doesNotMatch(code, /\.select\(\)/);
});
