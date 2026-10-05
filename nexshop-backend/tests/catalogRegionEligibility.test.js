const assert = require('node:assert/strict');
const test = require('node:test');
const { classifyIndonesiaRegion, isIndonesiaEligibleProduct } = require('../utils/topupHelpers');

function supplier(code, description) {
    return { kode_produk: code, supplier_sku: code, supplier_description: description };
}

test('only exact-SKU supplier description with explicit Indonesia region is eligible', () => {
    assert.equal(classifyIndonesiaRegion(supplier('MLBB5', 'REGION INDONESIA')), 'indonesia');
    assert.equal(isIndonesiaEligibleProduct(supplier('MLBB5', 'REGION INDONESIA')), true);
    assert.equal(isIndonesiaEligibleProduct({ ...supplier('MLBB5', 'REGION INDONESIA'), supplier_sku: 'MLBB10' }), false);
    assert.equal(isIndonesiaEligibleProduct({ kode_produk: 'MLBB5', deskripsi: 'REGION INDONESIA' }), false);
    assert.equal(isIndonesiaEligibleProduct({ kode_produk: 'MLBB5', nama: 'Region Indonesia' }), false);
});

test('exclusions, global, conflicting, and missing region fail closed', () => {
    for (const description of [null, '', 'Tidak bisa region Indonesia', 'REGION MALAYSIA', 'REGION FILIPINA', 'Region Indonesia dan Malaysia', 'REGION INDONESIA; tidak bisa region Indonesia', 'REGION GLOBAL', 'region ID tujuan', 'Indonesia 2x transaksi']) {
        assert.equal(isIndonesiaEligibleProduct(supplier('SKU1', description)), false, String(description));
    }
});

test('transaction restrictions mentioning id tujuan are not country exclusions', () => {
    assert.equal(isIndonesiaEligibleProduct(supplier('SKU1', 'REGION INDONESIA | Tidak bisa 2x transaksi ke id tujuan')), true);
    assert.equal(isIndonesiaEligibleProduct(supplier('SKU1', 'REGION INDONESIA | Tidak bisa memproses ID yang bind Garena')), true);
});
